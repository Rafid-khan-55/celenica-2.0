// Screen: the participant's profile and the contest list.
(function (C) {
  "use strict";
  C.views = C.views || {};

  // Event day: the QR for collecting the kit, the station, or when it was collected.
  function kitPart(u, kit) {
    var h = C.ui.h;
    if (!kit) return null;
    if (kit.at) return h("div", { class: "kit" }, h("div", { class: "kitline" },
      "Kit collected at " + C.views.clock(kit.at) + ", " + (kit.station === 0 ? "help desk" : "station " + kit.station)));
    if (!kit.qr || kit.paid === "no") return null;
    return h("div", { class: "kit" }, C.ui.qr(u.id, "Your kit QR code, " + u.id), h("div", { class: "kitline" },
      kit.paid !== "yes" ? "Go to the help desk: payment not confirmed yet"
        : kit.closed ? "Collect your kit at the help desk"
        : kit.assigned ? "Collect your kit at station " + kit.assigned : "Collect your kit at any station"));
  }

  function pass(u, kit) {
    var h = C.ui.h;
    return h("div", { class: "pass" },
      h("div", { class: "slot" }),
      h("div", { class: "who" }, h("h2", null, u.name), h("p", null, u.university), h("p", null, "Student ID " + u.studentId)),
      h("div", { class: "code" }, u.id),
      C.ui.safe("kit QR", function () { return kitPart(u, kit); }),
      h("div", { class: "foot" }, "T-shirt " + u.tshirt + (kit && kit.sizes_locked ? " (size locked)" : "") + ". Give this ID to your team leader."));
  }

  C.views.dashboard = function (app) {
    var h = C.ui.h, safe = C.ui.safe;
    var u = app.store.user(app.session.me);
    return h("div", { class: "dash" },
      h("aside", { class: "stack" },
        safe("participant pass", function () { return pass(u, app.store.myKit(u.id)); }),
        safe("ambassador code", function () { return C.views.ambassadorCard(app); }),
        safe("profile", function () { return C.views.profilePanel(app, u); })),
      safe("contest list", function () { return C.views.contestList(app); }));
  };
})(globalThis.Celenica = globalThis.Celenica || {});
