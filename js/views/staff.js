// Admin only, live site: who else has a role (payment checker, station volunteer, help desk).
(function (C) {
  "use strict";
  C.views = C.views || {};

  var ROLES = { admin: "Admin", payments: "Payment checker", volunteer: "Station volunteer", helpdesk: "Help desk" };
  var SEES = "A station volunteer sees only name, university, CEL ID, T-shirt size and whether the person may collect. " +
    "The help desk sees the same, and can still give kits after the stations close. " +
    "A payment checker sees only payment details, and can only confirm or reject. One account has one role.";

  C.views.staff = function (app) {
    var h = C.ui.h;
    var rows = app.store.staff.map(function (s) {
      return [s.email, ROLES[s.role] || s.role,
        s.email === app.store.email ? "You" : C.ui.confirmButton("Remove", function () {
          app.run(app.store.removeStaff(s.email), "Access removed");
        })];
    });
    return h("section", { class: "sheet" }, h("h2", null, "Who has access"),
      C.ui.table(["Google account", "Role", ""], rows, "No one yet."),
      app.form([C.ui.field("email", "Add a person", { type: "email", placeholder: "name@gmail.com", autocomplete: "off" }),
        C.ui.field("role", "Role", null, [{ value: "volunteer", label: ROLES.volunteer }, { value: "helpdesk", label: ROLES.helpdesk },
          { value: "payments", label: ROLES.payments }])],
        "Give access", function (d) { return app.store.addStaff(d.email, d.role); }, "Access given"),
      h("p", { class: "hint" }, SEES));
  };
})(globalThis.Celenica = globalThis.Celenica || {});
