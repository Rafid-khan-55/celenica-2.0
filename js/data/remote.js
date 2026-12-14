// The real data, in Supabase. It has the same function names as the demo store (store.js), so the screens
// do not care which one they use. Reads work on a local copy loaded for the current screen. Every change is
// a database function call (see database/1-setup.sql), which returns a Promise, then reloads the copy.
(function (C) {
  "use strict";

  function dhakaDate(ts) {
    return ts ? new Date(ts).toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" }) : null;
  }
  // Puts the database's contests and settings in the shape of config.js.
  C.applyServerConfig = function (config, info) {
    var s = info.settings;
    config.eventName = s.event_name;
    config.idPrefix = s.id_prefix;
    config.payTo = s.pay_to;
    config.editAnswersUntil = dhakaDate(s.answers_editable_until);
    config.opens = s.registration_opens && new Date(s.registration_opens);
    config.closes = s.registration_closes && new Date(s.registration_closes);
    config.closesOn = dhakaDate(s.registration_closes);
    config.universities = info.universities;
    config.segments = info.contests.map(function (c) {
      return { id: c.id, name: c.name, type: c.type, fee: c.fee, maxMembers: c.max_members, minMembers: c.min_members,
               open: c.open, date: c.date_text, venue: c.venue, about: c.about, rules: c.rules, fields: c.fields };
    });
  };

  function profile(p) {
    return { id: p.id, email: p.email, name: p.name, phone: p.phone, university: p.university,
             studentId: p.student_id, tshirt: p.tshirt };
  }

  // What a participant may see: their profile, their entries and their teammates' IDs.
  function fromMyPage(state, d) {
    var users = {}, me = d.profile && profile(d.profile);
    if (me) users[me.id] = me;
    state.regs = d.entries.map(function (e) {
      var leader = e.members.find(function (m) { return m.leader; });
      e.members.forEach(function (m) {
        if (!users[m.id]) users[m.id] = { id: m.id, name: m.name || "Teammate" };
      });
      var p = e.payment;
      return { id: e.id, segmentId: e.contest, leaderId: leader.id, teamName: e.team_name, info: e.info, refCode: e.ref_code || "",
               hasToken: !!e.has_token,
               submit: e.submit_url ? { url: e.submit_url, closes: e.submit_until } : null,
               members: e.members.map(function (m) { return { userId: m.id, status: m.status }; }),
               payment: { status: p.status, method: p.method, sender: p.sender, trxId: p.trx_id, amount: p.amount } };
    });
    state.users = Object.keys(users).map(function (k) { return users[k]; });
    state.myAmbassador = d.ambassador || null;
    return me;
  }

  function fromAdmin(state, d) {
    // IDs are random, so list people in the order they signed up.
    state.users = d.profiles.slice().sort(function (a, b) { return a.created_at < b.created_at ? -1 : 1; }).map(profile);
    state.regs = d.entries.map(function (e) {
      return { id: e.id, segmentId: e.contest_id, leaderId: e.leader, teamName: e.team_name, info: e.info, refCode: e.ref_code || "",
               hasToken: !!e.has_token,
               members: e.members.map(function (m) { return { userId: m.id, status: m.status }; }),
               payment: { status: e.pay_status, method: e.pay_method, sender: e.pay_sender, trxId: e.pay_trx,
                          amount: e.pay_amount } };
    });
  }

  // Database errors name the input they belong to in `details`.
  function failure(error) {
    if (error.code === "23505") return C.result.message("Someone else just used that. Reload the page and try again.");
    if (!error.code) return C.result.message("Could not reach the server. Check your internet and try again.");
    var field = /^[A-Za-z_][A-Za-z0-9_]*$/.test(error.details || "") ? error.details : "form";
    var res = { ok: false, errors: {} };
    res.errors[field] = error.message;
    return res;
  }

  C.createRemoteStore = function (config, client) {
    var state = C.emptyState();
    var store = C.createStore(config, state);   // the read functions: lookups, stats, duplicates, CSV
    var view = "participant";
    store.role = null;     // "admin", "payments" or null
    store.email = null;    // signed-in Google address
    store.queue = [];      // payments, for a payment checker
    store.staff = [];      // organisers, for the admin

    function call(name, args) {
      return client.rpc(name, args).then(function (r) {
        if (r.error) throw r.error;
        return r.data;
      });
    }

    store.start = function () {
      return call("public_info").then(function (info) {
        C.applyServerConfig(config, info);
        return client.auth.getSession();
      }).then(function (r) {
        if (r.error) throw r.error;
        var s = r.data.session;
        store.email = s ? s.user.email.toLowerCase() : null;
        if (!s) return null;
        return call("my_role").then(function (role) { store.role = role; });
      });
    };

    // Loads what the screen needs. Resolves to the caller's profile on participant screens.
    store.load = function (which) {
      view = which;
      if (!store.email) return Promise.resolve(null);
      if (which !== "organiser") return call("my_page").then(function (d) { return fromMyPage(state, d); });
      if (store.role === "admin") {
        var queue = call("admin_new_universities").catch(function () { return []; });   // missing before 7-universities.sql
        var ambassadors = call("admin_ambassadors").catch(function () { return null; });   // missing before 8-ambassadors.sql
        return Promise.all([call("admin_data"), call("list_staff"), queue, ambassadors]).then(function (r) {
          fromAdmin(state, r[0]);
          state.ambassadorList = r[3];
          store.staff = r[1];
          state.newUnis = r[2];
          return null;
        });
      }
      if (store.role === "payments") return call("payment_queue").then(function (q) { store.queue = q; return null; });
      return Promise.resolve(null);
    };

    store.signIn = function () {
      return client.auth.signInWithOAuth({ provider: "google",
        options: { redirectTo: location.origin + location.pathname, queryParams: { prompt: "select_account" } } });
    };
    store.signOut = function () { return client.auth.signOut(); };

    // A change: call, reload, answer in the same {ok, errors} shape as the demo.
    function change(name, args, extra) {
      return call(name, args).then(function (data) {
        var done = function () { return C.result.ok(extra ? extra(data) : null); };
        // The change is saved even if reloading fails, so still report success.
        return store.load(view).then(done, done);
      }, failure);
    }
    function paymentArgs(p) { return { method: p.method, sender: p.sender, trx_id: p.trxId }; }

    store.createProfile = function (d) {
      return change("create_profile", { name: d.name, phone: d.phone, university: d.university,
        student_id: d.studentId, tshirt: d.tshirt }, function (code) { return { user: { id: code } }; });
    };
    store.updateProfile = function (id, d) {
      return change("update_profile", { name: d.name, phone: d.phone, tshirt: d.tshirt });
    };
    // The "with code" functions are used only when there is a code to save.
    function register(args, payment) {
      var code = C.text.refCode(payment.refCode);
      Object.assign(args, paymentArgs(payment));
      return code ? change("register_with_code", Object.assign(args, { ref_code: code })) : change("register", args);
    }
    store.registerSolo = function (me, seg, payment, info) {
      return register({ contest: seg, team_name: null, member_ids: [], info: info }, payment);
    };
    store.registerTeam = function (me, seg, d) {
      return register({ contest: seg, team_name: d.teamName, member_ids: d.memberIds.filter(Boolean), info: d.info }, d.payment);
    };
    store.invite = function (me, entry, id) { return change("invite", { entry: entry, member_id: id }); };
    store.respondInvite = function (me, entry, accept) { return change("respond_invite", { entry: entry, accept: accept }); };
    store.leaveTeam = function (me, entry) { return change("leave_team", { entry: entry }); };
    store.resubmitPayment = function (me, entry, d) {
      return change("resubmit_payment", Object.assign({ entry: entry }, paymentArgs(d)));
    };
    store.cancelRejected = function (me, entry) { return change("cancel_rejected", { entry: entry }); };
    store.updateAnswers = function (me, entry, info) { return change("update_answers", { entry: entry, info: info }); };

    store.setPaymentStatus = function (entry, status) {
      return change("set_payment_status", { entry: entry, status: status });
    };
    store.addStaff = function (email, role) { return change("add_staff", { email: email, role: role }); };
    store.removeStaff = function (email) { return change("remove_staff", { email: email }); };

    store.ambassadorFor = function () { return state.myAmbassador || null; };
    store.ambassadorList = function () { return state.ambassadorList === undefined ? [] : state.ambassadorList; };
    store.addAmbassador = function (id, uses, code) {
      return change("admin_add_ambassador", { member_id: id, uses: Number(uses) || 0, custom: code },
        function (made) { return { code: made }; });
    };
    store.updateAmbassador = function (code, uses, active) {
      if (uses === "") return C.result.message("Enter a number of places.");
      return change("admin_update_ambassador", { amb: code, uses: Number(uses), is_active: active });
    };
    store.removeAmbassador = function (code) { return change("admin_remove_ambassador", { amb: code }); };

    store.newUniversities = function () { return state.newUnis || []; };
    store.approveUniversity = function (name, newName) {
      return change("admin_approve_university", { uni: name, new_name: newName });
    };
    store.mergeUniversity = function (name, into) {
      return change("admin_merge_university", { uni: name, into_uni: into });
    };
    store.adminUpdateProfile = function (id, d) {
      return change("admin_save_profile", { id: id, email: d.email, name: d.name, phone: d.phone,
        university: d.university, student_id: d.studentId, tshirt: d.tshirt });
    };
    store.adminDeleteProfile = function (id) { return change("admin_delete_profile", { id: id }); };
    store.adminUpdateEntry = function (entry, d) {
      var args = Object.assign({ entry: entry, team_name: d.teamName || null, info: d.info }, paymentArgs(d.payment));
      var reg = state.regs.find(function (r) { return r.id === entry; });
      var code = C.text.refCode(d.payment.refCode);
      if (code === ((reg && reg.refCode) || "")) return change("admin_update_entry", args);
      return change("admin_update_entry_with_code", Object.assign(args, { ref_code: code }));
    };
    store.adminAddMember = function (entry, id) { return change("admin_add_member", { entry: entry, member_id: id }); };
    store.adminRemoveMember = function (entry, id) { return change("admin_remove_member", { entry: entry, member_id: id }); };
    store.adminSetLeader = function (entry, id) { return change("admin_set_leader", { entry: entry, member_id: id }); };
    store.adminMoveEntry = function (entry, contest) { return change("admin_move_entry", { entry: entry, contest: contest }); };
    store.adminDeleteEntry = function (entry) { return change("admin_delete_entry", { entry: entry }); };

    return store;
  };
})(globalThis.Celenica = globalThis.Celenica || {});
