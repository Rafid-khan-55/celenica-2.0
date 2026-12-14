// Team registration, invites and leaving.
(function (C) {
  "use strict";
  C.rules.teams = function (ctx) {
    var state = ctx.state, api = ctx.api;

    function inviteProblem(leaderId, memberId, segId) {
      if (memberId === leaderId) return "You are already in the team. Add only your teammates.";
      if (!api.user(memberId)) return memberId + " does not exist. Ask your teammate to sign up first.";
      if (api.joined(memberId, segId)) return memberId + " is already in a team for this contest.";
      return null;
    }

    api.registerTeam = function (leaderId, segId, input) {
      var seg = api.segment(segId);
      if (!api.user(leaderId) || seg.type !== "team") return C.result.message("Unknown participant or segment.");
      if (!api.isOpen(segId)) return C.result.message("This contest is not open for registration.");
      if (api.joined(leaderId, segId)) return C.result.message("You are already in a team for this contest.");
      var errors = {};
      var teamName = C.text.collapse(input.teamName);
      if (teamName.length < 2) errors.teamName = "Enter a team name.";
      else if (state.regs.some(function (r) {
        return r.segmentId === segId && r.teamName && r.teamName.toLowerCase() === teamName.toLowerCase();
      })) errors.teamName = "Another team in this contest already has this name.";

      var ids = (input.memberIds || []).map(api.normId).filter(Boolean);
      var problem = null;
      if (new Set(ids).size !== ids.length) problem = "You entered the same ID twice.";
      else if (ids.length > seg.maxMembers - 1) problem = "A team can have at most " + seg.maxMembers + " people.";
      else ids.some(function (id) { problem = inviteProblem(leaderId, id, segId); return problem; });
      if (problem) errors.members = problem;

      var details = api.checkInfo(seg, input.info);
      var pay = api.checkPayment(input.payment, null, leaderId);
      Object.assign(errors, details.errors, pay.errors);
      if (Object.keys(errors).length) return C.result.fields(errors);

      pay.value.amount = seg.fee;
      var members = [{ userId: leaderId, status: "accepted" }].concat(
        ids.map(function (id) { return { userId: id, status: "invited" }; }));
      var r = { id: state.nextReg++, segmentId: segId, leaderId: leaderId, teamName: teamName,
                members: members, payment: pay.value, info: details.value, refCode: pay.refCode };
      api.holdToken(r);
      state.regs.push(r);
      ctx.changed();
      return C.result.ok({ reg: r });
    };

    api.invite = function (leaderId, regId, rawId) {
      var r = api.reg(regId);
      if (!r || r.leaderId !== leaderId) return C.result.message("Only the team leader can add members.");
      var id = api.normId(rawId);
      var problem = inviteProblem(leaderId, id, r.segmentId);
      var active = r.members.filter(function (m) { return m.status !== "declined"; });
      if (!problem && active.some(function (m) { return m.userId === id; })) problem = id + " is already invited.";
      if (!problem && active.length >= api.segment(r.segmentId).maxMembers) problem = "The team is full.";
      if (problem) return C.result.message(problem);
      r.members = r.members.filter(function (m) { return m.userId !== id; });
      r.members.push({ userId: id, status: "invited" });
      ctx.changed();
      return C.result.ok();
    };

    api.respondInvite = function (userId, regId, accept) {
      var r = api.reg(regId);
      var m = r && r.members.find(function (x) { return x.userId === userId && x.status === "invited"; });
      if (!m) return C.result.message("This invitation is no longer open.");
      if (accept && api.joined(userId, r.segmentId)) return C.result.message("You are already in a team for this contest.");
      m.status = accept ? "accepted" : "declined";
      ctx.changed();
      return C.result.ok();
    };

    api.leaveTeam = function (userId, regId) {
      var r = api.reg(regId);
      if (!r || r.leaderId === userId) return C.result.message("The leader cannot leave the team.");
      if (r.payment.status === "verified")
        return C.result.message("The team is confirmed. Contact the organisers to change it.");
      r.members = r.members.filter(function (m) { return m.userId !== userId; });
      ctx.changed();
      return C.result.ok();
    };
  };
})(globalThis.Celenica = globalThis.Celenica || {});
