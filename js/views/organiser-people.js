// Organiser, "People": everyone with an ID, and pairs that may be the same person.
(function (C) {
  "use strict";
  C.views = C.views || {};

  // Search results use it too.
  C.views.personRow = function (app, u) {
    var h = C.ui.h;
    return h("div", { class: "person-row", "data-person": u.id },
      h("div", null, h("b", null, u.name), " " + u.id),
      h("div", null, u.university),
      h("div", { class: "hint" }, C.text.localPhone(u.phone)),
      C.ui.button("Manage", function () { app.go("#/manage/person/" + u.id); }, "quiet small"));
  };

  function everyone(app) {
    var h = C.ui.h, store = app.store, at = C.views.organiserState(app).people;
    var names = Array.from(new Set(store.state.users.map(function (u) { return u.university; }))).sort();
    if (names.indexOf(at.uni) < 0) at.uni = "";
    var list = store.state.users.filter(function (u) { return !at.uni || u.university === at.uni; });
    var shown = C.ui.paged(list, at, app.render);
    var uni = h("select", { "aria-label": "University", id: "people-uni",
      onchange: function (e) { at.uni = e.target.value; at.page = 0; app.render(); } },
      h("option", { value: "" }, "All universities"),
      names.map(function (n) { return h("option", { value: n }, n); }));
    uni.value = at.uni;
    return h("section", { class: "sheet" },
      h("div", { class: "sheet-head" }, h("h2", null, list.length + (list.length === 1 ? " person" : " people")), uni),
      shown.items.map(function (u) { return C.views.personRow(app, u); }),
      shown.nav);
  }

  function duplicates(app) {
    var h = C.ui.h;
    var rows = app.store.possibleDuplicates().map(function (g) {
      return [g[0].name, g[0].university, h("div", { class: "row" }, g.map(function (u) {
        return C.ui.button(u.id + " (student ID " + u.studentId + ")",
          function () { app.go("#/manage/person/" + u.id); }, "quiet small");
      }))];
    });
    return h("section", { class: "sheet" }, h("h2", null, "Possible duplicates"),
      h("p", { class: "hint" }, "Same name and university on two IDs. They may be two different people, so check ID cards."),
      C.ui.table(["Name", "University", "IDs"], rows, "Nothing to check."));
  }

  C.views.organiserPeople = function (app) {
    return C.ui.h("div", { class: "stack" },
      C.ui.safe("participants", function () { return everyone(app); }),
      C.ui.safe("duplicates", function () { return duplicates(app); }));
  };
})(globalThis.Celenica = globalThis.Celenica || {});
