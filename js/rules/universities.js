// The university list, typed names, and the organiser's queue of new ones.
// The live database does the same in database/7-universities.sql.
(function (C) {
  "use strict";
  C.rules.universities = function (ctx) {
    var config = ctx.config, state = ctx.state, api = ctx.api;
    // Capitals, spaces, punctuation and "&"/"and" do not count.
    var key = function (s) { return C.text.university(String(s || "").replace(/&/g, "and")); };
    var bare = function (n) { return n.replace(/\s*\([^()]*\)\s*$/, ""); };
    var short = function (n) { var m = n.match(/\(([^()]*)\)\s*$/); return m ? m[1] : ""; };

    api.universities = function () { return config.universities.concat(state.addedUnis || []).sort(); };
    // The saved name that means what was typed, or null. A short form counts only if one university has it.
    api.findUniversity = function (typed, list) {
      var k = key(typed);
      if (!k) return null;
      list = list || api.universities().concat(state.pendingUnis || []);
      var first = function (test) { return list.find(test); };
      var byShort = list.filter(function (n) { return key(short(n)) === k; });
      return first(function (n) { return n === typed; }) || first(function (n) { return key(n) === k; }) ||
        first(function (n) { return key(bare(n)) === k; }) || (byShort.length === 1 ? byShort[0] : null);
    };
    // A name that is not listed joins the queue.
    api.queueUniversity = function (name) {
      if (!api.findUniversity(name)) state.pendingUnis = (state.pendingUnis || []).concat(name);
    };

    api.newUniversities = function () {
      return (state.pendingUnis || []).map(function (n) {
        return { name: n, people: state.users.filter(function (u) { return u.university === n; }).length };
      });
    };
    function waiting(name) { return (state.pendingUnis || []).indexOf(name) >= 0; }
    function move(from, to) { state.users.forEach(function (u) { if (u.university === from) u.university = to; }); }
    function done(name) {
      state.pendingUnis = state.pendingUnis.filter(function (n) { return n !== name; });
      ctx.changed();
      return C.result.ok();
    }
    api.approveUniversity = function (name, newName) {
      var v = C.text.collapse(newName) || name;
      if (!waiting(name)) return C.result.message("That name is no longer waiting.");
      if (v.length < 3) return C.result.message("Type the full name.");
      var others = api.universities().concat(state.pendingUnis).filter(function (n) { return n !== name; });
      var same = others.find(function (n) { return key(n) === key(v); });
      if (same) return C.result.message('"' + same + '" already exists. Merge into it instead.');
      move(name, v);
      state.addedUnis = (state.addedUnis || []).concat(v);
      return done(name);
    };
    api.mergeUniversity = function (name, into) {
      if (!waiting(name)) return C.result.message("That name is no longer waiting.");
      var people = state.users.filter(function (u) { return u.university === name; });
      if (!into) return people.length ? C.result.message("Choose which university to merge into.") : done(name);
      if (api.universities().indexOf(into) < 0) return C.result.message("Choose a university from the list.");
      var clash;
      people.forEach(function (a) {
        var b = state.users.find(function (u) { return u.university === into && u.studentId === a.studentId; });
        if (b) clash = a.id + " and " + b.id;
      });
      if (clash) return C.result.message(clash + " have the same student ID, so they may be one person. Fix or delete one first.");
      move(name, into);
      return done(name);
    };
  };
})(globalThis.Celenica = globalThis.Celenica || {});
