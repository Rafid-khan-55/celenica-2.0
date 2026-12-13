// The bKash/Nagad inputs, shared by every registration form.
(function (C) {
  "use strict";
  C.views = C.views || {};
  C.views.paymentFields = function (app, fee) {
    var h = C.ui.h, field = C.ui.field;
    return h("div", { class: "paybox" },
      h("h3", null, "Pay ৳" + fee),
      h("p", { class: "hint" }, "Send money to " + app.config.payTo +
        (/X/.test(app.config.payTo) ? " (placeholder, do not send money)" : "") + ", then fill in these three."),
      field("method", "Paid with", null, ["bKash", "Nagad"]),
      field("sender", "Number you paid from", { type: "tel", placeholder: "01712345678" }),
      field("trxId", "Transaction ID", { placeholder: "From the confirmation SMS", autocomplete: "off" }));
  };
})(globalThis.Celenica = globalThis.Celenica || {});
