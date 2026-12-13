// Manual bKash/Nagad payments: submit, check, resubmit.
(function (C) {
  "use strict";
  C.rules.payments = function (ctx) {
    var state = ctx.state, api = ctx.api;

    // ownRegId: a registration may reuse its own transaction ID when resubmitting.
    api.checkPayment = function (input, ownRegId) {
      var errors = {};
      var method = input && input.method;
      var sender = C.text.phone(input && input.sender);
      var trxId = C.text.trxId(input && input.trxId);
      if (method !== "bKash" && method !== "Nagad") errors.method = "Choose bKash or Nagad.";
      if (!sender) errors.sender = "Enter the 11 digit number you paid from.";
      if (!/^[A-Z0-9]{8,12}$/.test(trxId)) errors.trxId = "Transaction ID is 8 to 12 letters and digits.";
      else if (state.regs.some(function (r) { return r.id !== ownRegId && r.payment.trxId === trxId; }))
        errors.trxId = "This transaction ID has already been submitted.";
      // Optional code for money back later. It belongs to the registration, not to one payment attempt.
      var refCode = C.text.refCode(input && input.refCode);
      if (!/^[A-Z0-9_-]{0,20}$/.test(refCode)) errors.refCode = "Use up to 20 letters and digits.";
      return { errors: errors, refCode: refCode, value: { method: method, sender: sender, trxId: trxId, status: "pending" } };
    };

    api.resubmitPayment = function (userId, regId, input) {
      var r = api.reg(regId);
      if (!r || r.leaderId !== userId || r.payment.status !== "rejected")
        return C.result.message("This payment cannot be changed.");
      var pay = api.checkPayment(input, r.id);
      if (Object.keys(pay.errors).length) return C.result.fields(pay.errors);
      pay.value.amount = r.payment.amount;
      r.payment = pay.value;
      ctx.changed();
      return C.result.ok();
    };

    // Organiser action.
    api.setPaymentStatus = function (regId, status) {
      var r = api.reg(regId);
      if (!r || ["pending", "verified", "rejected"].indexOf(status) < 0) return C.result.message("Unknown payment.");
      r.payment.status = status;
      ctx.changed();
      return C.result.ok();
    };
  };
})(globalThis.Celenica = globalThis.Celenica || {});
