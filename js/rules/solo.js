// Solo registration, plus cancelling a rejected registration (solo or team).
(function (C) {
  "use strict";
  C.rules.solo = function (ctx) {
    var state = ctx.state, api = ctx.api;

    api.registerSolo = function (userId, segId, payment) {
      var seg = api.segment(segId);
      if (!api.user(userId) || seg.type !== "solo") return C.result.message("Unknown participant or segment.");
      if (api.joined(userId, segId)) return C.result.message("You are already registered for " + seg.name + ".");
      var pay = api.checkPayment(payment);
      if (Object.keys(pay.errors).length) return C.result.fields(pay.errors);
      pay.value.amount = seg.fee;
      var r = { id: state.nextReg++, segmentId: segId, leaderId: userId, teamName: null,
                members: [{ userId: userId, status: "accepted" }], payment: pay.value };
      state.regs.push(r);
      ctx.changed();
      return C.result.ok({ reg: r });
    };

    api.cancelRejected = function (leaderId, regId) {
      var r = api.reg(regId);
      if (!r || r.leaderId !== leaderId || r.payment.status !== "rejected")
        return C.result.message("Only the leader can cancel, and only after a rejected payment.");
      state.regs.splice(state.regs.indexOf(r), 1);
      ctx.changed();
      return C.result.ok();
    };
  };
})(globalThis.Celenica = globalThis.Celenica || {});
