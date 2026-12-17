// The truss contest: team IDs, the receiving desk, the station queues, results and the big screen.
// The pure helpers at the top are used by the screens in both modes. The functions below them are
// the offline demo; on the live site remote.js asks the database (database/15-truss.sql).
// Both give the same shapes, so change the two together.
(function (C) {
  "use strict";

  function code(number) { return "T-" + String(number).padStart(3, "0"); }

  // "Bangladesh University of ... (BUET)" is too long for the big screen: show what is in the brackets.
  function shortName(university) {
    var m = String(university || "").match(/\(([^()]{2,12})\)\s*$/);
    return m ? m[1] : university;
  }

  // What was typed in a number box, in any digits: a number that is 0 or more, or null.
  function amount(text) {
    var t = C.text.ascii(String(text == null ? "" : text)).trim().replace(",", ".");
    return /^(\d+(\.\d*)?|\.\d+)$/.test(t) ? Number(t) : null;
  }

  // Empties closed stations and evens out the open ones, moving from the back of the longest lines.
  // waiting: [{ number, station, place }], open: station numbers in order.
  // Returns what moves: [{ number, from, to, place }]. admin_truss_share in the database does the same.
  function share(waiting, open) {
    var q = waiting.map(function (t) { return { number: t.number, was: t.station, station: t.station, place: t.place }; });
    var top = q.reduce(function (max, t) { return Math.max(max, t.place); }, 0);
    var at = function (n) { return q.filter(function (t) { return t.station === n; }); };
    var fewest = function () {
      return open.reduce(function (best, n) { return best === null || at(n).length < at(best).length ? n : best; }, null);
    };
    q.filter(function (t) { return open.indexOf(t.station) < 0; })
      .sort(function (a, b) { return a.was - b.was || a.place - b.place || a.number - b.number; })
      .forEach(function (t) { t.station = fewest(); t.place = ++top; });
    for (var guard = 0; guard < 5000; guard++) {
      var lo = fewest();
      var hi = open.reduce(function (best, n) { return at(n).length > at(best).length ? n : best; }, open[0]);
      if (at(hi).length - at(lo).length <= 1) break;
      var last = at(hi).sort(function (a, b) { return b.place - a.place || b.number - a.number; })[0];
      last.station = lo;
      last.place = ++top;
    }
    return q.filter(function (t) { return t.station !== t.was; })
      .sort(function (a, b) { return a.station - b.station || a.place - b.place; })
      .map(function (t) { return { number: t.number, from: t.was, to: t.station, place: t.place }; });
  }

  C.truss = { code: code, shortName: shortName, amount: amount, share: share };

  C.rules.truss = function (ctx) {
    var config = ctx.config, state = ctx.state, api = ctx.api;
    var bad = C.result.message;

    function truss() {
      return state.truss || (state.truss = { contest: null, stations: 6, closed: [], paused_at: null, items: {}, seq: 0 });
    }
    function isOpen(n) { var s = truss(); return n >= 1 && n <= s.stations && s.closed.indexOf(n) < 0; }
    function openStations() {
      var out = [];
      for (var n = 1; n <= truss().stations; n++) if (isOpen(n)) out.push(n);
      return out;
    }
    // [{ entry, item, reg }] for every truss whose team still exists.
    function all() {
      var items = truss().items;
      return Object.keys(items).map(function (id) { return { entry: Number(id), item: items[id], reg: api.reg(Number(id)) }; })
        .filter(function (x) { return x.reg; })
        .sort(function (a, b) { return a.item.number - b.item.number; });
    }
    function byNumber(n) { return all().filter(function (x) { return x.item.number === Number(n); })[0]; }
    function inOrder(a, b) { return a.item.place - b.item.place || a.item.number - b.item.number; }
    function waitingAt(n) {
      return all().filter(function (x) { return x.item.station === n && !x.item.tested_at; }).sort(inOrder);
    }
    function json(x) {
      if (!x) return null;
      var t = x.item, leader = api.user(x.reg.leaderId) || {};
      return { number: t.number, team: x.reg.teamName, university: leader.university, weight: t.weight || null,
        received_at: t.received_at || null, station: t.station || null, place: t.place || null, called: !!t.called_at,
        missed: t.missed || 0, kg: t.kg == null ? null : t.kg, mm: t.mm == null ? null : t.mm,
        tested_at: t.tested_at || null, paid: x.reg.payment.status === "verified" };
    }
    function members(x) {
      if (!x) return [];
      return x.reg.members.filter(function (m) { return m.status === "accepted"; })
        .sort(function (a, b) { return (b.userId === x.reg.leaderId) - (a.userId === x.reg.leaderId); })
        .map(function (m) { return (api.user(m.userId) || {}).name; });
    }
    function confirmed() {
      return state.regs.filter(function (r) { return r.segmentId === truss().contest && r.payment.status === "verified"; });
    }
    function done(extra) { ctx.changed(); return C.result.ok(extra); }

    api.trussBoard = function () {
      var s = truss(), list = all(), stations = [];
      for (var n = 1; n <= s.stations; n++) {
        var q = waitingAt(n);
        stations.push({ station: n, closed: !isOpen(n), waiting: q.length, queue: q.slice(0, 5).map(function (x) {
          var j = json(x);
          return { number: j.number, team: j.team, university: j.university, called: j.called };
        }) });
      }
      return {
        tested: list.filter(function (x) { return x.item.tested_at; }).length,
        waiting: list.filter(function (x) { return x.item.received_at && !x.item.tested_at; }).length,
        paused_at: s.paused_at, stations: stations,
        results: list.filter(function (x) { return x.item.tested_at && (!s.paused_at || x.item.tested_at <= s.paused_at); })
          .sort(function (a, b) { return b.item.tested_at.localeCompare(a.item.tested_at) || a.item.number - b.item.number; })
          .slice(0, 8).map(json)
      };
    };

    api.myTruss = function (userId) {
      var x = all().filter(function (y) {
        return y.reg.segmentId === truss().contest &&
          y.reg.members.some(function (m) { return m.userId === userId && m.status === "accepted"; });
      })[0];
      if (!x) return null;
      var t = x.item;
      var ahead = t.station ? waitingAt(t.station).filter(function (o) { return inOrder(o, x) < 0; }).length : 0;
      return Object.assign(json(x), { ahead: ahead, closed: !!t.station && !isOpen(t.station) });
    };

    api.trussFind = function (number) {
      var list = all(), x = number == null ? null : byNumber(number);
      return { received: list.filter(function (y) { return y.item.received_at; }).length, total: list.length,
               truss: json(x), members: members(x) };
    };
    api.trussAccept = function (number, grams) {
      var x = byNumber(number), s = truss();
      if (!x) return bad("No team has this truss ID.");
      if (x.item.received_at) return C.result.ok({ result: "again", truss: json(x) });
      if (x.reg.payment.status !== "verified") return bad("This team's payment is not confirmed.");
      if (!(grams > 0 && grams <= 100000)) return bad("Enter the weight in grams.");
      var station = openStations().reduce(function (best, n) {
        return best === null || waitingAt(n).length < waitingAt(best).length ? n : best;
      }, null);
      if (station === null) return bad("No station is open.");
      Object.assign(x.item, { weight: grams, received_at: new Date().toISOString(), station: station, place: ++s.seq });
      return done({ result: "accepted", truss: json(x), ahead: waitingAt(station).length - 1 });
    };
    api.trussUndo = function (number) {
      var x = byNumber(number);
      if (!x || !x.item.received_at) return C.result.ok();
      if (x.item.tested_at || x.item.called_at) return bad("This truss is being tested or is done. It cannot be taken out.");
      truss().items[x.entry] = { number: x.item.number, missed: 0 };
      return done();
    };

    api.trussStation = function (station) {
      var q = waitingAt(station);
      var last = all().filter(function (x) { return x.item.station === station && x.item.tested_at; })
        .sort(function (a, b) { return b.item.tested_at.localeCompare(a.item.tested_at); })[0];
      return { stations: truss().stations, closed: !isOpen(station), waiting: q.length, queue: q.slice(0, 5).map(json),
               last: json(last), can_fix: !!last };
    };
    // The truss at the front of the station, or nothing if the queue changed under the operator.
    function head(station, number) {
      var h = waitingAt(station)[0];
      return h && h.item.number === number ? h.item : null;
    }
    var changed = "The queue changed. Check the screen again.";
    api.trussCall = function (station, number) {
      if (!isOpen(station)) return bad("This station is closed.");
      var t = head(station, number);
      if (!t) return bad(changed);
      t.called_at = t.called_at || new Date().toISOString();
      return done();
    };
    api.trussAway = function (station, number) {
      var t = head(station, number);
      if (!t) return bad(changed);
      Object.assign(t, { place: ++truss().seq, called_at: null, missed: (t.missed || 0) + 1 });
      return done();
    };
    function badResult(kg, mm) {
      if (!(kg >= 0 && kg <= 100000) || kg === null) return "Enter the failure load in kg.";
      if (mm !== null && !(mm >= 0 && mm <= 100000)) return "Enter the deformation in mm, or leave it empty.";
      return null;
    }
    api.trussResult = function (station, number, kg, mm) {
      var t = head(station, number);
      if (!t) return bad(changed);
      if (!t.called_at) return bad("Call the team first.");
      if (badResult(kg, mm)) return bad(badResult(kg, mm));
      Object.assign(t, { kg: kg, mm: mm, tested_at: new Date().toISOString(), called_at: null });
      return done();
    };
    api.trussFix = function (number, kg, mm) {
      var x = byNumber(number);
      if (!x || !x.item.tested_at) return bad("This truss has no result yet.");
      if (badResult(kg, mm)) return bad(badResult(kg, mm));
      Object.assign(x.item, { kg: kg, mm: mm });
      return done();
    };

    api.trussAdmin = function () {
      var s = truss(), list = all();
      return {
        setup: { contest: s.contest, stations: s.stations, closed: s.closed.slice(), paused_at: s.paused_at },
        contests: config.segments.filter(function (c) { return c.type === "team"; }).map(function (c) { return { id: c.id, name: c.name }; }),
        confirmed: confirmed().length,
        without_id: confirmed().filter(function (r) { return !s.items[r.id]; }).length,
        trusses: list.map(function (x) { return Object.assign(json(x), { members: members(x) }); })
      };
    };
    api.trussSet = function (changes) {
      var s = truss(), list = all();
      var contest = changes.contest !== undefined ? changes.contest || null : s.contest;
      var stations = changes.stations !== undefined ? changes.stations : s.stations;
      if (contest !== s.contest) {
        if (list.some(function (x) { return x.item.received_at; }))
          return bad("Trusses have been received already, so the contest cannot be changed.");
        if (contest && api.segment(contest).type !== "team") return bad("Choose a team contest.");
      }
      if (!(stations >= 1 && stations <= 20)) return bad("Stations can be 1 to 20.");
      var busy = list.filter(function (x) { return x.item.station > stations && !x.item.tested_at; })
        .map(function (x) { return x.item.station; }).sort(function (a, b) { return a - b; })[0];
      if (busy) return bad("Station " + busy + " still has trusses. Close it and share them out first.");
      var closed = (changes.closed !== undefined ? changes.closed : s.closed)
        .filter(function (n, i, a) { return n >= 1 && n <= stations && a.indexOf(n) === i; }).sort(function (a, b) { return a - b; });
      if (closed.length >= stations) return bad("At least one station has to stay open.");
      list.forEach(function (x) {   // nothing is being tested at a station that has just closed
        if (!x.item.tested_at && closed.indexOf(x.item.station) >= 0 && s.closed.indexOf(x.item.station) < 0) x.item.called_at = null;
      });
      if (contest !== s.contest) s.items = {};
      s.contest = contest;
      s.stations = stations;
      s.closed = closed;
      if (changes.paused !== undefined) s.paused_at = changes.paused ? s.paused_at || new Date().toISOString() : null;
      return done();
    };
    api.trussGiveIds = function () {
      var s = truss();
      if (!s.contest) return bad("Choose the truss contest first.");
      var next = Object.keys(s.items).reduce(function (max, id) { return Math.max(max, s.items[id].number); }, 0);
      var waiting = confirmed().filter(function (r) { return !s.items[r.id]; })
        .map(function (r) { return { id: r.id, at: Math.random() }; }).sort(function (a, b) { return a.at - b.at; });
      waiting.forEach(function (r) { s.items[r.id] = { number: ++next, missed: 0 }; });
      return done({ made: waiting.length });
    };
    api.trussMove = function (number, station, asNext) {
      var x = byNumber(number);
      if (!x || !x.item.received_at || x.item.tested_at) return bad("That truss is not waiting.");
      if (x.item.called_at) return bad("That truss is being called or tested at station " + x.item.station + ".");
      if (!isOpen(station)) return bad("That station is closed.");
      var q = waitingAt(station).filter(function (o) { return o !== x && o.entry !== x.entry; });
      var place = null;
      if (asNext && q[0]) {
        if (!q[0].item.called_at) place = q[0].item.place - 1;
        else if (q[1]) place = (q[0].item.place + q[1].item.place) / 2;   // right after the one being tested
      }
      x.item.station = station;
      x.item.place = place === null ? ++truss().seq : place;
      return done();
    };
    api.trussShare = function (apply) {
      var waiting = all().filter(function (x) { return x.item.received_at && !x.item.tested_at; });
      var moves = share(waiting.map(function (x) { return { number: x.item.number, station: x.item.station, place: x.item.place }; }), openStations());
      if (!apply) return C.result.ok({ moves: moves });
      var s = truss();
      moves.slice().sort(function (a, b) { return a.place - b.place; }).forEach(function (m) {
        Object.assign(byNumber(m.number).item, { station: m.to, place: ++s.seq, called_at: null });
      });
      return done({ moves: moves });
    };
  };
})(globalThis.Celenica = globalThis.Celenica || {});
