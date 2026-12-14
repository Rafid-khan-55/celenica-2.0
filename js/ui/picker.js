// A box you type in to find one item in a long list.
(function (C) {
  "use strict";
  var h = function () { return C.ui.h.apply(null, arguments); };
  var count = 0, SHOWN = 8;
  var words = function (s) {
    return s.toLowerCase().replace(/&/g, " and ").split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);
  };

  // Items whose words start with every typed word. An exact short form, "(DU)", comes first.
  C.ui.matches = function (items, query) {
    var q = words(query);
    var rank = function (item) {
      var s = item.match(/\(([^()]*)\)\s*$/);
      if (s && words(s[1]).join(" ") === q.join(" ")) return 0;
      return words(item).join(" ").indexOf(q.join(" ")) === 0 ? 1 : 2;
    };
    return items.filter(function (item) {
      var w = words(item);
      return q.every(function (a) { return w.some(function (b) { return b.indexOf(a) === 0; }); });
    }).sort(function (a, b) { return rank(a) - rank(b) || (a < b ? -1 : 1); });
  };

  // options: value, notListed(typed) adds a last choice for something that is not in the list.
  C.ui.picker = function (name, label, items, options) {
    options = options || {};
    var id = "p" + (++count);
    var list = h("ul", { class: "choices", id: id + "-list", hidden: true });
    var input = h("input", { id: id, name: name, value: options.value || "", autocomplete: "off",
      placeholder: "Type a name or short form", "aria-controls": id + "-list" });
    var box = h("div", { class: "picker" }, h("label", { for: id }, label), input, list,
      h("p", { class: "error", "data-for": name }));

    function close() { list.hidden = true; }
    function pick(item) { input.value = item; input.setAttribute("aria-invalid", "false"); close(); }
    function row(text, onclick, cls) {
      return h("li", null, h("button", { type: "button", class: cls,
        onmousedown: function (e) { e.preventDefault(); }, onclick: onclick }, text));
    }
    function show() {
      var typed = input.value.trim();
      var found = typed ? C.ui.matches(items, typed) : [];
      list.replaceChildren.apply(list, found.slice(0, SHOWN).map(function (item) {
        return row(item, function () { pick(item); });
      }).concat(
        !typed ? h("li", { class: "hint" }, "For example DU, Khulna or Textiles.")
          : !found.length ? h("li", { class: "hint" }, "No match.")
          : found.length > SHOWN ? h("li", { class: "hint" }, "Keep typing to see the rest.") : [],
        options.notListed ? row("Not listed? Type the full name", function () { close(); options.notListed(typed); }, "missing") : []));
      list.hidden = false;
    }
    input.addEventListener("input", show);
    input.addEventListener("focus", show);
    input.addEventListener("click", show);
    input.addEventListener("keydown", function (e) {
      if (e.key === "Escape") return close();
      if (e.key !== "Enter" || list.hidden) return;
      e.preventDefault();   // Enter picks the first match instead of sending the form
      var found = input.value.trim() ? C.ui.matches(items, input.value) : [];
      if (found.length) pick(found[0]);
    });
    box.addEventListener("focusout", function (e) { if (!box.contains(e.relatedTarget)) close(); });
    return box;
  };
})(globalThis.Celenica = globalThis.Celenica || {});
