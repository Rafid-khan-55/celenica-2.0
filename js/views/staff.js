// Admin only, live site: who else can check payments.
(function (C) {
  "use strict";
  C.views = C.views || {};

  C.views.staff = function (app) {
    var h = C.ui.h;
    var rows = app.store.staff.map(function (s) {
      return [s.email, s.role === "admin" ? "Admin" : "Payment checker",
        s.email === app.store.email ? "You" : C.ui.confirmButton("Remove", function () {
          app.run(app.store.removeStaff(s.email), "Access removed");
        })];
    });
    return h("section", { class: "sheet" }, h("h2", null, "Who has access"),
      C.ui.table(["Google account", "Role", ""], rows, "No one yet."),
      app.form(C.ui.field("email", "Add a payment checker", { type: "email", placeholder: "name@gmail.com", autocomplete: "off" }),
        "Give access", function (d) { return app.store.addStaff(d.email, "payments"); }, "Access given"),
      h("p", { class: "hint" }, "A checker sees only payment details, and can only confirm or reject."));
  };
})(globalThis.Celenica = globalThis.Celenica || {});
