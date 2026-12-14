// Screen: the participant's profile and the contest list.
(function (C) {
  "use strict";
  C.views = C.views || {};

  function pass(u) {
    var h = C.ui.h;
    return h("div", { class: "pass" },
      h("div", { class: "slot" }),
      h("div", { class: "who" }, h("h2", null, u.name), h("p", null, u.university), h("p", null, "Student ID " + u.studentId)),
      h("div", { class: "code" }, u.id),
      h("div", { class: "foot" }, "T-shirt " + u.tshirt + ". Give this ID to your team leader."));
  }

  C.views.dashboard = function (app) {
    var h = C.ui.h, safe = C.ui.safe;
    var u = app.store.user(app.session.me);
    return h("div", { class: "dash" },
      h("aside", { class: "stack" },
        safe("participant pass", function () { return pass(u); }),
        safe("ambassador code", function () { return C.views.ambassadorCard(app); }),
        safe("profile", function () { return C.views.profilePanel(app, u); })),
      safe("contest list", function () { return C.views.contestList(app); }));
  };
})(globalThis.Celenica = globalThis.Celenica || {});
