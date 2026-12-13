// Saves demo data in this browser. The key and shape must stay the same, or saved data is lost.
(function (C) {
  "use strict";
  var KEY = "celenica2-demo";

  C.storage = {
    load: function (config) {
      try {
        var s = JSON.parse(localStorage.getItem(KEY));
        if (s && s.users && s.regs) return s;
      } catch (e) { /* unreadable or blocked storage: start fresh */ }
      try { return C.sampleState(config); }
      catch (e) { console.error("Sample data failed", e); return C.emptyState(); }
    },
    save: function (state) {
      try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* storage blocked */ }
    }
  };
})(globalThis.Celenica = globalThis.Celenica || {});
