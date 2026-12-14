// Organiser, "Payments": one kind at a time, oldest first, a page at a time.
(function (C) {
  "use strict";
  C.views = C.views || {};

  // One payment with its buttons. Search results use it too.
  C.views.paymentRow = function (app, r) {
    var h = C.ui.h, store = app.store, p = r.payment, org = C.views.organiserState(app);
    var u = store.user(r.leaderId);
    var row;
    var set = function (status, label, message, cls) {
      return C.ui.button(label, function () {
        org.pay.kept[r.id] = true;   // stays where it is, so the next press cannot land on another payment
        row.querySelectorAll("button").forEach(function (b) { b.disabled = true; });
        app.run(store.setPaymentStatus(r.id, status), message);
      }, cls);
    };
    var about = [store.segment(r.segmentId).name, r.teamName,
      r.refCode ? "code " + r.refCode + (r.hasToken || p.status === "rejected" ? "" : ", no money back") : null]
      .filter(Boolean).join(", ");
    row = h("div", { class: "pay-row", "data-trx": p.trxId },
      h("div", { class: "pay-trx" }, h("strong", null, p.trxId),
        h("div", { class: "hint" }, p.method + " " + C.text.localPhone(p.sender))),
      h("div", { class: "pay-amount" }, C.ui.money(p.amount)),
      h("div", { class: "pay-who" }, h("b", null, u.name), " " + u.id, h("div", { class: "hint" }, about)),
      h("div", { class: "row" },
        p.status === "pending"
          ? [set("verified", "Confirm", "Payment confirmed", "small ok"), set("rejected", "Reject", "Payment rejected", "quiet small danger")]
          : [C.ui.badge(p.status), set("pending", "Undo", "Moved back to checking", "quiet small")],
        C.ui.button("Manage", function () { app.go("#/manage/entry/" + r.id); }, "quiet small")));
    return row;
  };

  C.views.organiserPayments = function (app) {
    var h = C.ui.h, store = app.store, org = C.views.organiserState(app), at = org.pay;
    var waiting = store.state.regs.filter(function (r) { return r.payment.status === "pending"; }).length;
    var list = store.state.regs.filter(function (r) {
      return (r.payment.status === at.filter || at.kept[r.id]) && (!at.contest || r.segmentId === at.contest);
    }).sort(function (a, b) { return a.id - b.id; });
    var shown = C.ui.paged(list, at, app.render);
    var choose = function (key, value) { at[key] = value; at.page = 0; at.kept = {}; app.render(); };

    var contest = h("select", { "aria-label": "Contest", id: "pay-contest",
      onchange: function (e) { choose("contest", e.target.value); } },
      h("option", { value: "" }, "All contests"),
      app.config.segments.map(function (s) { return h("option", { value: s.id }, s.name); }));
    contest.value = at.contest;

    return h("div", { class: "stack" },
      h("div", { class: "row filters" },
        C.ui.chips([["pending", "To check (" + waiting + ")"], ["verified", "Confirmed"], ["rejected", "Rejected"]],
          at.filter, function (v) { choose("filter", v); }),
        contest),
      h("section", { class: "sheet" },
        h("p", { class: "hint" }, "Match each transaction ID and amount with your bKash or Nagad statement before confirming. Oldest first."),
        shown.items.length ? shown.items.map(function (r) { return C.views.paymentRow(app, r); })
          : h("p", null, "Nothing here."),
        shown.nav));
  };
})(globalThis.Celenica = globalThis.Celenica || {});
