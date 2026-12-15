// The notice board in the offline demo. On the live site the same functions read and write the database (remote.js).
(function (C) {
  "use strict";
  C.rules.notices = function (ctx) {
    var state = ctx.state, api = ctx.api;

    // Newest first. Each is { id, text, important, madeAt }.
    api.notices = function () {
      return (state.notices || []).slice().sort(function (a, b) { return b.id - a.id; });
    };
    api.addNotice = function (text, important) {
      var t = C.text.collapse(text);
      if (!t || t.length > 300) return C.result.fields({ notice: "Type the notice, up to 300 characters." });
      state.notices = state.notices || [];
      var id = state.nextNotice || 1;
      state.nextNotice = id + 1;
      state.notices.push({ id: id, text: t, important: !!important, madeAt: new Date().toISOString() });
      ctx.changed();
      return C.result.ok();
    };
    api.removeNotice = function (id) {
      var before = (state.notices || []).length;
      state.notices = (state.notices || []).filter(function (n) { return n.id !== id; });
      if (state.notices.length === before) return C.result.message("That notice is already gone.");
      ctx.changed();
      return C.result.ok();
    };
  };
})(globalThis.Celenica = globalThis.Celenica || {});
