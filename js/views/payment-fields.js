// The bKash/Nagad inputs, shared by every registration form.
(function (C) {
  "use strict";
  C.views = C.views || {};
  // askCode: the optional ambassador code is asked once, when registering.
  C.views.paymentFields = function (app, fee, askCode) {
    var h = C.ui.h, field = C.ui.field;
    return h("div", { class: "paybox" },
      h("h3", null, "Pay ৳" + fee),
      h("p", { class: "hint" }, "Send money to " + app.config.payTo +
        (/X/.test(app.config.payTo) ? " (placeholder, do not send money)" : "") + ", then fill in these three."),
      field("method", "Paid with", null, ["bKash", "Nagad"]),
      field("sender", "Number you paid from", { type: "tel", placeholder: "01712345678" }),
      field("trxId", "Transaction ID", { placeholder: "From the confirmation SMS", autocomplete: "off" }),
      askCode ? field("refCode", "Ambassador code (optional)", { value: C.views.savedCode(app),
        placeholder: "Only if you were given one", autocomplete: "off" }) : null,
      askCode ? h("p", { class: "hint" }, "A campus ambassador's code gets this fee paid back later, while it has places left.") : null);
  };
})(globalThis.Celenica = globalThis.Celenica || {});
