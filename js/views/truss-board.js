// The big screen for truss testing: every station's queue and the latest results. Anyone can open it.
(function (C) {
  "use strict";
  C.views = C.views || {};

  function house() {
    var ns = "http://www.w3.org/2000/svg", svg = document.createElementNS(ns, "svg"), line = document.createElementNS(ns, "path");
    var box = { viewBox: "0 0 24 24", width: 22, height: 22, fill: "none", stroke: "currentColor", "stroke-width": 2,
      "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" };
    Object.keys(box).forEach(function (k) { svg.setAttribute(k, box[k]); });
    line.setAttribute("d", "M3 11l9-8 9 8M5 9.500V21h14V9.500M10 21v-6h4v6");
    svg.append(line);
    return svg;
  }

  C.views.trussBoard = function (app) {
    var h = C.ui.h, store = app.store, code = C.truss.code, uni = C.truss.shortName;
    var counts = h("p"), strip = h("div"), grid = h("div", { class: "bgrid" }), results = h("div", { class: "bres" });
    var root = h("div", { class: "tboard" },
      h("header", null, h("div", null, h("h1", null, "CELENCIA 2.0 · Truss testing"), counts),
        h("button", { type: "button", "aria-label": "Home", title: "Back to the site", onclick: function () { app.back("#/"); } }, house())),
      strip, grid, results);
    var shown = null;

    function station(st) {
      var head = st.closed ? null : st.queue[0];
      var rest = st.closed ? st.queue.slice(0, 4) : st.queue.slice(1, 5);
      return h("section", { class: "bst" },
        h("h2", null, h("span", null, "Station " + st.station),
          h("span", null, st.closed ? "Closed" : head && head.called ? "Now calling" : st.waiting + " in line")),
        h("div", { class: head && head.called ? "now called" : "now" },
          head ? [h("b", null, code(head.number)), h("strong", null, head.team), h("span", null, uni(head.university))]
            : h("span", null, st.closed ? "Trusses move when the organiser shares them out" : "No truss waiting")),
        h("ol", null, rest.map(function (q) { return h("li", null, h("b", null, code(q.number)), h("span", null, q.team + ", " + uni(q.university))); })));
    }

    function paint(data) {
      var key = JSON.stringify(data);
      if (key === shown) return;
      shown = key;
      counts.textContent = data.tested + " tested · " + data.waiting + " waiting";
      grid.replaceChildren.apply(grid, data.stations.map(station));
      results.replaceChildren(
        h("div", { class: "bhead" }, h("h2", null, "Latest results"),
          data.paused_at ? h("span", { class: "ttag" }, "Paused · final results at prize giving") : null),
        C.ui.table(["Truss", "Team", "Weight", "Failed at", "Deformation"], data.results.map(function (r) {
          return [h("b", null, code(r.number)), r.team + ", " + uni(r.university), r.weight + " g", h("b", null, r.kg + " kg"), r.mm == null ? "" : r.mm + " mm"];
        }), "No results yet."));
    }

    function fetch() {
      C.views.ask(store.trussBoard(), function (data) { strip.replaceChildren(); paint(data); },
        function (e) { strip.replaceChildren(h("p", { class: "offline" }, C.views.trussProblem(e))); });
    }
    fetch();
    // A projector keeps close to live. Phones ask less often, to go easy on the database.
    C.views.keepFresh(app, root, window.innerWidth > 760 ? 5000 : 15000, fetch);
    return root;
  };
})(globalThis.Celenica = globalThis.Celenica || {});
