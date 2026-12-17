// The receiving page, for volunteers and the help desk: scan the QR (or search), check the student ID card,
// hand over the kit and tap Given. Built to fit a small phone without scrolling.
(function (C) {
  "use strict";
  C.views = C.views || {};

  var UNDO_MS = 2 * 60 * 1000;

  C.views.clock = function (iso) {
    return new Date(iso).toLocaleTimeString("en-GB", { timeZone: "Asia/Dhaka", hour: "2-digit", minute: "2-digit" });
  };
  var place = function (station) { return station === 0 ? "the help desk" : "Station " + station; };

  function remembered(value) {
    try {
      if (value !== undefined) localStorage.setItem("celencia-station", value);
      return Number(localStorage.getItem("celencia-station") || 1);
    } catch (e) { return value === undefined ? 1 : value; }
  }

  C.views.receive = function (app) {
    var h = C.ui.h, store = app.store;
    var first = store.kitData();
    if (!first) return h("div", { class: "sheet narrow" },
      h("p", null, "The list could not be loaded. Check the internet and try again. (If this is the first time, database/14-receiving.sql may not have been run.)"),
      h("div", { class: "row" }, C.ui.button("Try again", app.refresh), C.ui.button("Exit", leave, "quiet")));

    var at = app.session.receive || (app.session.receive = { station: remembered(), id: null, fresh: 0, q: "", skip: "", skipUntil: 0 });
    var desk = first.role === "admin" || first.role === "helpdesk";
    if (at.station > first.settings.stations || (at.station === 0 && !desk)) at.station = 1;
    var checking = false;

    function leave() {
      C.scanner.stop();
      if (app.live && store.role === "admin") app.go("#/organiser/receive");
      else app.go(app.live ? "#/" : "#/organiser/receive");
    }

    var select = h("select", { "aria-label": "I am at", onchange: function () { at.station = remembered(Number(select.value)); draw(); } },
      Array.from({ length: first.settings.stations }, function (_, i) { return h("option", { value: i + 1 }, "Station " + (i + 1)); }),
      desk ? h("option", { value: 0 }, "Help desk") : null);
    select.value = String(at.station);
    var count = h("b"), strip = h("div"), pane = h("div", { class: "rpane" });
    var root = h("div", { class: "receive" },
      h("div", { class: "rbar" }, select,
        h("div", { class: "counter" }, count, h("span", null, "kits left")),
        C.ui.button("Exit", leave)),
      strip, pane);

    function person() {
      var data = store.kitData();
      return data && data.people.find(function (p) { return p.id === at.id; });
    }

    // The counter and anything about the signal or marks that were not accepted.
    function drawTop() {
      var data = store.kitData();
      if (!data) return;
      count.textContent = C.receiving.left(data, at.station);
      var q = store.kitQueue(), notes = [];
      if (q.stopped) notes.push(h("div", { class: "offline" }, q.stopped + (q.waiting ? " " + q.waiting + " saved on this phone." : "")));
      else if (!q.online) notes.push(h("div", { class: "offline" }, "No signal. " + (q.waiting ? q.waiting + " saved, will send later." : "Marks are saved and sent later.")));
      q.problems.filter(function (p) { return p.id !== at.id; }).slice(0, 2).forEach(function (p) {
        var text = p.result === "again" ? p.name + " (" + p.id + ") had already received a kit at " + place(p.station) + "."
          : p.undo ? "The undo for " + p.id + " did not go through. " + p.message
          : p.name + " (" + p.id + ") was not accepted: " + (p.why === "closed" ? "the stations are closed." : p.why === "unpaid" ? "payment not confirmed." : p.message || "tell the organiser.");
        notes.push(h("button", { type: "button", class: "problem", onclick: function () { store.dismissKitProblem(p.id); drawTop(); } }, text + " (tap to clear)"));
      });
      strip.replaceChildren.apply(strip, notes);
    }

    function open(id) {
      C.scanner.pause();
      at.id = id;
      at.q = "";
      at.fresh = 0;
      draw();
      var found = person();
      // Ask for this one person again: another station may have just served them.
      checking = !found;
      if (!found) draw();
      C.then(store.kitCheck(id), function () {
        checking = false;
        if (at.id === id && root.isConnected) draw();
      });
    }
    function next() {
      store.dismissKitProblem(at.id);
      at.skip = at.id;   // the camera may still be looking at the same QR
      at.skipUntil = Date.now() + 4000;
      at.id = null;
      at.fresh = 0;
      draw();
    }
    function give() {
      var id = at.id;
      at.fresh = Date.now();
      var result = store.giveKit(id, at.station);
      draw();
      setTimeout(function () { if (at.id === id && root.isConnected) draw(); }, UNDO_MS + 500);   // the undo button goes away
      C.then(result, function (r) {
        if (at.id === id && r && (r.result === "again" || r.result === "refused")) {
          at.fresh = 0;
          if (r.result === "refused") C.ui.toast("Not accepted. Send them to the help desk.");
        }
        if (root.isConnected) draw();
      });
    }
    function undo() {
      var id = at.id;
      at.fresh = 0;
      var result = store.undoKit(id);
      draw();
      C.then(result, function (r) {
        if (!r.ok) C.ui.toast(Object.values(r.errors)[0]);
        if (root.isConnected) draw();
      });
    }

    // What the camera or the search gave us: a CEL ID.
    function read(text) {
      var id = String(text).trim().toUpperCase();
      var prefix = app.config.idPrefix.toUpperCase();
      if (at.id || id.indexOf(prefix) !== 0 || !/^\d{1,7}$/.test(id.slice(prefix.length))) return;
      if (id === at.skip && Date.now() < at.skipUntil) return;
      if (navigator.vibrate) navigator.vibrate(60);
      open(id);
    }

    function idle() {
      var video = h("video", { muted: true, playsinline: true, autoplay: true });
      video.muted = true;
      var label = h("span", null, "Tap to turn on the camera");
      var camera = h("button", { type: "button", class: "camera", onclick: turnOn }, video, h("span", { class: "frame" }), label);
      function turnOn() {
        label.textContent = "Starting the camera...";
        C.scanner.start(video, read, function () {
          camera.classList.remove("on");
          label.textContent = "No camera here. Type the CEL ID or name below.";
        });
        video.onplaying = function () { camera.classList.add("on"); label.textContent = "Point at the QR"; };
      }
      var matches = h("div", { class: "matches" });
      var box = h("input", { type: "search", name: "find", value: at.q, autocomplete: "off", "aria-label": "Type CEL ID or name",
        placeholder: "Or type CEL ID or name", oninput: function () { at.q = box.value; search(); },
        onkeydown: function (e) { if (e.key === "Enter") { var b = matches.querySelector("button"); if (b) b.click(); } } });
      function search() {
        var q = at.q.trim().toLowerCase();
        var digits = q.replace(/\D/g, "");
        var idLike = /^(cel)?[\s-]*\d+$/.test(q);
        var found = q.length < 2 ? [] : store.kitData().people.filter(function (p) {
          return idLike ? p.id.replace(/\D/g, "").indexOf(digits) >= 0 : p.name.toLowerCase().indexOf(q) >= 0;
        });
        matches.replaceChildren.apply(matches, found.slice(0, 4).map(function (p) {
          return h("button", { type: "button", class: "match", onclick: function () { open(p.id); } },
            h("b", null, p.id), " " + p.name + ", " + p.university);
        }).concat(q.length >= 2 && !found.length ? [h("p", { class: "hint" }, "Nobody matches.")] : [],
          found.length > 4 ? [h("p", { class: "hint" }, found.length - 4 + " more. Type more.")] : []));
        camera.classList.toggle("small", q.length >= 2);
      }
      pane.replaceChildren(camera, box, matches);
      search();
      if (C.scanner.on()) turnOn();
    }

    function card() {
      var data = store.kitData(), p = person();
      if (!p) {
        return pane.replaceChildren(
          h("div", { class: "st " + (checking ? "info" : "no") }, h("b", null, checking ? "Checking..." : "Not found"),
            checking ? at.id : "No participant has the ID " + at.id + "."),
          C.ui.button("Next person", next, "mainbtn"));
      }
      var fresh = p.at && at.fresh && Date.now() - at.fresh < UNDO_MS;
      var closed = data.settings.closed_at && at.station !== 0;
      var state = p.at ? (fresh ? ["info", "Marked as given", "At " + C.views.clock(p.at)]
          : ["no", "Already received", "At " + C.views.clock(p.at) + ", " + place(p.station)])
        : closed ? ["no", "Stations are closed", "Send to the help desk."]
        : p.paid === "pending" ? ["no", "Do not give", "Payment not confirmed. Send to the help desk."]
        : p.paid !== "yes" ? ["no", "Do not give", "Not registered for any contest. Send to the help desk."]
        : ["yes", "OK to collect", p.assigned && at.station && p.assigned !== at.station
            ? "Payment confirmed. Listed for Station " + p.assigned + ", you can still give it." : "Payment confirmed"];
      var can = !p.at && !closed && p.paid === "yes";
      var buttons = can
        ? [h("p", { class: "check" }, "Check the student ID card first"),
           C.ui.button("Given", give, "mainbtn ok"), C.ui.button("Cancel", next, "sidebtn quiet")]
        : [fresh ? C.ui.button("Undo (2 minutes)", undo, "sidebtn quiet danger")
             : p.at && data.role === "admin" ? C.ui.confirmButton("Undo", undo) : null,
           C.ui.button("Next person", next, "mainbtn")];
      pane.replaceChildren.apply(pane, [
        h("div", { class: "st " + state[0], role: "status" }, h("b", null, state[1]), state[2]),
        h("div", { class: "who" }, h("b", null, p.name), h("span", null, p.university), h("span", null, p.id)),
        h("div", { class: "size" }, h("span", null, "T-shirt size"), h("b", null, p.tshirt))
      ].concat(buttons.filter(Boolean)));
    }

    function draw() {
      drawTop();
      if (at.id) card(); else idle();
    }

    // Marks sent later, or a fresh list, change the counter and the warnings.
    store.onKits(function () { if (root.isConnected) drawTop(); });
    if (app.live) {
      clearInterval(C.views.receive.timer);
      var loaded = Date.now();
      C.views.receive.timer = setInterval(function () {
        if (!root.isConnected) return clearInterval(C.views.receive.timer);
        // send anything waiting every 10 seconds, and fetch the whole list again every 5 minutes
        if (Date.now() - loaded > 5 * 60 * 1000) { loaded = Date.now(); store.loadKits().catch(function () { /* keep the list */ }); }
        else if (store.kitQueue().waiting || !store.kitQueue().online) {
          if (store.kitQueue().waiting) store.flushKits(); else store.loadKits().catch(function () {});
        }
      }, 10000);
    }
    draw();
    return root;
  };
})(globalThis.Celenica = globalThis.Celenica || {});
