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
    return h("section", { class: "sheet" }, h("h2", null, "Contests"),
      C.ui.table(["Contest", "Entries", "People"], s.segments.map(function (x) { return [x.name, x.entries, x.people]; })),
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
        [h("div", null, store.segment(r.segmentId).name + (r.teamName ? ", " + r.teamName : "")),
          h("div", { class: "hint" }, store.infoText(r)),
          r.refCode ? h("div", { class: "hint" }, "Code " + r.refCode + (r.hasToken ? ", money back" : ", no money back")) : null],
        store.user(r.leaderId).name + " (" + r.leaderId + ")",
        p.method + " " + C.text.localPhone(p.sender), p.trxId, "৳" + p.amount, C.ui.badge(p.status),
        h("div", { class: "row" }, p.status === "pending"
          ? [set("verified", "Confirm", "Payment confirmed", "small"), set("rejected", "Reject", "Payment rejected", "quiet small")]
          : set("pending", "Undo", "Moved back to checking", "quiet small"),
          C.ui.button("Manage", function () { app.go("#/manage/entry/" + r.id); }, "quiet small"))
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

  var SHOWN = 10;
  // Search redraws only its own list, so the typing cursor stays in the box.
  function participants(app) {
    var h = C.ui.h;
    var list = h("div");
    function show() {
      var q = app.session.search.trim().toLowerCase();
      var found = app.store.state.users.filter(function (u) {
        return !q || [u.id, u.name, u.email, C.text.localPhone(u.phone).replace("-", ""), u.university, u.studentId]
          .join(" ").toLowerCase().indexOf(q) >= 0;
      });
      list.replaceChildren(
        C.ui.table(["ID", "Name", "University", ""], found.slice(0, SHOWN).map(function (u) {
          return [u.id, u.name, u.university,
            C.ui.button("Manage", function () { app.go("#/manage/person/" + u.id); }, "quiet small")];
        }), "No one matches."),
        found.length > SHOWN ? h("p", { class: "hint" }, "Showing " + SHOWN + " of " + found.length + ". Search to find others.") : "");
    }
    show();
    return h("section", { class: "sheet" }, h("h2", null, "Participants"),
      C.ui.field("search", "Find by name, ID, phone, email or student ID",
        { type: "search", value: app.session.search, oninput: function (e) { app.session.search = e.target.value; show(); } }),
      list);
  }

  function download(app) {
    C.views.downloadCsv(app, "celenica-participants.csv", function () { return app.store.csv(); });
  }

  function moneyBack(app) {
    C.views.downloadCsv(app, "celenica-money-back.csv", function () { return app.store.toCsv(app.store.moneyBackRows()); });
  }

  function actions(app) {
    var h = C.ui.h;
    if (app.live) return h("div", { class: "row" },
      C.ui.button("Download participants (CSV)", function () { download(app); }),
      C.ui.button("Download money back list (CSV)", function () { moneyBack(app); }, "quiet"),
      C.ui.button("Refresh", app.refresh, "quiet"),
      C.ui.button("Sign out", app.signOut, "quiet"));
    return h("div", { class: "row" },
      C.ui.button("Download participants (CSV)", function () { download(app); }),
      C.ui.button("Download money back list (CSV)", function () { moneyBack(app); }, "quiet"),
      C.ui.button("Reload sample data", function () { app.resetData(C.sampleState(app.config), "Sample data loaded"); }, "quiet"),
      C.ui.button("Start empty", function () { app.resetData(C.emptyState(), "All demo data cleared"); }, "quiet"));
  }

  C.views.organiser = function (app) {
    var h = C.ui.h;
    var part = function (name, build) { return C.ui.safe(name, function () { return build(app); }); };
    return h("div", { class: "stack" },
      app.live ? null : h("p", { class: "hint" }, "In the real site only organisers can open this page."),
      part("headcount", headline),
      h("div", { class: "grid2" }, part("T-shirt", tshirts), part("segment totals", segments)),
      part("new universities", C.views.newUniversities),
      part("payments", payments),
      part("campus ambassadors", C.views.ambassadors),
      part("participants", participants),
      part("list maker", C.views.exportList),
      part("duplicates", duplicates),
      app.live ? part("access list", C.views.staff) : null,
      part("data buttons", actions));
  };
})(globalThis.Celenica = globalThis.Celenica || {});
