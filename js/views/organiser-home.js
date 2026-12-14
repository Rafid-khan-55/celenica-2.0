// Organiser, "Home": headline numbers, what is waiting, and every contest at a glance.
(function (C) {
  "use strict";
  C.views = C.views || {};

  function headline(app, s) {
    var h = C.ui.h;
    return h("div", { class: "headline" },
      [[s.confirmed, "people confirmed (paid)"], [s.expected, "people if pending payments clear"],
        [C.ui.money(s.money.verified), "money confirmed"]]
        .map(function (x) { return h("div", null, h("b", null, x[0]), h("span", null, x[1])); }));
  }

  function waiting(app) {
    var h = C.ui.h, store = app.store, org = C.views.organiserState(app);
    var count = function (n, one, many) { return n + " " + (n === 1 ? one : many); };
    var pending = store.state.regs.filter(function (r) { return r.payment.status === "pending"; }).length;
    var rows = [
      [pending, count(pending, "payment to check", "payments to check"), "pay"],
      [store.newUniversities().length, count(store.newUniversities().length, "new university", "new universities") + " to add or merge", "more"],
      [store.possibleDuplicates().length, count(store.possibleDuplicates().length, "possible duplicate", "possible duplicates"), "people"]
    ].filter(function (x) { return x[0]; });
    return h("section", { class: "sheet" }, h("h2", null, "Waiting for you"),
      rows.length ? rows.map(function (x) {
        return C.ui.button(x[1], function () {
          if (x[2] === "pay") org.pay = { filter: "pending", contest: "", page: 0, kept: {} };
          app.tab(x[2]);
        }, "todo" + (x[2] === "pay" ? " first" : ""));
      }) : h("p", { class: "hint" }, "Nothing is waiting."));
  }

  function contests(app, s) {
    var h = C.ui.h;
    return h("section", { class: "sheet" }, h("h2", null, "Contests at a glance"),
      C.ui.table(["Contest", "Entries", "Confirmed", "To check", "Money"], s.segments.map(function (x) {
        return [x.name, x.entries, x.confirmed, x.waiting, C.ui.money(x.money)];
      }), "No contests."));
  }

  C.views.organiserHome = function (app) {
    var h = C.ui.h, s = app.store.stats();
    return h("div", { class: "stack" },
      headline(app, s),
      C.ui.safe("waiting list", function () { return waiting(app); }),
      contests(app, s));
  };
})(globalThis.Celenica = globalThis.Celenica || {});
