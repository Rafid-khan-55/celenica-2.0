// Starts the app, keeps track of who is signed in, and decides which screen to show.
(function (C) {
  "use strict";
  var session = {
    view: "participant",
    me: null,        // signed-in participant ID
    newEmail: null   // signed in, but no profile yet
  };
  var app = { config: CONFIG, session: session, store: null };

  app.render = function () {
    ["participant", "organiser"].forEach(function (v) {
      var tab = document.getElementById("tab-" + v);
      if (v === session.view) tab.setAttribute("aria-current", "page"); else tab.removeAttribute("aria-current");
    });
    var name = session.view === "organiser" ? "organiser" : session.me ? "dashboard" : session.newEmail ? "profile" : "signIn";
    document.getElementById("app").replaceChildren(
      C.ui.safe(name, function () { return C.views[name](app); }));
  };

  // For buttons: show the outcome, then redraw.
  app.run = function (result, successMessage) {
    C.ui.toast(result.ok ? successMessage : result.errors.form);
    app.render();
  };
  // For forms: errors stay next to the fields; success shows a message and redraws.
  app.form = function (children, submitLabel, action, successMessage) {
    return C.ui.form(children, submitLabel, action, function () { C.ui.toast(successMessage); app.render(); });
  };
  app.signIn = function (email) {
    var user = app.store.findUserByEmail(email);
    session.me = user ? user.id : null;
    session.newEmail = user ? null : C.text.email(email);
    app.render();
  };
  app.signOut = function () { session.me = session.newEmail = null; app.render(); };
  app.resetData = function (state, message) {
    app.store = C.createStore(CONFIG, state, C.storage.save);
    C.storage.save(state);
    session.me = session.newEmail = null;
    C.ui.toast(message);
    app.render();
  };

  try {
    app.store = C.createStore(CONFIG, C.storage.load(CONFIG), C.storage.save);
    document.getElementById("dates").textContent =
      "Registration " + CONFIG.registrationWindow + ". Event day " + CONFIG.eventDay + ".";
    ["participant", "organiser"].forEach(function (v) {
      document.getElementById("tab-" + v).addEventListener("click", function () { session.view = v; app.render(); });
    });
    app.render();
  } catch (e) {
    console.error(e);
    document.getElementById("app").textContent = "The site could not start. Please tell the organisers.";
  }
})(globalThis.Celenica = globalThis.Celenica || {});
