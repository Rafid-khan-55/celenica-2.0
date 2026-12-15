// The contest cards, on the home page and on the Contests page. Anyone can read them, signed in or not.
(function (C) {
  "use strict";
  C.views = C.views || {};
  var h = C.ui.h;

  // "19 February 2027, 10:00 AM" gives "10:00 AM".
  C.views.contestTime = function (seg) { return String(seg.date || "").split(",").pop().trim(); };

  function card(app, seg) {
    var me = app.session.me, status = me ? app.store.statusFor(me, seg.id) : null;
    var where = [C.views.contestTime(seg), seg.venue].filter(Boolean).join(", ");
    return h("li", null, h("button", { type: "button", class: "ccard", "data-contest": seg.id,
        onclick: function () { app.openContest(seg.id); } },
      h("span", { class: "ctop" }, h("span", null, seg.type === "team" ? "Team of up to " + seg.maxMembers : "Individual"),
        h("strong", null, "৳" + seg.fee, seg.type === "team" ? h("small", null, " per team") : null)),
      h("span", { class: "cname" }, seg.name),
      seg.about ? h("span", { class: "cabout" }, seg.about) : null,
      h("span", { class: "cfoot" }, h("span", null, where),
        status ? C.ui.badge(status) : app.store.isOpen(seg.id) ? null : h("span", { class: "status rejected" }, "Closed"))));
  }

  // The title (as tag "h1" or "h2"), the All / Individual / Team filter and the cards.
  C.views.contestsSection = function (app, tag, hint) {
    var segs = app.config.segments, s = app.session;
    var box = h("section", { id: "contests-box" });
    function draw() {
      var f = s.filter || "all";
      var list = segs.filter(function (x) { return f === "all" || (f === "team") === (x.type === "team"); });
      var both = segs.some(function (x) { return x.type === "team"; }) && segs.some(function (x) { return x.type !== "team"; });
      box.replaceChildren.apply(box, [
        h("div", { class: "sheet-head" }, h(tag, null, "Contests"),
          both ? C.ui.chips([["all", "All"], ["solo", "Individual"], ["team", "Team"]], f, function (v) { s.filter = v; draw(); }) : null),
        hint ? h("p", { class: "hint" }, hint) : null,
        list.length ? h("ul", { class: "cgrid" }, list.map(function (x) { return card(app, x); }))
          : h("p", { class: "hint" }, segs.length ? "No contests of this kind." : "The contests will be listed here soon.")
      ].filter(Boolean));
    }
    draw();
    return box;
  };

  C.views.contests = function (app) {
    return C.ui.safe("contests", function () {
      return C.views.contestsSection(app, "h1", "Anyone can read these. You sign in only when you register.");
    });
  };
})(globalThis.Celenica = globalThis.Celenica || {});
