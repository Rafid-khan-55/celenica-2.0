// The notice board in the offline demo. On the live site the same functions read and write the database (remote.js).
(function (C) {
  "use strict";
  C.rules.notices = function (ctx) {
    var state = ctx.state, api = ctx.api;

    // Newest first. Each is { id, heading, body, important, madeAt }. (An older demo notice had only `text`.)
    api.notices = function () {
      return (state.notices || []).slice().sort(function (a, b) { return b.id - a.id; }).map(function (n) {
        return Object.assign({}, n, { heading: n.heading || n.text || "", body: n.body || "" });
      });
    };
    // The heading is one line of up to 80 characters. The details are optional: up to 600, several lines.
    api.addNotice = function (heading, body, important) {
      var head = C.text.collapse(heading), text = C.text.lines(body), errors = {};
      if (!head || head.length > 80) errors.heading = "Write a heading, up to 80 characters.";
      if (text.length > 600) errors.body = "Details can be up to 600 characters.";
      if (Object.keys(errors).length) return C.result.fields(errors);
      state.notices = state.notices || [];
      var id = state.nextNotice || 1;
      state.nextNotice = id + 1;
      state.notices.push({ id: id, heading: head, body: text, important: !!important, madeAt: new Date().toISOString() });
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
