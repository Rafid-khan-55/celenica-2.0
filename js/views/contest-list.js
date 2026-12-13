// All contests with the person's status. Theirs come first.
(function (C) {
  "use strict";
  C.views = C.views || {};

  C.views.contestMeta = function (seg) {
    return seg.type === "team"
      ? "Team of up to " + seg.maxMembers + ", ৳" + seg.fee + " per team"
      : "Individual, ৳" + seg.fee;
  };

  // Lower number is listed higher: things needing action first.
  var ORDER = { invited: 0, rejected: 1, pending: 2, verified: 3 };

  function row(app, item) {
    var h = C.ui.h;
    return h("li", null, h("button", { type: "button", class: "contest", "data-contest": item.seg.id,
        onclick: function () { app.openContest(item.seg.id); } },
      h("span", null, h("strong", null, item.seg.name), h("small", null, C.views.contestMeta(item.seg))),
      item.status ? C.ui.badge(item.status) : null));
  }

  C.views.contestList = function (app) {
    var h = C.ui.h, me = app.session.me;
    var items = app.config.segments.map(function (seg) { return { seg: seg, status: app.store.statusFor(me, seg.id) }; });
    var mine = items.filter(function (x) { return x.status; })
      .sort(function (a, b) { return ORDER[a.status] - ORDER[b.status]; });
    var rest = items.filter(function (x) { return !x.status; });

    function group(title, list) {
      if (!list.length) return null;
      return h("section", null, h("h2", null, title),
        h("ul", { class: "contests" }, list.map(function (x) { return row(app, x); })));
    }
    return h("div", { class: "stack" },
      group("Your contests", mine),
      group(mine.length ? "Other contests" : "Contests", rest));
  };
})(globalThis.Celenica = globalThis.Celenica || {});
