// Starts the app, keeps track of who is signed in, and decides which screen to show.
(function (C) {
  "use strict";
  var session = {
    view: "participant",
    me: null,        // signed-in participant ID
    newEmail: null,  // signed in, but no profile yet
    contest: null,   // contest page being viewed, taken from the address (#/contest/id)
    editing: false,  // profile edit form open
    editingAnswers: false,
    manage: null,    // organiser fixing something: { type: "entry" | "person", id }
    search: ""       // organiser's participant search
  };
  // Every screen has an address, so the phone's back button works:
  // #/  #/contest/<id>  #/organiser  #/manage/entry/<n>  #/manage/person/<id>
  function readAddress() {
    var hash = location.hash;
    var contest = hash.match(/^#\/contest\/(.+)$/);
    var manage = hash.match(/^#\/manage\/(entry|person)\/(.+)$/);
    session.view = /^#\/(organiser|manage)/.test(hash) ? "organiser" : "participant";
    session.contest = contest ? decodeURIComponent(contest[1]) : null;
    session.manage = manage ? { type: manage[1], id: decodeURIComponent(manage[2]) } : null;
    session.editing = session.editingAnswers = false;
  }
  var app = { config: CONFIG, session: session, store: null };

  app.render = function () {
    if (session.me && !app.store.user(session.me)) session.me = null;   // profile deleted by an organiser
    ["participant", "organiser"].forEach(function (v) {
      var tab = document.getElementById("tab-" + v);
      if (v === session.view) tab.setAttribute("aria-current", "page"); else tab.removeAttribute("aria-current");
    });
    var name = session.view === "organiser"
        ? (session.manage ? (session.manage.type === "entry" ? "manageEntry" : "managePerson") : "organiser")
      : session.me ? (session.contest ? "contest" : "dashboard")
      : session.newEmail ? "profile" : "signIn";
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
  // The only way to change screen. `replace` swaps the current history entry instead of adding one.
  app.go = function (hash, replace) {
    try { history[replace ? "replaceState" : "pushState"]({ inApp: !replace }, "", hash); }
    catch (e) { console.warn("Address not updated", e); }
    readAddress();
    app.render();
    window.scrollTo(0, 0);
  };
  // Back to the previous screen, or to `fallback` if this screen was opened directly.
  app.back = function (fallback) {
    if (history.state && history.state.inApp) history.back(); else app.go(fallback, true);
  };
  app.openContest = function (id) { app.go("#/contest/" + encodeURIComponent(id)); };
  app.goHome = function () { app.back("#/"); };
  function leave() {
    session.me = session.newEmail = null;
    app.go(session.view === "organiser" ? "#/organiser" : "#/", true);
  }
  app.signOut = leave;
  app.resetData = function (state, message) {
    app.store = C.createStore(CONFIG, state, C.storage.save);
    C.storage.save(state);
    session.search = "";
    leave();
    C.ui.toast(message);
  };

  try {
    app.store = C.createStore(CONFIG, C.storage.load(CONFIG), C.storage.save);
    document.getElementById("dates").textContent =
      "Registration " + CONFIG.registrationWindow + ". Event day " + CONFIG.eventDay + ".";
    ["participant", "organiser"].forEach(function (v) {
      document.getElementById("tab-" + v).addEventListener("click", function () { app.go(v === "organiser" ? "#/organiser" : "#/"); });
    });
    window.addEventListener("popstate", function () {
      readAddress();
      app.render();
      window.scrollTo(0, 0);
    });
    readAddress();
    app.render();
  } catch (e) {
    console.error(e);
    document.getElementById("app").textContent = "The site could not start. Please tell the organisers.";
  }
})(globalThis.Celenica = globalThis.Celenica || {});
