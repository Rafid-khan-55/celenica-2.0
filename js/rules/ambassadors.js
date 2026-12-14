// Ambassador codes and club codes. An ambassador code has a limited number of money back places.
// A club code belongs to the club's president and may have no limit (limit: null).
// The live site does all of this in the database (database/9-clubs.sql); this is the demo's copy.
(function (C) {
  "use strict";
  C.rules.ambassadors = function (ctx) {
    var state = ctx.state, api = ctx.api, config = ctx.config;
    state.ambassadors = state.ambassadors || [];   // demo data saved before ambassadors existed

    function find(code) { return state.ambassadors.find(function (a) { return a.code === code; }); }
    function kind(a) { return a.kind || "amb"; }   // demo data saved before club codes existed
    function noLimit(a) { return a.limit === null; }
    // config.tokenPer: "entry" = every registration takes a place, "person" = one place covers all of a person's.
    function perPerson() { return config.tokenPer === "person"; }
    function done(extra) { ctx.changed(); return C.result.ok(extra); }
    function whole(n, least) { return n >= least && n <= 100000 && Math.floor(n) === n; }

    // Places taken on a code, leaving out one registration if wanted.
    api.tokensUsed = function (code, skipId, only) {
      var held = state.regs.filter(function (r) {
        return r.refCode === code && r.hasToken && r.id !== skipId && (!only || only(r));
      });
      return perPerson() ? new Set(held.map(function (r) { return r.leaderId; })).size : held.length;
    };
    function room(a, leaderId, skipId) {
      return noLimit(a) || api.tokensUsed(a.code, skipId) < a.limit || (perPerson() && state.regs.some(function (r) {
        return r.id !== skipId && r.refCode === a.code && r.hasToken && r.leaderId === leaderId;
      }));
    }

    // Why this person cannot type this code, or null.
    api.codeProblem = function (code, leaderId, skipId, rejected) {
      var a = find(code);
      if (!a) return "This code does not exist. Check it, or clear the box.";
      if (!a.active) return "This code is switched off. Clear the box to register.";
      if (a.userId === leaderId) return "You cannot use your own code.";
      if (!rejected && !room(a, leaderId, skipId))
        return "All places on this code are taken. Clear the box to register without money back.";
      return null;
    };

    // Call after a code is typed or a rejected payment comes back.
    api.holdToken = function (r) {
      var a = find(r.refCode);
      r.hasToken = !!(a && a.active && r.payment.status !== "rejected" && room(a, r.leaderId, r.id));
    };

    api.ambassadorFor = function (userId) {
      var a = state.ambassadors.find(function (x) { return x.userId === userId; });
      return a ? { code: a.code, kind: kind(a), club: a.club || "", limit: a.limit, active: a.active,
                   used: api.tokensUsed(a.code) } : null;
    };

    // Every code with its holder. null means the live database has no code tables yet.
    api.ambassadorList = function () {
      return state.ambassadors.map(function (a) {
        var u = api.user(a.userId);
        return { code: a.code, kind: kind(a), club: a.club || "", id: u.id, name: u.name, university: u.university,
                 phone: u.phone, limit: a.limit, active: a.active, used: api.tokensUsed(a.code),
                 confirmed: api.tokensUsed(a.code, null, function (r) { return r.payment.status === "verified"; }) };
      });
    };

    // holderKind "amb" or "club". A club needs its name and may leave the places empty.
    api.addAmbassador = function (rawId, uses, custom, holderKind, clubName) {
      var id = api.normId(rawId), code = C.text.refCode(custom), errors = {};
      var club = holderKind === "club", name = C.text.collapse(clubName || "");
      var limit = club && String(uses).trim() === "" ? null : Number(uses);
      if (!api.user(id)) errors.memberId = id + " does not exist.";
      else if (state.ambassadors.some(function (a) { return a.userId === id; })) errors.memberId = "This person already has a code.";
      if (limit !== null && !whole(limit, 1)) errors.uses = "Enter how many places the code gets.";
      if (club && (name.length < 2 || name.length > 80)) errors.club = "Enter the club and university.";
      if (code && !/^[A-Z0-9_-]{3,20}$/.test(code)) errors.code = "Use 3 to 20 letters and digits.";
      else if (code && find(code)) errors.code = "That code is already in use.";
      if (Object.keys(errors).length) return C.result.fields(errors);
      var letters = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";   // no look-alikes
      while (!code || find(code)) {
        code = "";
        for (var i = 0; i < 5; i++) code += letters[Math.floor(Math.random() * letters.length)];
      }
      state.ambassadors.push({ code: code, userId: id, limit: limit, active: true,
                               kind: club ? "club" : "amb", club: club ? name : "" });
      return done({ code: code });
    };

    api.updateAmbassador = function (code, uses, active) {
      var a = find(code);
      if (!a) return C.result.message("Unknown code.");
      var limit = uses === null || String(uses).trim() === "" ? null : Number(uses);
      if (limit === null ? kind(a) !== "club" : !whole(limit, 0)) return C.result.message("Enter a number of places.");
      a.limit = limit;
      a.active = !!active;
      return done();
    };

    api.removeAmbassador = function (code) {
      if (state.regs.some(function (r) { return r.refCode === code; }))
        return C.result.message("People have used this code. Switch it off instead.");
      state.ambassadors = state.ambassadors.filter(function (a) { return a.code !== code; });
      return done();
    };

    api.holdsCode = function (userId) {
      return state.ambassadors.some(function (a) { return a.userId === userId; });
    };
  };
})(globalThis.Celenica = globalThis.Celenica || {});
