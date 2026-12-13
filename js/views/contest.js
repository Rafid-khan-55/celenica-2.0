// Screen: one contest, with its details and registration.
(function (C) {
  "use strict";
  C.views = C.views || {};

  function about(app, seg) {
    var h = C.ui.h, status = app.store.statusFor(app.session.me, seg.id);
    var facts = [["When", seg.date], ["Where", seg.venue], ["Entry", C.views.contestMeta(seg)]]
      .filter(function (x) { return x[1]; });
    return h("section", { class: "sheet" },
      h("div", { class: "row" }, h("h2", null, seg.name), status ? C.ui.badge(status) : null),
      seg.about ? h("p", null, seg.about) : null,
      h("dl", { class: "facts" }, facts.map(function (x) { return [h("dt", null, x[0]), h("dd", null, x[1])]; })),
      seg.rules && seg.rules.length
        ? [h("h3", null, "Rules"), h("ul", null, seg.rules.map(function (r) { return h("li", null, r); }))]
        : null);
  }

  C.views.contest = function (app) {
    var h = C.ui.h, safe = C.ui.safe, me = app.session.me;
    var seg = app.store.segment(app.session.contest);
    var page = h("div", { class: "stack page" },
      h("div", null, C.ui.button("Back to my profile", app.goHome, "quiet small")));
    if (seg.type === "removed") {
      page.append(h("section", { class: "sheet" }, h("p", null, "This contest does not exist.")));
      return page;
    }
    page.append(safe("contest details", function () { return about(app, seg); }));
    var r = app.store.joined(me, seg.id);
    if (!r) app.store.invitesFor(me, seg.id).forEach(function (invite) {
      page.append(safe("invitation", function () { return C.views.inviteCard(app, invite); }));
    });
    page.append(safe("registration", function () {
      return r ? C.views.registrationCard(app, seg, r) : C.views.signupCard(app, seg);
    }));
    return page;
  };
})(globalThis.Celenica = globalThis.Celenica || {});
