// The cards on the participant dashboard: invite, sign-up and existing registration.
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
    var card = h("section", { class: "sheet" },
      h("div", { class: "row" }, h("h2", null, seg.name), C.ui.badge(p.status)),
      r.teamName ? h("h3", null, "Team " + r.teamName) : null,
      r.teamName ? memberList(app, r) : null,
      isLeader ? h("p", { class: "hint" }, p.method + " " + C.text.localPhone(p.sender) + ", transaction " + p.trxId + ", ৳" + p.amount) : null);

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

  C.views.signupCard = function (app, seg) {
    var h = C.ui.h, me = app.session.me, fields = [];
    if (seg.type === "team") {
      fields.push(C.ui.field("teamName", "Team name"));
      for (var i = 1; i < seg.maxMembers; i++)
        fields.push(C.ui.field("member" + i, "Teammate " + i + " ID (optional)", { placeholder: "CEL-0004" }));
      fields.push(h("p", { class: "error", "data-for": "members" }));
    }
    fields.push(C.views.paymentFields(app, seg.fee));

    var body = app.form(fields, "Register", function (d) {
      if (seg.type === "solo") return app.store.registerSolo(me, seg.id, d);
      var ids = [];
      for (var i = 1; i < seg.maxMembers; i++) ids.push(d["member" + i]);
      return app.store.registerTeam(me, seg.id, { teamName: d.teamName, memberIds: ids, payment: d });
    }, "Registered. The organisers will check your payment.");

    return h("section", { class: "sheet" },
      h("h2", null, seg.name),
      h("p", { class: "hint" }, seg.type === "team"
        ? "Up to " + seg.maxMembers + " people, ৳" + seg.fee + " per team. The leader registers and pays."
        : "Individual entry, ৳" + seg.fee + "."),
      body);
  };
})(globalThis.Celenica = globalThis.Celenica || {});
