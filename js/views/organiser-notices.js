// Organiser, "Notices": post one, and remove old ones. What is posted shows on the Notices page at once.
(function (C) {
  "use strict";
  C.views = C.views || {};

  C.views.organiserNotices = function (app) {
    var h = C.ui.h, store = app.store;
    var form = app.form([
      C.ui.field("notice", "New notice", { placeholder: "e.g. Rulebooks are out", maxlength: 300, autocomplete: "off" }),
      h("label", { class: "check" }, h("input", { type: "checkbox", name: "important" }),
        "Important: show as a yellow banner on every page")],
      "Publish", function (d) { return store.addNotice(d.notice, d.important === "on"); }, "Notice published");
    return h("div", { class: "stack" },
      h("section", { class: "sheet" }, h("h2", null, "Notices"),
        h("p", { class: "hint" }, "What you publish shows on the Notices page at once. The newest ordinary notice also shows on the home page."),
        form),
      h("section", { class: "sheet" }, h("h2", null, "Published"),
        store.notices().length ? store.notices().map(function (n) {
          return h("div", { class: "noticerow" },
            h("div", null, h("small", null, C.views.noticeDate(n), n.important ? h("span", { class: "status important" }, "Important") : null), n.text),
            C.ui.confirmButton("Remove", function () { app.run(store.removeNotice(n.id), "Notice removed"); }));
        }) : h("p", { class: "hint" }, "Nothing published yet.")));
  };
})(globalThis.Celenica = globalThis.Celenica || {});
