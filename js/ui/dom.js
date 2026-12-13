// Small building blocks for screens. No rules or data here.
(function (C) {
  "use strict";
  C.ui = C.ui || {};

  // Builds elements without innerHTML, so typed text is never run as HTML.
  function h(tag, attrs) {
    var el = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k];
      if (k.slice(0, 2) === "on") el.addEventListener(k.slice(2), v);
      else if (v === true) el.setAttribute(k, "");
      else if (v !== false && v != null) el.setAttribute(k, v);
    });
    [].slice.call(arguments, 2).flat(Infinity).forEach(function (c) {
      if (c != null && c !== false) el.append(c.nodeType ? c : String(c));
    });
    return el;
  }
  C.ui.h = h;

  C.ui.button = function (label, onclick, cls) {
    return h("button", { type: "button", class: cls, onclick: onclick }, label);
  };

  // For actions that cannot be undone: the first press asks, the second does it.
  C.ui.confirmButton = function (label, onConfirm) {
    var armed = false;
    var button = C.ui.button(label, function () {
      if (armed) return onConfirm();
      armed = true;
      button.textContent = "Press again to " + label.toLowerCase();
    }, "quiet small danger");
    return button;
  };

  // The demo answers at once, the live site answers later with a Promise. This handles both.
  C.then = function (result, next) {
    return result && typeof result.then === "function" ? result.then(next) : next(result);
  };

  var STATUS_TEXT = { pending: "Payment being checked", verified: "Confirmed", rejected: "Payment rejected",
                      accepted: "Joined", invited: "Invited", declined: "Declined" };
  C.ui.badge = function (status) { return h("span", { class: "status " + status }, STATUS_TEXT[status]); };

  C.ui.table = function (head, rows, empty) {
    if (!rows.length) return h("p", { class: "hint" }, empty);
    return h("div", { class: "scroll" }, h("table", null,
      h("thead", null, h("tr", null, head.map(function (c) { return h("th", null, c); }))),
      h("tbody", null, rows.map(function (r) { return h("tr", null, r.map(function (c) { return h("td", null, c); })); }))));
  };

  C.ui.toast = function (msg) {
    var t = document.getElementById("toast");
    t.textContent = msg;
    t.className = "show";
    clearTimeout(C.ui.toast.timer);
    C.ui.toast.timer = setTimeout(function () { t.className = ""; }, 3500);
  };

  // Builds one part of a screen. If that part is broken, the rest of the page still works.
  C.ui.safe = function (name, build) {
    try { return build(); }
    catch (e) {
      console.error("Could not show: " + name, e);
      return h("section", { class: "sheet broken" },
        h("p", { class: "error" }, "The " + name + " section could not be shown. Please tell the organisers."));
    }
  };
})(globalThis.Celenica = globalThis.Celenica || {});
