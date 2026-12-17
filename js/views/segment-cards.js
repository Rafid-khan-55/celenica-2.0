// The cards on a contest page: invite, sign-up and existing registration.
(function (C) {
  "use strict";
  C.views = C.views || {};

  function memberList(app, r) {
    var h = C.ui.h;
    return h("ul", { class: "plain" }, r.members.map(function (m) {
      var u = app.store.user(m.userId);
      return h("li", null, h("span", null, u.name + " (" + u.id + ")" + (u.id === r.leaderId ? ", leader" : "")),
        u.id === r.leaderId ? null : C.ui.badge(m.status));
    }));
  }

  function moneyBack(r) {
    if (r.payment.status === "rejected") return "Money back is not held while the payment is rejected.";
    if (!r.hasToken) return "No money back: this code has no place for this registration.";
    return r.payment.status === "verified" ? "Money back: yes. Part of this fee comes back through your ambassador or club after the contest."
      : "Part of this fee can come back to you. It counts once the payment is confirmed.";
  }

  // Button to the contest's Google Form, for files.
  function submission(app, r) {
    var h = C.ui.h, s = app.store.submissionFor(app.session.me, r);
    if (!s) return null;
    var until = s.closes && new Date(s.closes).toLocaleString("en-GB",
      { timeZone: "Asia/Dhaka", day: "numeric", month: "long", hour: "numeric", minute: "2-digit", hour12: true });
    return h("div", { class: "submit-file" },
      h("a", { class: "button", href: s.url, target: "_blank", rel: "noopener" }, "Submit your file"),
      h("p", { class: "hint" }, "Opens a Google Form. Use the same Google account you signed in with here, and do not change the ID." +
        (until ? " Closes " + until + "." : "")));
  }

  // The leader (or solo participant) can change contest answers until the cutoff date.
  function answerEditor(app, seg, r) {
    var h = C.ui.h;
    if (!(seg.fields || []).length) return null;
    if (!app.store.canEditAnswers()) return h("p", { class: "hint" }, "To change your answers, contact the organisers.");
    var close = function () { app.session.editingAnswers = false; };
    if (!app.session.editingAnswers) {
      return h("div", null,
        C.ui.button("Edit answers", function () { app.session.editingAnswers = true; app.render(); }, "quiet small"),
        h("p", { class: "hint" }, "You can change these until " + C.text.date(app.config.editAnswersUntil) + "."));
    }
    return h("div", null,
      app.form(C.views.infoFields(seg, r.info), "Save answers", function (d) {
        return C.then(app.store.updateAnswers(app.session.me, r.id, C.views.infoValues(seg, d)), function (res) {
          if (res.ok) close();
          return res;
        });
      }, "Answers saved"),
      C.ui.button("Cancel", function () { close(); app.render(); }, "quiet small"));
  }

  C.views.inviteCard = function (app, r) {
    var h = C.ui.h, me = app.session.me;
    return h("section", { class: "sheet" },
      h("h2", null, app.store.user(r.leaderId).name + " invited you to team " + r.teamName),
      memberList(app, r),
      h("div", { class: "row" },
        C.ui.button("Join team", function () { app.run(app.store.respondInvite(me, r.id, true), "You joined " + r.teamName); }),
        C.ui.button("Decline", function () { app.run(app.store.respondInvite(me, r.id, false), "Invite declined"); }, "quiet")));
  };

  C.views.registrationCard = function (app, seg, r) {
    var h = C.ui.h, me = app.session.me, p = r.payment;
    var isLeader = r.leaderId === me;
    var card = h("section", { class: "sheet registered" },
      h("h2", null, "Your registration"),
      r.teamName ? h("h3", null, "Team " + r.teamName) : null,
      r.teamName ? memberList(app, r) : null,
      app.store.infoText(r) ? h("p", null, app.store.infoText(r)) : null,
      isLeader ? answerEditor(app, seg, r) : null,
      p.status === "pending" ? h("p", { class: "hint" }, "The organisers are checking the payment.") : null,
      p.status === "verified" ? h("p", null, "You are confirmed for this contest.") : null,
      submission(app, r),
      isLeader ? h("p", { class: "hint" }, p.method + " " + C.text.localPhone(p.sender) + ", transaction " + p.trxId + ", ৳" + p.amount) : null,
      isLeader && r.refCode ? h("p", { class: "hint" }, "Code " + r.refCode + ". " + moneyBack(r)) : null);

    var openSlot = r.members.filter(function (m) { return m.status !== "declined"; }).length < seg.maxMembers;
    if (isLeader && seg.type === "team" && openSlot) {
      card.append(app.form(C.ui.field("memberId", "Add a teammate by ID", { placeholder: "CEL-0004" }), "Send invite",
        function (d) { return app.store.invite(me, r.id, d.memberId); }, "Invite sent"));
    }
    if (p.status === "rejected" && isLeader) {
      card.append(
        h("p", { class: "error" }, "The organisers could not match this payment. Check the details and send them again."),
        app.form(C.views.paymentFields(app, p.amount), "Send payment details again",
          function (d) { return app.store.resubmitPayment(me, r.id, d); }, "Payment details sent"),
        C.ui.button("Cancel this registration", function () { app.run(app.store.cancelRejected(me, r.id), "Registration cancelled"); }, "quiet small"));
    }
    if (!isLeader && p.status !== "verified")
      card.append(C.ui.button("Leave team", function () { app.run(app.store.leaveTeam(me, r.id), "You left the team"); }, "quiet small"));
    return card;
  };

  // The database (or the demo rules) refuses too. This just says so before someone pays.
  function closedReason(app, seg) {
    var now = new Date(), c = app.config;
    if (!app.store.isOpen(seg.id)) return "This contest is not open for registration.";
    if (c.opens && now < c.opens) return "Registration has not opened yet.";
    if (c.closes && now > c.closes) return "Registration is closed.";
    return null;
  }

  C.views.signupCard = function (app, seg) {
    var h = C.ui.h, me = app.session.me, fields = [];
    var closed = closedReason(app, seg);
    if (closed) return h("section", { class: "sheet" }, h("h2", null, "Register"), h("p", null, closed));
    fields.push(C.views.infoFields(seg));
    if (seg.type === "team") {
      fields.unshift(C.ui.field("teamName", "Team name"));
      for (var i = 1; i < seg.maxMembers; i++)
        fields.push(C.ui.field("member" + i, "Teammate " + i + " ID (optional)", { placeholder: "CEL-0004" }));
      fields.push(h("p", { class: "error", "data-for": "members" }));
    }
    fields.push(C.views.paymentFields(app, seg.fee, true));

    var body = app.form(fields, "Register", function (d) {
      if (seg.type === "solo") return app.store.registerSolo(me, seg.id, d, C.views.infoValues(seg, d));
      var ids = [];
      for (var i = 1; i < seg.maxMembers; i++) ids.push(d["member" + i]);
      return app.store.registerTeam(me, seg.id, { teamName: d.teamName, memberIds: ids, payment: d, info: C.views.infoValues(seg, d) });
    }, "Registered. The organisers will check your payment.");

    return h("section", { class: "sheet signup" },
      h("h2", null, "Register"),
      seg.type === "team" ? h("p", { class: "hint" }, "The team leader registers and pays once for the team.") : null,
      body);
  };
})(globalThis.Celenica = globalThis.Celenica || {});
