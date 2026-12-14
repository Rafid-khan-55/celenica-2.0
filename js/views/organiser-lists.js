// Organiser, "Lists and settings": downloads, T-shirt sizes, new universities and who has access.
(function (C) {
  "use strict";
  C.views = C.views || {};

  function downloads(app) {
    var h = C.ui.h;
    return h("section", { class: "sheet" }, h("h2", null, "Downloads"),
      h("div", { class: "row" },
        C.ui.button("Download participants (CSV)", function () {
          C.views.downloadCsv(app, "celenica-participants.csv", function () { return app.store.csv(); });
        }),
        C.ui.button("Download money back list (CSV)", function () {
          C.views.downloadCsv(app, "celenica-money-back.csv", function () { return app.store.toCsv(app.store.moneyBackRows()); });
        }, "quiet")),
      app.live ? null : h("div", { class: "row" },
        C.ui.button("Reload sample data", function () { app.resetData(C.sampleState(app.config), "Sample data loaded"); }, "quiet small"),
        C.ui.button("Start empty", function () { app.resetData(C.emptyState(), "All demo data cleared"); }, "quiet small")));
  }

  function tshirts(app) {
    var h = C.ui.h;
    return h("section", { class: "sheet" }, h("h2", null, "T-shirts"),
      C.ui.table(["Size", "Confirmed", "If pending clear"],
        app.store.stats().sizes.map(function (x) { return [x.size, x.confirmed, x.expected]; })));
  }

  C.views.organiserLists = function (app) {
    var h = C.ui.h;
    var part = function (name, build) { return C.ui.safe(name, function () { return build(app); }); };
    return h("div", { class: "stack" },
      part("new universities", C.views.newUniversities),
      part("list maker", C.views.exportList),
      h("div", { class: "grid2" }, part("downloads", downloads), part("T-shirt", tshirts)),
      app.live ? part("access list", C.views.staff) : null);
  };
})(globalThis.Celenica = globalThis.Celenica || {});
