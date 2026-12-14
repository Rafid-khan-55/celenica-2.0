// Organiser numbers: unique headcount, sizes, money, likely duplicates, lists to download.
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

    // Text for a spreadsheet file from rows of values.
    api.toCsv = function (rows) {
      var cell = function (v) {
        v = String(v == null ? "" : v);
        if (/^[=+\-@\t\r]/.test(v)) v = "'" + v;   // stop spreadsheet formula injection
        return '"' + v.replace(/"/g, '""') + '"';
      };
      return rows.map(function (r) { return r.map(cell).join(","); }).join("\r\n");
    };

    // A person's entries in one of these payment states, as one line of text.
    function contestsOf(u, statuses) {
      return state.regs.filter(function (r) {
        return statuses.indexOf(r.payment.status) >= 0 &&
          r.members.some(function (m) { return m.userId === u.id && m.status === "accepted"; });
      });
    }
    function contestNames(entries) {
      return entries.map(function (r) {
        return api.segment(r.segmentId).name + (r.teamName ? " / " + r.teamName : "") + " (" + r.payment.status + ")";
      }).join("; ");
    }

    // The full file, with every person and every detail.
    api.csv = function () {
      var rows = [["ID", "Name", "Email", "Phone", "University", "Student ID", "T-shirt", "Contests", "Contest details"]];
      state.users.forEach(function (u) {
        var mine = contestsOf(u, STATES.all);
        rows.push([u.id, u.name, u.email, C.text.localPhone(u.phone), u.university, u.studentId, u.tshirt,
          contestNames(mine), mine.map(api.infoText).filter(Boolean).join("; ")]);
      });
      return api.toCsv(rows);
    };

    // Everyone who typed a code, plus the ambassadors' own registrations (they get money back without a place).
    api.moneyBackRows = function () {
      var list = api.ambassadorList() || [], byCode = {}, byId = {};
      list.forEach(function (a) { byCode[a.code] = a; byId[a.id] = a; });
      var rows = [["Ambassador code", "Ambassador ID", "Ambassador name", "Ambassador phone", "Contest", "Team",
        "ID", "Name", "Method", "Paid from", "Amount", "Payment status", "Money back"]];
      state.regs.map(function (r) {
        var own = byId[r.leaderId];
        // An ambassador's own registration is listed under their own code, unless it holds a place on another's.
        return { r: r, own: !!own && !r.hasToken, code: own && !r.hasToken ? own.code : r.refCode };
      }).filter(function (x) { return x.code; })
        .sort(function (a, b) { return a.code.localeCompare(b.code) || b.own - a.own; })
        .forEach(function (x) {
          var r = x.r, a = byCode[x.code] || {}, u = api.user(r.leaderId), p = r.payment;
          var due = p.status === "verified" ? "Yes" : p.status === "pending" ? "After the payment is confirmed" : "No";
          if (x.own) due = due === "Yes" ? "Yes, own registration" : due;
          else if (!r.hasToken) due = "No";
          rows.push([x.code, a.id || "", a.name || "", a.phone ? C.text.localPhone(a.phone) : "", api.segment(r.segmentId).name, r.teamName,
            u.id, u.name, p.method, C.text.localPhone(p.sender), p.amount, PAYMENT[p.status], due]);
        });
      return rows;
    };

    // Lists for other organisers: one contest (or "" for everyone), which payments count, and chosen columns.
    var STATES = { confirmed: ["verified"], expected: ["verified", "pending"], all: ["verified", "pending", "rejected"] };
    var PAYMENT = { verified: "Confirmed", pending: "Being checked", rejected: "Rejected" };

    // `on` marks the columns ticked to begin with. Phone and email start unticked: share them only if needed.
    api.exportColumns = function (segId) {
      var col = function (id, label, on) { return { id: id, label: label, on: !!on }; };
      var cols = [col("id", "ID", true), col("name", "Name", true), col("university", "University", true),
        col("studentId", "Student ID"), col("phone", "Phone"), col("email", "Email"), col("tshirt", "T-shirt")];
      if (!segId) return cols.concat(col("contests", "Contests"));
      var seg = api.segment(segId);
      if (seg.type === "team") cols.push(col("team", "Team", true), col("role", "Leader or member", true));
      (seg.fields || []).forEach(function (f) { cols.push(col("info_" + f.id, f.label, true)); });
      return cols.concat(col("payment", "Payment status"));
    };

    // Returns rows. The first row is the headings, then one row per person.
    api.exportList = function (segId, who, picked) {
      var cols = api.exportColumns(segId).filter(function (c) { return picked.indexOf(c.id) >= 0; });
      var statuses = STATES[who];
      var person = function (id) {
        var u = api.user(id);
        return { id: u.id, name: u.name, university: u.university, studentId: u.studentId,
                 phone: C.text.localPhone(u.phone), email: u.email, tshirt: u.tshirt };
      };
      var lines = [];
      if (!segId) {
        // "all" includes people who made a profile and joined nothing.
        var ids = who === "all" ? state.users.map(function (u) { return u.id; }) : peopleWith(statuses);
        var order = state.users.filter(function (u) { return ids.indexOf(u.id) >= 0; });
        lines = order.map(function (u) {
          var line = person(u.id);
          line.contests = contestNames(contestsOf(u, statuses));
          return line;
        });
      } else {
        state.regs.filter(function (r) { return r.segmentId === segId && statuses.indexOf(r.payment.status) >= 0; })
          .sort(function (a, b) { return String(a.teamName || "").localeCompare(String(b.teamName || "")); })
          .forEach(function (r) {
            r.members.filter(function (m) { return m.status === "accepted"; })
              .sort(function (a, b) { return (b.userId === r.leaderId) - (a.userId === r.leaderId); })
              .forEach(function (m) {
                var line = person(m.userId);
                line.team = r.teamName;
                line.role = m.userId === r.leaderId ? "Leader" : "Member";
                line.payment = PAYMENT[r.payment.status];
                Object.keys(r.info || {}).forEach(function (k) { line["info_" + k] = r.info[k]; });
                lines.push(line);
              });
          });
      }
      return [cols.map(function (c) { return c.label; })].concat(lines.map(function (line) {
        return cols.map(function (c) { return line[c.id] || ""; });
      }));
    };
  };
})(globalThis.Celenica = globalThis.Celenica || {});
