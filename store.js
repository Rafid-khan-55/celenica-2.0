// All the rules live here. In the demo the data stays in this browser.
// In the real version these same rules move into the Supabase database.
(function (root) {
  "use strict";

  var BN_DIGITS = "০১২৩৪৫৬৭৮৯";
  function ascii(s) {
    return String(s == null ? "" : s).replace(/[০-৯]/g, function (d) { return BN_DIGITS.indexOf(d); }).trim();
  }
  function normEmail(s) { return ascii(s).toLowerCase(); }
  function normPhone(s) {
    var d = ascii(s).replace(/[\s\-().]/g, "");
    var m = d.match(/^(?:\+?880|0)(1[3-9]\d{8})$/);
    return m ? "+880" + m[1] : null;
  }
  function normStudentId(s) { return ascii(s).toUpperCase().replace(/[^\p{L}\p{N}]/gu, ""); }
  function normUni(s) { return ascii(s).toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, ""); }
  function normTrx(s) { return ascii(s).toUpperCase().replace(/\s/g, ""); }
  function nameKey(s) {
    return ascii(s).toLowerCase().split(/[^\p{L}\p{M}]+/u).filter(Boolean).sort().join(" ");
  }
  function localPhone(p) { return "0" + p.slice(4, 8) + "-" + p.slice(8); }

  function emptyState() { return { users: [], regs: [], nextUser: 1, nextReg: 1 }; }

  function createStore(config, state, onChange) {
    state = state || emptyState();
    var changed = function () { if (onChange) onChange(state); };
    var fail = function (errors) { return { ok: false, errors: errors }; };
    var bad = function (msg) { return fail({ form: msg }); };

    function user(id) { return state.users.find(function (u) { return u.id === id; }); }
    function reg(id) { return state.regs.find(function (r) { return r.id === id; }); }
    function segment(id) { return config.segments.find(function (s) { return s.id === id; }); }
    function findUserByEmail(email) {
      var e = normEmail(email);
      return state.users.find(function (u) { return u.email === e; });
    }
    function normId(s) {
      var t = ascii(s).toUpperCase().replace(/\s/g, "");
      if (/^\d+$/.test(t)) t = config.idPrefix + t.padStart(4, "0");
      return t;
    }
    // The registration a person has actually joined in a segment.
    function joined(userId, segId) {
      return state.regs.find(function (r) {
        return r.segmentId === segId && r.members.some(function (m) {
          return m.userId === userId && m.status === "accepted";
        });
      });
    }
    function regsOf(userId) {
      return state.regs.filter(function (r) {
        return r.members.some(function (m) { return m.userId === userId && m.status !== "declined"; });
      });
    }

    function createProfile(input) {
      var errors = {};
      var email = normEmail(input.email);
      var name = String(input.name || "").trim().replace(/\s+/g, " ");
      var phone = normPhone(input.phone);
      var university = String(input.university || "").trim().replace(/\s+/g, " ");
      var studentId = normStudentId(input.studentId);

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = "Enter a valid email address.";
      else if (findUserByEmail(email)) errors.email = "This email already has a profile.";
      if (name.length < 3) errors.name = "Enter your full name.";
      if (!phone) errors.phone = "Enter an 11 digit Bangladeshi mobile number.";
      else if (state.users.some(function (u) { return u.phone === phone; }))
        errors.phone = "This phone number is already used by another ID.";
      if (!university) errors.university = "Choose your university.";
      if (!studentId) errors.studentId = "Enter your student ID.";
      else if (university && state.users.some(function (u) {
        return normUni(u.university) === normUni(university) && u.studentId === studentId;
      })) errors.studentId = "This student ID from your university is already registered.";
      if (config.tshirtSizes.indexOf(input.tshirt) < 0) errors.tshirt = "Choose a T-shirt size.";
      if (Object.keys(errors).length) return fail(errors);

      var u = {
        id: config.idPrefix + String(state.nextUser++).padStart(4, "0"),
        email: email, name: name, phone: phone, university: university,
        studentId: studentId, tshirt: input.tshirt
      };
      state.users.push(u);
      changed();
      return { ok: true, user: u };
    }

    function checkPayment(p, ownRegId) {
      var errors = {};
      var method = p && p.method;
      var sender = normPhone(p && p.sender);
      var trxId = normTrx(p && p.trxId);
      if (method !== "bKash" && method !== "Nagad") errors.method = "Choose bKash or Nagad.";
      if (!sender) errors.sender = "Enter the 11 digit number you paid from.";
      if (!/^[A-Z0-9]{8,12}$/.test(trxId)) errors.trxId = "Transaction ID is 8 to 12 letters and digits.";
      else if (state.regs.some(function (r) {
        return r.id !== ownRegId && r.payment.trxId === trxId;
      })) errors.trxId = "This transaction ID has already been submitted.";
      return { errors: errors, value: { method: method, sender: sender, trxId: trxId, status: "pending" } };
    }

    function registerSolo(userId, segId, payment) {
      var seg = segment(segId);
      if (!user(userId) || !seg || seg.type !== "solo") return bad("Unknown participant or segment.");
      if (joined(userId, segId)) return bad("You are already registered for " + seg.name + ".");
      var pay = checkPayment(payment);
      if (Object.keys(pay.errors).length) return fail(pay.errors);
      pay.value.amount = seg.fee;
      var r = { id: state.nextReg++, segmentId: segId, leaderId: userId, teamName: null,
                members: [{ userId: userId, status: "accepted" }], payment: pay.value };
      state.regs.push(r);
      changed();
      return { ok: true, reg: r };
    }

    function inviteProblem(leaderId, memberId, segId) {
      if (memberId === leaderId) return "You are already in the team. Add only your teammates.";
      if (!user(memberId)) return memberId + " does not exist. Ask your teammate to sign up first.";
      if (joined(memberId, segId)) return memberId + " is already in a team.";
      return null;
    }

    function registerTeam(leaderId, segId, input) {
      var seg = segment(segId);
      if (!user(leaderId) || !seg || seg.type !== "team") return bad("Unknown participant or segment.");
      if (joined(leaderId, segId)) return bad("You are already in a team.");
      var errors = {};
      var teamName = String(input.teamName || "").trim().replace(/\s+/g, " ");
      if (teamName.length < 2) errors.teamName = "Enter a team name.";
      else if (state.regs.some(function (r) {
        return r.teamName && r.teamName.toLowerCase() === teamName.toLowerCase();
      })) errors.teamName = "Another team already has this name.";

      var ids = (input.memberIds || []).map(normId).filter(Boolean);
      var problem = null;
      if (new Set(ids).size !== ids.length) problem = "You entered the same ID twice.";
      else if (ids.length > seg.maxMembers - 1) problem = "A team can have at most " + seg.maxMembers + " people.";
      else ids.some(function (id) { problem = inviteProblem(leaderId, id, segId); return problem; });
      if (problem) errors.members = problem;

      var pay = checkPayment(input.payment);
      Object.assign(errors, pay.errors);
      if (Object.keys(errors).length) return fail(errors);

      pay.value.amount = seg.fee;
      var members = [{ userId: leaderId, status: "accepted" }].concat(
        ids.map(function (id) { return { userId: id, status: "invited" }; }));
      var r = { id: state.nextReg++, segmentId: segId, leaderId: leaderId, teamName: teamName,
                members: members, payment: pay.value };
      state.regs.push(r);
      changed();
      return { ok: true, reg: r };
    }

    function invite(leaderId, regId, rawId) {
      var r = reg(regId);
      if (!r || r.leaderId !== leaderId) return bad("Only the team leader can add members.");
      var id = normId(rawId);
      var problem = inviteProblem(leaderId, id, r.segmentId);
      var active = r.members.filter(function (m) { return m.status !== "declined"; });
      if (!problem && active.some(function (m) { return m.userId === id; })) problem = id + " is already invited.";
      if (!problem && active.length >= segment(r.segmentId).maxMembers) problem = "The team is full.";
      if (problem) return bad(problem);
      r.members = r.members.filter(function (m) { return m.userId !== id; });
      r.members.push({ userId: id, status: "invited" });
      changed();
      return { ok: true };
    }

    function respondInvite(userId, regId, accept) {
      var r = reg(regId);
      var m = r && r.members.find(function (x) { return x.userId === userId && x.status === "invited"; });
      if (!m) return bad("This invitation is no longer open.");
      if (accept && joined(userId, r.segmentId)) return bad("You are already in a team.");
      m.status = accept ? "accepted" : "declined";
      changed();
      return { ok: true };
    }

    function leaveTeam(userId, regId) {
      var r = reg(regId);
      if (!r || r.leaderId === userId) return bad("The leader cannot leave the team.");
      if (r.payment.status === "verified") return bad("The team is confirmed. Contact the organisers to change it.");
      r.members = r.members.filter(function (m) { return m.userId !== userId; });
      changed();
      return { ok: true };
    }

    function cancelRejected(leaderId, regId) {
      var r = reg(regId);
      if (!r || r.leaderId !== leaderId || r.payment.status !== "rejected")
        return bad("Only the leader can cancel, and only after a rejected payment.");
      state.regs.splice(state.regs.indexOf(r), 1);
      changed();
      return { ok: true };
    }

    function resubmitPayment(userId, regId, payment) {
      var r = reg(regId);
      if (!r || r.leaderId !== userId || r.payment.status !== "rejected")
        return bad("This payment cannot be changed.");
      var pay = checkPayment(payment, r.id);
      if (Object.keys(pay.errors).length) return fail(pay.errors);
      pay.value.amount = r.payment.amount;
      r.payment = pay.value;
      changed();
      return { ok: true };
    }

    function setPaymentStatus(regId, status) {
      var r = reg(regId);
      if (!r || ["pending", "verified", "rejected"].indexOf(status) < 0) return bad("Unknown payment.");
      r.payment.status = status;
      changed();
      return { ok: true };
    }

    // Unique people who joined at least one registration with one of these payment states.
    function peopleWith(statuses, segId) {
      var ids = new Set();
      state.regs.forEach(function (r) {
        if (statuses.indexOf(r.payment.status) < 0 || (segId && r.segmentId !== segId)) return;
        r.members.forEach(function (m) { if (m.status === "accepted") ids.add(m.userId); });
      });
      return Array.from(ids);
    }

    function stats() {
      var expected = peopleWith(["pending", "verified"]);
      var confirmed = peopleWith(["verified"]);
      var sizes = config.tshirtSizes.map(function (s) {
        var has = function (id) { return user(id).tshirt === s; };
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
    }

    function possibleDuplicates() {
      var groups = {};
      state.users.forEach(function (u) {
        var k = nameKey(u.name) + "|" + normUni(u.university);
        (groups[k] = groups[k] || []).push(u);
      });
      return Object.keys(groups).map(function (k) { return groups[k]; })
        .filter(function (g) { return g.length > 1; });
    }

    function csv() {
      var cell = function (v) {
        v = String(v);
        if (/^[=+\-@\t\r]/.test(v)) v = "'" + v;   // stop spreadsheet formula injection
        return '"' + v.replace(/"/g, '""') + '"';
      };
      var rows = [["ID", "Name", "Email", "Phone", "University", "Student ID", "T-shirt", "Segments"]];
      state.users.forEach(function (u) {
        var segs = state.regs.filter(function (r) {
          return r.members.some(function (m) { return m.userId === u.id && m.status === "accepted"; });
        }).map(function (r) {
          return segment(r.segmentId).name + (r.teamName ? " / " + r.teamName : "") + " (" + r.payment.status + ")";
        }).join("; ");
        rows.push([u.id, u.name, u.email, localPhone(u.phone), u.university, u.studentId, u.tshirt, segs]);
      });
      return rows.map(function (r) { return r.map(cell).join(","); }).join("\r\n");
    }

    return {
      state: state, user: user, reg: reg, segment: segment, findUserByEmail: findUserByEmail,
      joined: joined, regsOf: regsOf, createProfile: createProfile, registerSolo: registerSolo,
      registerTeam: registerTeam, invite: invite, respondInvite: respondInvite, leaveTeam: leaveTeam,
      cancelRejected: cancelRejected, resubmitPayment: resubmitPayment, setPaymentStatus: setPaymentStatus,
      stats: stats, possibleDuplicates: possibleDuplicates, csv: csv
    };
  }

  // Made-up people so the organiser view has something to show.
  function sampleState(config) {
    var s = createStore(config);
    var add = function (name, email, phone, uni, sid, size) {
      return s.createProfile({ name: name, email: email, phone: phone, university: uni, studentId: sid, tshirt: size }).user.id;
    };
    var a = add("Arif Hasan", "arif@example.com", "01700000001", "BUET", "2100001", "L");
    var b = add("Nadia Karim", "nadia@example.com", "01700000002", "University of Dhaka", "DU-5521", "M");
    var c = add("Sakib Rahman", "sakib@example.com", "01700000003", "RUET", "1903042", "XL");
    var d = add("Mitu Das", "mitu@example.com", "01700000004", "SUST", "2019331077", "S");
    var e = add("Fahim Chowdhury", "fahim@example.com", "01700000005", "CUET", "1804110", "M");
    add("Arif  HASAN", "arif.second@example.com", "01700000006", "BUET", "2100091", "L");

    var pay = function (trx, phone) { return { method: "bKash", sender: phone, trxId: trx }; };
    var r1 = s.registerSolo(a, "solo", pay("DEMO0000A1", "01700000001")).reg;
    var t1 = s.registerTeam(a, "team", { teamName: "Null Pointers", memberIds: [b, c], payment: pay("DEMO0000T1", "01700000001") }).reg;
    s.respondInvite(b, t1.id, true);
    s.respondInvite(c, t1.id, true);
    s.registerSolo(b, "solo", pay("DEMO0000B1", "01700000002"));
    s.registerTeam(d, "team", { teamName: "Heat Sink", memberIds: [e], payment: pay("DEMO0000T2", "01700000004") });
    s.setPaymentStatus(r1.id, "verified");
    s.setPaymentStatus(t1.id, "verified");
    return s.state;
  }

  var api = { createStore: createStore, sampleState: sampleState, emptyState: emptyState,
              normPhone: normPhone, localPhone: localPhone };
  if (typeof module !== "undefined") module.exports = api;
  else root.Store = api;
})(this);
