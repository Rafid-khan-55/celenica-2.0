// Organiser section: university names typed under "Not listed", waiting to be added or merged.
(function (C) {
  "use strict";
  C.views = C.views || {};

  function one(app, u) {
    var h = C.ui.h, store = app.store;
    var rename = C.ui.field("approve", "Add to the list as", { value: u.name });
    var merge = C.ui.picker("into", "Or it is the same as", store.universities());
    var used = u.people === 1 ? "Used by 1 person." : "Used by " + u.people + " people.";
    return h("div", { class: "newuni" },
      h("h3", null, u.name), h("p", { class: "hint" }, used),
      rename,
      C.ui.button("Add to list", function () {
        app.run(store.approveUniversity(u.name, rename.querySelector("input").value), "Added to the list");
      }, "small"),
      merge,
      C.ui.confirmButton(u.people ? "Merge" : "Remove", function () {
        var typed = merge.querySelector("input").value.trim();
        var into = store.findUniversity(typed, store.universities());
        if (typed && !into) return C.ui.toast("Pick a university from the list.");
        app.run(store.mergeUniversity(u.name, into || ""), into ? "Merged" : "Removed");
      }));
  }

  C.views.newUniversities = function (app) {
    var h = C.ui.h, waiting = app.store.newUniversities();
    return h("section", { class: "sheet" },
      h("h2", null, "New universities" + (waiting.length ? " (" + waiting.length + ")" : "")),
      h("p", { class: "hint" }, waiting.length
        ? "Typed by participants. They are already signed up; nobody else sees a name until you add it."
        : "Nothing waiting. Names typed under Not listed appear here."),
      waiting.map(function (u) { return one(app, u); }));
  };
})(globalThis.Celenica = globalThis.Celenica || {});
