// Screen: the notice board. An important notice is yellow, here and as a banner on every page.
(function (C) {
  "use strict";
  C.views = C.views || {};

  C.views.noticeDate = function (n) {
    return new Date(n.madeAt).toLocaleDateString("en-GB", { timeZone: "Asia/Dhaka", day: "numeric", month: "short", year: "numeric" });
  };

  C.views.notices = function (app) {
    var h = C.ui.h, list = app.store.notices();
    return h("div", { class: "stack page" },
      h("h1", { class: "page-title" }, "Notices"),
      list.map(function (n) {
        return h("article", { class: "notice" + (n.important ? " important" : "") },
          h("div", { class: "when" }, (n.important ? "Important, " : "") + C.views.noticeDate(n)), h("div", null, n.text));
      }),
      list.length ? null : h("p", { class: "hint" }, "No notices yet."));
  };
})(globalThis.Celenica = globalThis.Celenica || {});
