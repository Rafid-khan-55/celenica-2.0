// The truss contest on phones: the receiving desk, a testing station, and the team's card on My pass.
(function (C) {
  "use strict";
  C.views = C.views || {};

  var UNDO_MS = 2 * 60 * 1000;

  // The demo answers at once, the live site later. `fail` is for when the live site cannot be reached.
  C.views.ask = function (result, then, fail) {
    if (result && typeof result.then === "function") result.then(then, fail || function () {});
    else then(result);
  };
  C.views.trussProblem = function (e) {
    if (e && (e.code === "PGRST202" || e.code === "42883")) return "Run database/15-truss.sql in Supabase first.";
    return e && e.code ? e.message : "No signal. Trying again.";
  };
  // Live site: calls `again` every `ms` while `root` is on the page and the page can be seen.
  C.views.keepFresh = function (app, root, ms, again) {
    if (!app.live) return;
    setTimeout(function tick() {
      if (!root.isConnected) return;
      if (!document.hidden) again();
      setTimeout(tick, ms);
    }, ms);
  };

  function ordinal(n) {
    var s = ["th", "st", "nd", "rd"], v = n % 100;
    return n + (s[(v - 20) % 10] || s[v] || s[0]);
  }
  function teamBlock(t, more) {
    var h = C.ui.h;
    return h("div", { class: "tteam" }, h("b", null, t.team), h("span", null, more));
  }
  function exit(app, label) {
    return C.ui.button(label || "Exit", function () {
      app.go(!app.live || app.store.role === "admin" ? "#/organiser/truss" : "#/");
    });
  }

  ///////////////////////////////////////////////// the receiving desk

  C.views.trussDesk = function (app) {
    var h = C.ui.h, store = app.store, T = C.truss, ask = C.views.ask;
    var d = app.session.desk || (app.session.desk = { num: "", weight: "", found: null, done: null });
    var seq = 0, box = null, foundBox = null, weightBox = null;
    var count = h("b"), of = h("span", null, "received"), strip = h("div"), pane = h("div", { class: "rpane" });
    var root = h("div", { class: "receive truss" },
      h("div", { class: "rbar" }, h("strong", null, "Truss desk"), h("div", { class: "counter" }, count, of), exit(app)),
      strip, pane);

    function offline(text) { strip.replaceChildren.apply(strip, text ? [h("div", { class: "offline" }, text)] : []); }
    function counter(r) { offline(""); count.textContent = r.received; of.textContent = "of " + r.total + " received"; }
    function fail(e) { offline(C.views.trussProblem(e)); }
    function recount() { ask(store.trussFind(null), counter, fail); }

    function lookup(toWeight) {
      var number = Number(d.num), mine = ++seq;
      d.found = "busy";
      paintFound();
      ask(store.trussFind(number), function (r) {
        if (mine !== seq) return;   // more has been typed since
        counter(r);
        d.found = r;
        paintFound();
        if (toWeight && weightBox) weightBox.focus();
      }, function (e) {
        if (mine !== seq) return;
        d.found = null;
        paintFound();
        fail(e);
      });
    }
    function find() {
      if (!d.num) return;
      d.num = String(Number(d.num)).padStart(3, "0");
      box.value = d.num;
      lookup(true);
    }
    function clear() {
      seq++;
      d.num = d.weight = "";
      d.found = d.done = null;
      draw();
      box.focus();
    }

    function accept(button) {
      var number = d.found.truss.number, grams = T.amount(d.weight), team = d.found.truss;
      if (!(grams > 0) || button.disabled) return;
      button.disabled = true;
      C.then(store.trussAccept(number, grams), function (res) {
        if (!res.ok) { button.disabled = false; return C.ui.toast(Object.values(res.errors)[0]); }
        if (res.result === "again") return lookup(false);
        d.done = { number: number, team: team.team, university: team.university, weight: grams,
                   station: res.truss.station, ahead: res.ahead, at: Date.now() };
        d.num = d.weight = "";
        d.found = null;
        if (!root.isConnected) return;
        draw();
        recount();
      });
    }

    // Everything under the number box. The box itself is never redrawn while it is being typed in.
    function paintFound() {
      var parts = [], r = d.found, id = d.num && T.code(Number(d.num));
      weightBox = null;
      if (!d.num) parts.push(h("p", { class: "hint" }, "Type the number after T-. For T-022, type 22 or 022."));
      else if (r === "busy") parts.push(h("p", { class: "hint" }, "Looking..."));
      else if (!r) parts.push(C.ui.button("Find " + id, find, "mainbtn"));
      else if (!r.truss) parts.push(h("div", { class: "st no", role: "status" }, h("b", null, "No team has " + id), "Check the number on the truss."));
      else {
        var t = r.truss;
        parts.push(teamBlock(t, [T.code(t.number), t.university].concat(r.members).join(" · ")));
        if (t.received_at) {
          parts.push(h("div", { class: "st info", role: "status" }, h("b", null, "Already received"),
            C.views.clock(t.received_at) + ", " + t.weight + " g, station " + t.station + (t.tested_at ? ", tested" : "")),
            C.ui.button("Clear", clear, "sidebtn quiet"));
        } else if (!t.paid) {
          parts.push(h("div", { class: "st no", role: "status" }, h("b", null, "Do not accept"), "Payment not confirmed. Send them to the help desk."),
            C.ui.button("Clear", clear, "sidebtn quiet"));
        } else {
          var button = C.ui.button("Accept and queue", function () { accept(button); }, "mainbtn ok");
          weightBox = h("input", { class: "num", id: "truss-weight", inputmode: "decimal", autocomplete: "off", value: d.weight,
            oninput: function () { d.weight = weightBox.value; button.disabled = !(T.amount(d.weight) > 0); },
            onkeydown: function (e) { if (e.key === "Enter") accept(button); } });
          button.disabled = !(T.amount(d.weight) > 0);
          parts.push(h("div", null, h("label", { for: "truss-weight" }, "Weight of the truss (grams)"), weightBox), button,
            C.ui.button("Cancel", clear, "sidebtn quiet"),
            h("p", { class: "check" }, "Fails the check? Press Cancel. Nothing is saved."));
        }
      }
      foundBox.replaceChildren.apply(foundBox, parts);
    }

    function done() {
      var x = d.done, id = T.code(x.number);
      var undo = Date.now() - x.at < UNDO_MS ? C.ui.button("Undo (2 minutes)", function () {
        C.then(store.trussUndo(x.number), function (res) {
          if (!res.ok) return C.ui.toast(Object.values(res.errors)[0]);
          C.ui.toast(id + " taken out of the queue.");
          d.done = null;
          d.num = String(x.number).padStart(3, "0");
          if (!root.isConnected) return;
          draw();
          recount();
        });
      }, "sidebtn quiet danger") : null;
      pane.replaceChildren.apply(pane, [
        h("div", { class: "st yes", role: "status" }, h("b", null, id + " queued at station " + x.station),
          (x.ahead > 0 ? ordinal(x.ahead + 1) + " in line" : "Next in line") + ". Put it on the station " + x.station + " rack."),
        teamBlock(x, x.university + " · " + x.weight + " g"),
        C.ui.button("Next truss", clear, "mainbtn"), undo].filter(Boolean));
    }

    function draw() {
      if (d.done) return done();
      box = h("input", { id: "truss-num", inputmode: "numeric", enterkeyhint: "search", maxlength: 4, autocomplete: "off",
        placeholder: "022", value: d.num,
        oninput: function () {
          d.num = C.text.ascii(box.value).replace(/\D/g, "");
          d.weight = "";
          d.found = null;
          seq++;
          if (d.num.length >= 3) lookup(false); else paintFound();
        },
        onkeydown: function (e) { if (e.key === "Enter") find(); } });
      foundBox = h("div", { class: "found" });
      pane.replaceChildren(h("div", null, h("label", { for: "truss-num" }, "Truss ID written on the truss"),
        h("div", { class: "idbox" }, h("span", { "aria-hidden": "true" }, "T-"), box)), foundBox);
      if (d.found === "busy" || (!d.found && d.num.length >= 3)) lookup(false); else paintFound();
    }

    draw();
    recount();
    C.views.keepFresh(app, root, 15000, recount);
    return root;
  };

  ///////////////////////////////////////////////// a testing station

  function remembered(value) {
    try {
      if (value !== undefined) localStorage.setItem("celencia-truss-station", value);
      return Number(localStorage.getItem("celencia-truss-station")) || 1;
    } catch (e) { return value || 1; }
  }

  C.views.trussStation = function (app) {
    var h = C.ui.h, store = app.store, T = C.truss, ask = C.views.ask;
    var s = app.session.station || (app.session.station = { n: remembered(), load: "", mm: "", head: null, fix: false });
    var seq = 0, topKey = null, lastKey = null;
    var select = h("select", { "aria-label": "Station", onchange: function () {
      s.n = remembered(Number(select.value));
      s.load = s.mm = "";
      s.head = null;
      s.fix = false;
      topKey = lastKey = null;
      top.replaceChildren(h("p", { class: "hint" }, "Loading..."));
      next.replaceChildren();
      last.replaceChildren();
      fetch();
    } });
    function options(many) {
      if (select.options.length === many) return;
      select.replaceChildren.apply(select, Array.from({ length: many }, function (_, i) { return h("option", { value: i + 1 }, "Station " + (i + 1)); }));
      select.value = String(s.n);
    }
    options(Math.max(6, s.n));
    var count = h("b"), strip = h("div"), top = h("div", { class: "part" }), next = h("div", { class: "part" }), last = h("div", { class: "part" });
    var root = h("div", { class: "receive truss" },
      h("div", { class: "rbar" }, select, h("div", { class: "counter" }, count, h("span", null, "in line")), exit(app)),
      strip, h("div", { class: "rpane" }, top, next, last));

    function offline(text) { strip.replaceChildren.apply(strip, text ? [h("div", { class: "offline" }, text)] : []); }
    function fetch() {
      var mine = ++seq;
      ask(store.trussStation(s.n), function (data) { if (mine === seq) { offline(""); paint(data); } },
        function (e) { if (mine === seq) offline(C.views.trussProblem(e)); });
    }
    // Sends a change. The buttons rest until it has been answered.
    function send(result, message) {
      var buttons = root.querySelectorAll(".rpane button");
      buttons.forEach(function (b) { b.disabled = true; });
      C.then(result, function (res) {
        buttons.forEach(function (b) { b.disabled = false; });
        C.ui.toast(res.ok ? message : Object.values(res.errors)[0]);
        if (res.ok) s.load = s.mm = "";
        topKey = lastKey = null;
        fetch();
      });
    }
    function box(id, label, value, keep) {
      var input = h("input", { class: "num", id: id, inputmode: "decimal", autocomplete: "off", value: value,
        oninput: function () { keep(input.value); } });
      return { field: h("div", null, h("label", { for: id }, label), input), input: input };
    }

    function paintTop(data) {
      var t = data.queue[0], parts = [];
      if (data.closed) parts.push(h("div", { class: "st no" }, h("b", null, "Station closed"), "The organiser closed it."));
      if (!t) parts.push(h("div", { class: "st info" }, h("b", null, "No truss waiting"), "New ones appear here by themselves."));
      else if (!data.closed) {
        var id = T.code(t.number);
        parts.push(h("div", { class: "tcode" }, id), teamBlock(t, [t.university, t.weight + " g"].join(" · ")),
          t.missed ? h("span", { class: "ttag" }, "missed " + t.missed + "×") : null);
        if (!t.called) parts.push(C.ui.button("Call this team", function () { send(store.trussCall(s.n, t.number), "Calling " + id); }, "mainbtn"));
        else {
          var save = C.ui.button("Save result", function () {
            var kg = T.amount(s.load), mm = T.amount(s.mm);
            if (kg === null) return C.ui.toast("Enter the failure load in kg.");
            if (s.mm.trim() && mm === null) return C.ui.toast("Enter the deformation in mm, or leave it empty.");
            send(store.trussResult(s.n, t.number, kg, mm), "Result saved for " + id);
          }, "mainbtn ok");
          var load = box("truss-load", "Failure load (kg)", s.load, function (v) { s.load = v; save.disabled = T.amount(v) === null; });
          var mm = box("truss-mm", "Deformation (mm)", s.mm, function (v) { s.mm = v; });
          save.disabled = T.amount(s.load) === null;
          parts.push(h("div", { class: "st loud" }, h("b", null, "Calling"), "Showing on the big screen and the team's phone."),
            h("div", { class: "pair" }, load.field, mm.field), save,
            C.ui.button("Not here, send to the back", function () { send(store.trussAway(s.n, t.number), id + " sent to the back"); }, "sidebtn quiet"));
        }
      }
      top.replaceChildren.apply(top, parts.filter(Boolean));
    }

    function paintLast(data) {
      var t = data.last;
      if (!t) return last.replaceChildren();
      var id = T.code(t.number);
      if (s.fix === t.number) {
        var kg = t.kg, mm = t.mm;
        var load = box("fix-load", "Load (kg)", String(t.kg), function (v) { kg = v; });
        var def = box("fix-mm", "Deformation (mm)", t.mm == null ? "" : String(t.mm), function (v) { mm = v; });
        return last.replaceChildren(h("div", { class: "fixbox" }, h("b", null, "Fix " + id), h("div", { class: "pair" }, load.field, def.field),
          h("div", { class: "row" }, C.ui.button("Save", function () {
            var load = T.amount(kg), deform = T.amount(mm);
            if (load === null) return C.ui.toast("Enter the failure load in kg.");
            if (String(mm == null ? "" : mm).trim() && deform === null) return C.ui.toast("Enter the deformation in mm, or leave it empty.");
            s.fix = false;
            send(store.trussFix(t.number, load, deform), id + " corrected");
          }, "small"), C.ui.button("Cancel", function () { s.fix = false; lastKey = null; paintLast(data); }, "quiet small"))));
      }
      last.replaceChildren(h("div", { class: "lastline" },
        h("span", null, "Last: ", h("b", null, id), " " + t.kg + " kg" + (t.mm == null ? "" : ", " + t.mm + " mm")),
        data.can_fix ? C.ui.button("Fix (2 min)", function () { s.fix = t.number; paintLast(data); }, "quiet small") : null));
    }

    function paint(data) {
      options(data.stations);
      if (s.n > data.stations) { s.n = 1; select.value = "1"; return fetch(); }
      count.textContent = data.waiting;
      var t = data.queue[0];
      // Redraw the top only when something on it changed, so a half typed result is never lost.
      if (s.head !== (t ? t.number : null)) { s.load = s.mm = ""; s.head = t ? t.number : null; }
      var key = JSON.stringify([data.closed, t && [t.number, t.called, t.missed, t.weight, t.team]]);
      if (key !== topKey) { topKey = key; paintTop(data); }
      var rest = data.queue.slice(1);
      next.replaceChildren(h("h3", null, "Next up"), h("ol", { class: "upnext" }, rest.length ? rest.map(function (q) {
        return h("li", null, h("b", null, T.code(q.number)),
          h("span", null, q.team + ", " + q.university, q.missed ? [" ", h("span", { class: "ttag" }, "missed " + q.missed + "×")] : null));
      }) : h("li", null, "Nobody after this one")));
      var other = JSON.stringify([data.last && [data.last.number, data.last.kg, data.last.mm], data.can_fix]);
      if (other !== lastKey && !(s.fix && data.last && s.fix === data.last.number && lastKey !== null)) { lastKey = other; paintLast(data); }
    }

    fetch();
    C.views.keepFresh(app, root, 5000, fetch);
    return root;
  };

  ///////////////////////////////////////////////// the team's card on My pass

  function state(t) {
    var h = C.ui.h;
    var box = function (kind, title, text) { return h("div", { class: "st " + kind, role: "status" }, h("b", null, title), text || null); };
    if (t.tested_at) return box("yes", "Tested: " + t.kg + " kg", (t.mm == null ? "" : "Deformation " + t.mm + " mm · ") + "Weight " + t.weight + " g");
    if (!t.received_at) return box("info", "Bring it to truss receiving station");
    if (t.closed) return box("info", "Station " + t.station + " is closed", "Your station will change. Watch this card.");
    if (t.called) return box("loud", "Go to station " + t.station + " now", "They are calling your truss.");
    return box("info", "Station " + t.station + " · " + (t.ahead ? t.ahead + " ahead of you" : "you are next"),
      t.missed ? "You missed your call, so you moved to the back." : "Stay close. Your place can change.");
  }

  // Empty for everyone who has no truss. Fills itself in, and keeps itself up to date until the result is in.
  C.views.trussCard = function (app, u) {
    var h = C.ui.h, store = app.store;
    var holder = h("div", { class: "truss-slot" });
    var had = app.session.myTruss && app.session.myTruss.id === u.id ? app.session.myTruss.truss : null;
    var shown = null, waiting = false;
    function paint(t) {
      var key = JSON.stringify(t);
      if (key === shown) return;
      shown = key;
      if (!t) return holder.replaceChildren();
      holder.replaceChildren(h("section", { class: "sheet truss-card" },
        h("h2", null, "Your truss · " + t.team),
        h("div", { class: "tcode" }, C.truss.code(t.number)),
        t.tested_at || t.received_at ? null : h("p", { class: "hint" }, h("strong", null, "This is your truss ID, not your test order."), " Write it big on the truss."),
        state(t),
        C.ui.button("See all queues", function () { app.go("#/board"); }, "quiet small")));
    }
    function fetch() {
      C.views.ask(store.myTruss(u.id), function (t) {
        app.session.myTruss = { id: u.id, truss: t };
        paint(t);
        if (t && !t.tested_at && !waiting) {
          waiting = true;
          C.views.keepFresh(app, holder, 15000, function () { if (!shown || shown.indexOf('"tested_at":null') >= 0) fetch(); });
        }
      });
    }
    paint(had);
    fetch();
    return holder;
  };
})(globalThis.Celenica = globalThis.Celenica || {});
