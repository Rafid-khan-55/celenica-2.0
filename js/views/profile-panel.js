// The participant's own details under the pass, with limited editing.
(function (C) {
  "use strict";
  C.views = C.views || {};

  function editForm(app, u) {
    var h = C.ui.h, field = C.ui.field;
    var size = app.store.sizesLocked()
      ? h("div", null, h("input", { type: "hidden", name: "tshirt", value: u.tshirt }),
          h("p", { class: "hint" }, "T-shirt size " + u.tshirt + ". Sizes are locked because the shirts are being ordered."))
      : field("tshirt", "T-shirt size", { value: u.tshirt }, app.config.tshirtSizes);
    var done = function () { app.session.editing = false; };
    return h("section", { class: "sheet editprofile" },
      h("h3", null, "Edit profile"),
      app.form([
        field("name", "Full name", { value: u.name }),
        field("phone", "Mobile number", { type: "tel", value: C.text.localPhone(u.phone) }),
        size
      ], "Save changes", function (d) {
        var res = app.store.updateProfile(u.id, d);
        if (res.ok) done();
        return res;
      }, "Profile saved"),
      h("p", { class: "hint" }, "To change your email, university or student ID, contact the organisers."),
      C.ui.button("Cancel", function () { done(); app.render(); }, "quiet small"));
  }

  C.views.profilePanel = function (app, u) {
    var h = C.ui.h;
    if (app.session.editing) return editForm(app, u);
    return h("section", { class: "sheet details" },
      h("h2", null, "Your details"),
      h("dl", { class: "facts" },
        h("dt", null, "Email"), h("dd", null, u.email),
        h("dt", null, "Mobile"), h("dd", null, C.text.localPhone(u.phone))),
      h("div", { class: "row" },
        C.ui.button("Edit profile", function () { app.session.editing = true; app.render(); }, "quiet small"),
        C.ui.button("Sign out", app.signOut, "quiet small")));
  };
})(globalThis.Celenica = globalThis.Celenica || {});
