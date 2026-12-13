// Screen: organiser numbers and payment checking. Each section is built separately.
(function (C) {
  "use strict";
  C.views = C.views || {};

  function headline(app) {
    var h = C.ui.h, s = app.store.stats();
    return h("div", { class: "headline" },
      [[s.confirmed, "people confirmed (paid)"], [s.expected, "people if pending payments clear"], [s.profiles, "profiles created"]]
        .map(function (x) { return h("div", null, h("b", null, x[0]), h("span", null, x[1])); }));
  }

  function tshirts(app) {
    var h = C.ui.h;
    return h("section", { class: "sheet" }, h("h2", null, "T-shirts"),
      C.ui.table(["Size", "Confirmed", "With pending"],
        app.store.stats().sizes.map(function (x) { return [x.size, x.confirmed, x.expected]; })));
  }

  function segments(app) {
    var h = C.ui.h, s = app.store.stats();
    return h("section", { class: "sheet" }, h("h2", null, "Segments"),
      C.ui.table(["Segment", "Entries", "People"], s.segments.map(function (x) { return [x.name, x.entries, x.people]; })),
      h("p", null, "Money confirmed ৳" + s.money.verified + ", waiting to be checked ৳" + s.money.pending + "."));
  }

  function payments(app) {
    var h = C.ui.h, store = app.store;
    var rows = store.state.regs.slice().sort(function (a, b) {
      return (a.payment.status !== "pending") - (b.payment.status !== "pending");
    }).map(function (r) {
      var p = r.payment;
      var set = function (status, label, msg, cls) {
        return C.ui.button(label, function () { app.run(store.setPaymentStatus(r.id, status), msg); }, cls);
      };
      return [
        store.segment(r.segmentId).name + (r.teamName ? ", " + r.teamName : ""),
        store.user(r.leaderId).name + " (" + r.leaderId + ")",
        p.method + " " + C.text.localPhone(p.sender), p.trxId, "৳" + p.amount, C.ui.badge(p.status),
        h("div", { class: "row" }, p.status === "pending"
          ? [set("verified", "Confirm", "Payment confirmed", "small"), set("rejected", "Reject", "Payment rejected", "quiet small")]
          : set("pending", "Undo", "Moved back to checking", "quiet small"))
      ];
    });
    return h("section", { class: "sheet" }, h("h2", null, "Payments"),
      h("p", { class: "hint" }, "Match each transaction ID and amount with your bKash or Nagad statement before confirming."),
      C.ui.table(["Entry", "Paid by", "From", "Transaction ID", "Amount", "Status", ""], rows, "No payments yet."));
  }

  function duplicates(app) {
    var h = C.ui.h;
    var rows = app.store.possibleDuplicates().map(function (g) {
      return [g[0].name, g[0].university, g.map(function (u) { return u.id + " (student ID " + u.studentId + ")"; }).join(", ")];
    });
    return h("section", { class: "sheet" }, h("h2", null, "Possible duplicates"),
      h("p", { class: "hint" }, "Same name and university on two IDs. They may be two different people, so check ID cards."),
      C.ui.table(["Name", "University", "IDs"], rows, "Nothing to check."));
  }

  function download(app) {
    var a = C.ui.h("a", {
      href: URL.createObjectURL(new Blob(["﻿" + app.store.csv()], { type: "text/csv;charset=utf-8" })),
      download: "celenica-participants.csv"
    });
    a.click();
    URL.revokeObjectURL(a.href);
  }

  function actions(app) {
    var h = C.ui.h;
    return h("div", { class: "row" },
      C.ui.button("Download participants (CSV)", function () { download(app); }),
      C.ui.button("Reload sample data", function () { app.resetData(C.sampleState(app.config), "Sample data loaded"); }, "quiet"),
      C.ui.button("Start empty", function () { app.resetData(C.emptyState(), "All demo data cleared"); }, "quiet"));
  }

  C.views.organiser = function (app) {
    var h = C.ui.h;
    var part = function (name, build) { return C.ui.safe(name, function () { return build(app); }); };
    return h("div", { class: "stack" },
      h("p", { class: "hint" }, "In the real site only organisers can open this page."),
      part("headcount", headline),
      h("div", { class: "grid2" }, part("T-shirt", tshirts), part("segment totals", segments)),
      part("payments", payments),
      part("duplicates", duplicates),
      part("data buttons", actions));
  };
})(globalThis.Celenica = globalThis.Celenica || {});
