// Organiser numbers: unique headcount, sizes, money, likely duplicates, CSV.
(function (C) {
  "use strict";
  C.rules.reports = function (ctx) {
    var config = ctx.config, state = ctx.state, api = ctx.api;

    // Unique people who joined at least one registration with one of these payment states.
    function peopleWith(statuses, segId) {
      var ids = new Set();
      state.regs.forEach(function (r) {
        if (statuses.indexOf(r.payment.status) < 0 || (segId && r.segmentId !== segId)) return;
        r.members.forEach(function (m) { if (m.status === "accepted") ids.add(m.userId); });
      });
      return Array.from(ids);
    }

    api.stats = function () {
      var expected = peopleWith(["pending", "verified"]);
      var confirmed = peopleWith(["verified"]);
      var sizes = config.tshirtSizes.map(function (s) {
        var has = function (id) { return api.user(id).tshirt === s; };
        return { size: s, confirmed: confirmed.filter(has).length, expected: expected.filter(has).length };
      });
      var segments = config.segments.map(function (seg) {
        var live = state.regs.filter(function (r) { return r.segmentId === seg.id && r.payment.status !== "rejected"; });
        return { id: seg.id, name: seg.name, type: seg.type, entries: live.length,
                 people: peopleWith(["pending", "verified"], seg.id).length };
      });
      var money = state.regs.reduce(function (acc, r) {
        acc[r.payment.status] += r.payment.amount; return acc;
      }, { pending: 0, verified: 0, rejected: 0 });
      return { profiles: state.users.length, expected: expected.length, confirmed: confirmed.length,
               sizes: sizes, segments: segments, money: money };
    };

    api.possibleDuplicates = function () {
      var groups = {};
      state.users.forEach(function (u) {
        var k = C.text.nameKey(u.name) + "|" + C.text.university(u.university);
        (groups[k] = groups[k] || []).push(u);
      });
      return Object.keys(groups).map(function (k) { return groups[k]; })
        .filter(function (g) { return g.length > 1; });
    };

    api.csv = function () {
      var cell = function (v) {
        v = String(v);
        if (/^[=+\-@\t\r]/.test(v)) v = "'" + v;   // stop spreadsheet formula injection
        return '"' + v.replace(/"/g, '""') + '"';
      };
      var rows = [["ID", "Name", "Email", "Phone", "University", "Student ID", "T-shirt", "Contests", "Contest details"]];
      state.users.forEach(function (u) {
        var mine = state.regs.filter(function (r) {
          return r.members.some(function (m) { return m.userId === u.id && m.status === "accepted"; });
        });
        var segs = mine.map(function (r) {
          return api.segment(r.segmentId).name + (r.teamName ? " / " + r.teamName : "") + " (" + r.payment.status + ")";
        }).join("; ");
        rows.push([u.id, u.name, u.email, C.text.localPhone(u.phone), u.university, u.studentId, u.tshirt, segs,
          mine.map(api.infoText).filter(Boolean).join("; ")]);
      });
      return rows.map(function (r) { return r.map(cell).join(","); }).join("\r\n");
    };
  };
})(globalThis.Celenica = globalThis.Celenica || {});
