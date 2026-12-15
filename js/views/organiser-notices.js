// Organiser, "Notices": write one (heading and details, with a preview), and remove old ones.
// What is published shows on the Notices page at once.
(function (C) {
  "use strict";
  C.views = C.views || {};

  C.views.organiserNotices = function (app) {
    var h = C.ui.h, store = app.store;
    var heading = C.ui.field("heading", "Heading", { placeholder: "e.g. Rulebooks are out", maxlength: 80, autocomplete: "off" });
    var details = C.ui.field("body", "Details (optional)", { rows: 5, maxlength: 600, placeholder: "A few lines. Paste a link and it becomes clickable." });
    var headCount = h("p", { class: "hint" }), bodyCount = h("p", { class: "hint" });
    heading.insertBefore(headCount, heading.lastChild);
    details.insertBefore(bodyCount, details.lastChild);
    var form = app.form([heading, details,
      h("label", { class: "check" }, h("input", { type: "checkbox", name: "important" }),
        "Important: show as a yellow banner on every page")],
      "Publish", function (d) { return store.addNotice(d.heading, d.body, d.important === "on"); }, "Notice published");

    // What visitors will see, redrawn as the organiser types.
    var slot = h("div");
    function update() {
      var f = form.elements, loud = f.important.checked;
      headCount.textContent = f.heading.value.length + " of 80 characters";
      bodyCount.textContent = f.body.value.length + " of 600 characters. To show a word instead of the whole address, write [Register here](https://...)";
      slot.replaceChildren(C.views.noticeCard({
        heading: C.text.collapse(f.heading.value) || "Your heading shows here",
        body: C.text.lines(f.body.value), important: loud }, (loud ? "Important, " : "") + "Today"));
    }
    form.addEventListener("input", update);
    update();

    var list = store.notices();
    return h("div", { class: "stack" },
      h("div", { class: "compose" },
        h("section", { class: "sheet" }, h("h2", null, "New notice"),
          h("p", { class: "hint" }, "The heading shows on the home page and in the banner. The details show on the Notices page."),
          form),
        h("section", { class: "preview" }, h("h2", null, "What visitors will see"), slot)),
      h("section", { class: "sheet" }, h("h2", null, "Published"),
        list.length ? list.map(function (n) {
          return h("div", { class: "noticerow" },
            h("div", null, h("small", null, C.views.noticeDate(n), n.important ? h("span", { class: "status important" }, "Important") : null),
              h("strong", null, n.heading), n.body ? h("small", null, C.text.oneLine(n.body, 90)) : null),
            C.ui.confirmButton("Remove", function () { app.run(store.removeNotice(n.id), "Notice removed"); }));
        }) : h("p", { class: "hint" }, "Nothing published yet.")));
  };
})(globalThis.Celenica = globalThis.Celenica || {});
