// Receiving on the live site, made to survive a weak signal: the list is kept on the phone, and each
// "Given" (or undo) is saved there first and then sent, in order, until the database has it.
// call(name, args) returns a Promise of the data. disk has get(key), set(key, value) and remove(key).
(function (C) {
  "use strict";

  C.phoneDisk = {
    get: function (key) { try { return JSON.parse(localStorage.getItem("celencia-kit-" + key)); } catch (e) { return null; } },
    set: function (key, value) { try { localStorage.setItem("celencia-kit-" + key, JSON.stringify(value)); } catch (e) { /* storage blocked or full */ } },
    remove: function (key) { try { localStorage.removeItem("celencia-kit-" + key); } catch (e) { /* storage blocked */ } }
  };

  C.remoteKits = function (store, call, disk, wait) {
    var list = disk.get("list");                 // { role, settings, people } as last heard from the database
    var queue = disk.get("queue") || [];         // [{ op: "give" | "undo", id, station, at, tried }]
    var problems = disk.get("problems") || [];   // marks the database did not accept
    var online = true, stopped = "", listeners = null, busy = Promise.resolve(), outcomes = {};

    function keep() {
      if (list) disk.set("list", list);
      disk.set("queue", queue);
      disk.set("problems", problems);
      if (listeners) listeners();
    }
    // A weak signal can leave a request hanging, so give up after a while. (Sending it again is safe.)
    function timed(name, args, ms) {
      return new Promise(function (resolve, reject) {
        var timer = setTimeout(function () { reject({ code: "", message: "Timed out" }); }, ms || wait || 8000);
        call(name, args).then(function (d) { clearTimeout(timer); resolve(d); }, function (e) { clearTimeout(timer); reject(e); });
      });
    }
    function heard(person, settings) {
      if (!list) return;
      if (settings) list.settings = settings;
      if (!person) return;
      var i = list.people.findIndex(function (p) { return p.id === person.id; });
      if (i < 0) list.people.push(person); else list.people[i] = person;
    }
    // The list with the marks that are still waiting to be sent laid over it.
    function view() {
      if (!list) return null;
      var waiting = {};
      queue.forEach(function (q) { waiting[q.id] = q; });
      return { role: list.role, settings: list.settings, people: list.people.map(function (p) {
        var q = waiting[p.id];
        if (!q) return p;
        return Object.assign({}, p, q.op === "give" ? { station: q.station, at: q.at, mine: true } : { station: null, at: null, mine: false });
      }) };
    }
    function person(id) {
      var v = view();
      return (v && v.people.find(function (p) { return p.id === id; })) || null;
    }

    function sendNext() {
      var item = queue[0];
      if (!item) return Promise.resolve();
      item.tried = true;
      keep();
      var args = item.op === "give" ? { code: item.id, at_station: item.station, tapped_at: item.at } : { code: item.id };
      return timed(item.op === "give" ? "give_kit" : "undo_kit", args).then(function (d) {
        online = true; stopped = "";
        queue.shift();
        heard(d.person);
        if (d.why === "closed" && list && !list.settings.closed_at) list.settings.closed_at = new Date().toISOString();
        if (item.op === "give") {
          outcomes[item.id] = d;
          if (d.result !== "given")
            problems.push({ id: item.id, name: d.person ? d.person.name : item.id, result: d.result, why: d.why || "",
                            station: d.person ? d.person.station : null, at: d.person ? d.person.at : null });
        }
        keep();
        return sendNext();
      }, function (e) {
        if (e.code === "P0001") {   // the database understood and said no: do not send it again
          online = true;
          queue.shift();
          outcomes[item.id] = { result: "refused", why: "other", message: e.message };
          problems.push({ id: item.id, name: item.id, result: "refused", why: "other", message: e.message, undo: item.op === "undo" });
          keep();
          return sendNext();
        }
        if (e.code) {   // signed out, access removed, or the database file not run: keep the marks
          online = true;
          stopped = e.code === "42501" ? "Sign in again to send the saved marks." : e.message;
        } else online = false;
        keep();
      });
    }
    function flush() {
      busy = busy.then(sendNext, sendNext);
      return busy;
    }

    store.kitData = view;
    store.loadKits = function () {
      return flush().then(function () { return timed("kit_list", {}, wait || 20000); }).then(function (data) {
        list = data;
        online = true;
        keep();
        return view();
      }, function (e) {
        if (e.code === "42501") { list = null; disk.remove("list"); throw e; }   // access was removed
        if (!e.code) online = false;
        if (!list || e.code) throw e;
        if (listeners) listeners();
        return view();
      });
    };
    store.kitCheck = function (id) {
      return timed("kit_check", { code: id }, wait || 4000).then(function (d) {
        online = true;
        heard(d.person, d.settings);
        keep();
        return { settings: list ? list.settings : d.settings, person: person(id) || d.person };
      }, function (e) {
        if (!e.code) online = false;
        return { settings: list && list.settings, person: person(id) };
      });
    };
    store.giveKit = function (id, station) {
      delete outcomes[id];
      queue.push({ op: "give", id: id, station: station, at: new Date().toISOString() });
      keep();
      return flush().then(function () { return outcomes[id] || { result: "queued", person: person(id) }; });
    };
    store.undoKit = function (id) {
      var i = queue.findIndex(function (q) { return q.id === id && q.op === "give" && !q.tried; });
      if (i >= 0) {   // never left the phone
        queue.splice(i, 1);
        keep();
        return Promise.resolve(C.result.ok());
      }
      delete outcomes[id];
      queue.push({ op: "undo", id: id });
      keep();
      return flush().then(function () {
        var o = outcomes[id];
        if (o && o.why === "other") {
          problems = problems.filter(function (p) { return p.id !== id; });
          keep();
          return C.result.message(o.message);
        }
        return C.result.ok();
      });
    };
    store.flushKits = flush;
    store.kitQueue = function () { return { waiting: queue.length, online: online, stopped: stopped, problems: problems }; };
    store.dismissKitProblem = function (id) {
      problems = problems.filter(function (p) { return p.id !== id; });
      keep();
    };
    store.onKits = function (fn) { listeners = fn; };
    // Names do not stay on the phone after signing out. Unsent marks do (they hold only IDs).
    store.forgetKits = function () { list = null; disk.remove("list"); };
  };
})(globalThis.Celenica = globalThis.Celenica || {});
