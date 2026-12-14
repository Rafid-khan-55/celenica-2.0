// Organiser section: give a participant a code, watch the counter, change the limit or switch it off.
(function (C) {
  "use strict";
  C.views = C.views || {};

  function row(app, a) {
    var h = C.ui.h, store = app.store;
    var uses = h("input", { type: "number", min: 0, value: a.limit, class: "uses", "aria-label": "Places for " + a.code });
    var save = function (limit, active, message) {
      app.run(store.updateAmbassador(a.code, limit, active), message);
    };
    return h("div", { class: "amb-row", "data-code": a.code },
      h("h3", null, a.code + ", " + a.name),
      h("p", { class: "hint" }, a.id + ", " + a.university + ", " + C.text.localPhone(a.phone)),
      h("p", null, h("b", null, C.views.counter(a.used, a.limit)), " places used, " + a.confirmed + " with confirmed payment. ",
        a.active ? null : h("span", { class: "status rejected" }, "Switched off")),
      h("div", { class: "row" },
        uses,
        C.ui.button("Change places", function () { save(uses.value, a.active, "Places changed"); }, "quiet small"),
        C.ui.button(a.active ? "Switch off" : "Switch on",
          function () { save(a.limit, !a.active, a.active ? "Code switched off" : "Code switched on"); }, "quiet small"),
        C.ui.confirmButton("Remove", function () { app.run(store.removeAmbassador(a.code), "Ambassador removed"); })));
  }

  C.views.ambassadors = function (app) {
    var h = C.ui.h, field = C.ui.field, list = app.store.ambassadorList();
    if (!list) return h("section", { class: "sheet" }, h("h2", null, "Campus ambassadors"),
      h("p", { class: "hint" }, "To use this, run database/8-ambassadors.sql in Supabase first."));
    var add = app.form([
      field("memberId", "Their participant ID", { placeholder: "CEL-0004", autocomplete: "off" }),
      field("uses", "Places on the code", { type: "number", min: 1, placeholder: "50" }),
      field("code", "Code (leave empty to make one)", { placeholder: "DUET50", autocomplete: "off" })
    ], "Add ambassador", function (d) { return app.store.addAmbassador(d.memberId, d.uses, d.code); }, "Ambassador added");
    return h("section", { class: "sheet" },
      h("h2", null, "Campus ambassadors" + (list.length ? " (" + list.length + ")" : "")),
      h("p", { class: "hint" }, "The ambassador signs up like anyone else and sends you their ID."),
      add,
      list.map(function (a) { return row(app, a); }));
  };
})(globalThis.Celenica = globalThis.Celenica || {});
