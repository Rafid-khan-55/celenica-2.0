// Organiser screen section: download a list with only the columns another organiser needs.
(function (C) {
  "use strict";
  C.views = C.views || {};
  var SAVED = "celenica2-export";   // remembers the ticks for each contest, in this browser only

  function remembered() {
    try { return JSON.parse(localStorage.getItem(SAVED)) || {}; } catch (e) { return {}; }
  }
  function remember(ticks) {
    try { localStorage.setItem(SAVED, JSON.stringify(ticks)); } catch (e) { console.warn("Ticks not saved", e); }
  }

  // On the live site, fetches the latest data first so the file is never an old copy of the page.
  C.views.downloadCsv = function (app, filename, makeCsv) {
    var save = function () {
      var a = C.ui.h("a", {
        href: URL.createObjectURL(new Blob(["\ufeff" + makeCsv()], { type: "text/csv;charset=utf-8" })),
        download: filename
      });
      a.click();
      URL.revokeObjectURL(a.href);
    };
    if (!app.live) return save();
    app.store.load("organiser").then(function () { save(); app.render(); }, function (e) {
      console.error(e);
      C.ui.toast("Could not get the latest data. Check your internet and try again.");
    });
  };

  // The columns last ticked for a contest (or the usual ones), for the download button on its card.
  C.views.listTicks = function (app, contest) {
    return remembered()[contest || "everyone"] ||
      app.store.exportColumns(contest).filter(function (c) { return c.on; }).map(function (c) { return c.id; });
  };

  C.views.exportList = function (app) {
    var h = C.ui.h, store = app.store;
    var pick = app.session.export || (app.session.export = { contest: "", who: "confirmed", ticks: remembered() });
    if (pick.contest && !store.segment(pick.contest)) pick.contest = "";

    var boxes = h("div", { class: "ticks" });
    var count = h("p", { class: "hint" });
    var button = C.ui.button("Download list", function () {
      var name = "celenica-" + (pick.contest || "everyone") + "-" + pick.who + ".csv";
      C.views.downloadCsv(app, name, function () {
        return store.toCsv(store.exportList(pick.contest, pick.who, ticked()));
      });
    });

    function ticked() {
      return pick.ticks[pick.contest || "everyone"] ||
        store.exportColumns(pick.contest).filter(function (c) { return c.on; }).map(function (c) { return c.id; });
    }
    function summary() {
      var n = store.exportList(pick.contest, pick.who, ticked()).length - 1;
      count.textContent = n + (n === 1 ? " person" : " people") + " in this list.";
      button.disabled = !n || !ticked().length;
    }
    function showBoxes() {
      var on = ticked();
      boxes.replaceChildren.apply(boxes, store.exportColumns(pick.contest).map(function (c) {
        return h("label", null, h("input", { type: "checkbox", value: c.id, checked: on.indexOf(c.id) >= 0, onchange: function () {
          pick.ticks[pick.contest || "everyone"] = [].slice.call(boxes.querySelectorAll("input:checked"))
            .map(function (box) { return box.value; });
          remember(pick.ticks);
          summary();
        } }), c.label);
      }));
      summary();
    }
    function choice(id, label, options, key) {
      var select = h("select", { id: id, onchange: function (e) { pick[key] = e.target.value; showBoxes(); } },
        options.map(function (o) { return h("option", { value: o[0] }, o[1]); }));
      select.value = pick[key];
      return h("div", null, h("label", { for: id }, label), select);
    }

    var contests = [["", "Everyone (all contests)"]].concat(app.config.segments.map(function (s) { return [s.id, s.name]; }));
    showBoxes();
    return h("section", { class: "sheet" }, h("h2", null, "Make a list"),
      h("p", { class: "hint" }, "Tick only what the other organiser needs. The file opens in Excel or Google Sheets."),
      h("div", { class: "grid2" },
        choice("export-contest", "Contest", contests, "contest"),
        choice("export-who", "Include", [["confirmed", "Confirmed only"], ["expected", "Confirmed and being checked"],
          ["all", "Everyone, even rejected payments"]], "who")),
      h("p", null, "Columns"), boxes, count, button);
  };
})(globalThis.Celenica = globalThis.Celenica || {});
