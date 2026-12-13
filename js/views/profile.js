// Screen: create a profile (first visit only).
(function (C) {
  "use strict";
  C.views = C.views || {};
  C.views.profile = function (app) {
    var h = C.ui.h, field = C.ui.field;
    var other = field("otherUni", "Full name of your university", { placeholder: "No short forms" });
    other.hidden = true;
    var uni = field("university", "University", {
      onchange: function (e) { other.hidden = e.target.value !== "Other"; }
    }, app.live ? app.config.universities : app.config.universities.concat("Other"));

    return h("div", { class: "sheet narrow" },
      h("h2", null, "Create your profile"),
      h("p", { class: "hint" }, "Signed in as " + app.session.newEmail + ". You do this once and get one ID for every segment."),
      app.form([
        field("name", "Full name"),
        field("phone", "Mobile number", { type: "tel", placeholder: "01712345678" }),
        uni, other,
        field("studentId", "Student ID", { placeholder: "As printed on your ID card" }),
        field("tshirt", "T-shirt size", null, app.config.tshirtSizes)
      ], "Get my Celenica ID", function (d) {
        d.email = app.session.newEmail;
        if (d.university === "Other") d.university = d.otherUni;
        return C.then(app.store.createProfile(d), function (res) {
          if (res.ok) { app.session.me = res.user.id; app.session.newEmail = null; }
          else if (res.errors.email) res.errors.form = res.errors.email;
          return res;
        });
      }, "Profile created"),
      C.ui.button("Use a different email", app.signOut, "quiet small"));
  };
})(globalThis.Celenica = globalThis.Celenica || {});
