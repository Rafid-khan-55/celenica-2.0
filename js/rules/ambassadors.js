// Campus ambassadors and their codes. A code has a limited number of money back places.
// The live site does all of this in the database (database/8-ambassadors.sql); this is the demo's copy.
(function (C) {
  "use strict";
  C.rules.ambassadors = function (ctx) {
    var state = ctx.state, api = ctx.api, config = ctx.config;
    state.ambassadors = state.ambassadors || [];   // demo data saved before ambassadors existed

    function find(code) { return state.ambassadors.find(function (a) { return a.code === code; }); }
    // config.tokenPer: "entry" = every registration takes a place, "person" = one place covers all of a person's.
    function perPerson() { return config.tokenPer === "person"; }
    function done(extra) { ctx.changed(); return C.result.ok(extra); }

    // Places taken on a code, leaving out one registration if wanted.
    api.tokensUsed = function (code, skipId, only) {
      var held = state.regs.filter(function (r) {
        return r.refCode === code && r.hasToken && r.id !== skipId && (!only || only(r));
      });
      return perPerson() ? new Set(held.map(function (r) { return r.leaderId; })).size : held.length;
    };
    function room(a, leaderId, skipId) {
      return api.tokensUsed(a.code, skipId) < a.limit || (perPerson() && state.regs.some(function (r) {
        return r.id !== skipId && r.refCode === a.code && r.hasToken && r.leaderId === leaderId;
      }));
    }

    // Why this person cannot type this code, or null.
    api.codeProblem = function (code, leaderId, skipId, rejected) {
      var a = find(code);
      if (!a) return "No ambassador has this code. Check it, or clear the box.";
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
      return a ? { code: a.code, limit: a.limit, active: a.active, used: api.tokensUsed(a.code) } : null;
    };

    // null means the live database has no ambassador tables yet.
    api.ambassadorList = function () {
      return state.ambassadors.map(function (a) {
        var u = api.user(a.userId);
        return { code: a.code, id: u.id, name: u.name, university: u.university, phone: u.phone,
                 limit: a.limit, active: a.active, used: api.tokensUsed(a.code),
                 confirmed: api.tokensUsed(a.code, null, function (r) { return r.payment.status === "verified"; }) };
      });
    };

    api.addAmbassador = function (rawId, uses, custom) {
      var id = api.normId(rawId), limit = Number(uses), code = C.text.refCode(custom), errors = {};
      if (!api.user(id)) errors.memberId = id + " does not exist.";
      else if (state.ambassadors.some(function (a) { return a.userId === id; })) errors.memberId = "This person already has a code.";
      if (!(limit >= 1 && limit <= 100000 && Math.floor(limit) === limit)) errors.uses = "Enter how many places the code gets.";
      if (code && !/^[A-Z0-9_-]{3,20}$/.test(code)) errors.code = "Use 3 to 20 letters and digits.";
      else if (code && find(code)) errors.code = "That code is already in use.";
      if (Object.keys(errors).length) return C.result.fields(errors);
      var letters = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";   // no look-alikes
      while (!code || find(code)) {
        code = "";
        for (var i = 0; i < 5; i++) code += letters[Math.floor(Math.random() * letters.length)];
      }
      state.ambassadors.push({ code: code, userId: id, limit: limit, active: true });
      return done({ code: code });
    };

    api.updateAmbassador = function (code, uses, active) {
      var a = find(code), limit = Number(uses);
      if (!a) return C.result.message("Unknown code.");
      if (uses === "" || !(limit >= 0 && limit <= 100000 && Math.floor(limit) === limit))
        return C.result.message("Enter a number of places.");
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

    api.isAmbassador = function (userId) {
      return state.ambassadors.some(function (a) { return a.userId === userId; });
    };
  };
})(globalThis.Celenica = globalThis.Celenica || {});
