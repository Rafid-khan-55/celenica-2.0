// Screen: the participant's pass and segments.
(function (C) {
  "use strict";
  C.views = C.views || {};

  function pass(app, u) {
    var h = C.ui.h;
    return h("div", { class: "pass" },
      h("div", { class: "slot" }),
      h("div", { class: "who" }, h("h2", null, u.name), h("p", null, u.university), h("p", null, "Student ID " + u.studentId)),
      h("div", { class: "code" }, u.id),
      h("div", { class: "foot" }, "T-shirt " + u.tshirt + ". Give this ID to your team leader."));
  }

  C.views.dashboard = function (app) {
    var h = C.ui.h, safe = C.ui.safe, me = app.session.me;
    var u = app.store.user(me);
    var list = h("div", { class: "stack" });

    app.store.regsOf(me).filter(function (r) {
      return r.members.some(function (m) { return m.userId === me && m.status === "invited"; });
    }).forEach(function (r) {
      list.append(safe("invitation", function () { return C.views.inviteCard(app, r); }));
    });

    app.config.segments.forEach(function (seg) {
      list.append(safe(seg.name, function () {
        var r = app.store.joined(me, seg.id);
        return r ? C.views.registrationCard(app, seg, r) : C.views.signupCard(app, seg);
      }));
    });

    return h("div", { class: "dash" },
      h("aside", null,
        safe("participant pass", function () { return pass(app, u); }),
        h("p", null, C.ui.button("Sign out", app.signOut, "quiet small"))),
      list);
  };
})(globalThis.Celenica = globalThis.Celenica || {});
