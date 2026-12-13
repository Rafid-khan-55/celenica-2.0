// Screen for a payment checker: payment details only, confirm or reject.
(function (C) {
  "use strict";
  C.views = C.views || {};

  C.views.checker = function (app) {
    var h = C.ui.h, store = app.store;
    var queue = store.queue.slice().sort(function (a, b) { return (a.status !== "pending") - (b.status !== "pending"); });
    var waiting = queue.filter(function (p) { return p.status === "pending"; }).length;
    // A list, not a table: checkers often use a phone, and the buttons must be in view.
    var items = queue.map(function (p) {
      var set = function (status, label, msg, cls) {
        return C.ui.button(label, function () { app.run(store.setPaymentStatus(p.entry, status), msg); }, cls);
      };
      return h("li", { class: "payment" },
        h("div", null,
          h("strong", null, p.trx_id),
          h("div", null, "৳" + p.amount + " by " + p.method + " from " + C.text.localPhone(p.sender)),
          h("div", { class: "hint" }, p.contest)),
        p.status === "pending" ? h("div", { class: "row" },
          set("verified", "Confirm", "Payment confirmed", "small"), set("rejected", "Reject", "Payment rejected", "quiet small"))
          : C.ui.badge(p.status));
    });
    return h("section", { class: "sheet narrow" },
      h("h2", null, "Payments to check"),
      h("p", null, waiting + " waiting."),
      h("p", { class: "hint" }, "Confirm only when the transaction ID and amount match the bKash or Nagad statement. " +
        "You cannot undo, so ask the admin if you make a mistake."),
      items.length ? h("ul", { class: "plain" }, items) : h("p", { class: "hint" }, "No payments yet."),
      h("div", { class: "row" },
        C.ui.button("Refresh", app.refresh, "quiet small"), C.ui.button("Sign out", app.signOut, "quiet small")));
  };
})(globalThis.Celenica = globalThis.Celenica || {});
