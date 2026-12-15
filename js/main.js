// Starts the app, keeps track of who is signed in, and decides which screen to show.
// Live mode (served over http, with CONFIG.server set) uses the database. Opening index.html as a file,
// or adding ?demo to the address, runs the offline demo.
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
    tab: "home",     // organiser section
    sub: ""          // part of "Lists and settings" that is open: lists, universities or access
  };
  // Every screen has an address, so the phone's back button works:
  // #/  #/contest/<id>  #/organiser  #/organiser/<section>  #/organiser/more/<part>  #/manage/entry/<n>  #/manage/person/<id>
  function readAddress() {
    var hash = location.hash;
    var contest = hash.match(/^#\/contest\/(.+)$/);
    var manage = hash.match(/^#\/manage\/(entry|person)\/(.+)$/);
    var tab = hash.match(/^#\/organiser\/(pay|people|contests|codes|more)$/);
    var part = hash.match(/^#\/organiser\/more\/(lists|universities|access)$/);
    session.tab = part ? "more" : tab ? tab[1] : "home";
    session.sub = part ? part[1] : "";
    session.view = /^#\/(organiser|manage)/.test(hash) ? "organiser" : "participant";
    session.contest = contest ? decodeURIComponent(contest[1]) : null;
    session.manage = manage ? { type: manage[1], id: decodeURIComponent(manage[2]) } : null;
    session.editing = session.editingAnswers = false;
  }
  var live = !!(CONFIG.server && CONFIG.server.url) && /^https?:$/.test(location.protocol) &&
    !/[?&]demo\b/.test(location.search);
  var app = { config: CONFIG, session: session, store: null, live: live };
  // An ambassador's link is ...?ref=CODE. Keep the code: Google sign-in drops it from the address.
  var shared = location.search.match(/[?&]ref=([A-Za-z0-9_-]{3,20})(&|$)/);
  if (shared) try { localStorage.setItem("celenica2-ref", shared[1].toUpperCase()); } catch (e) { /* storage blocked */ }
  var loading = live, problem = null, loads = 0;

  function notice(text, button) {
    return C.ui.h("div", { class: "sheet narrow" }, C.ui.h("p", null, text), button);
  }
  app.render = function () {
    if (!live && session.me && !app.store.user(session.me)) session.me = null;   // profile deleted by an organiser
    var role = live && app.store.role;
    if (live) document.getElementById("tab-organiser").hidden = !role;
    ["participant", "organiser"].forEach(function (v) {
      var tab = document.getElementById("tab-" + v);
      if (v === session.view) tab.setAttribute("aria-current", "page"); else tab.removeAttribute("aria-current");
    });
    var name = session.view === "organiser"
        ? (session.manage ? (session.manage.type === "entry" ? "manageEntry" : "managePerson") : "organiser")
      : session.me ? (session.contest ? "contest" : "dashboard")
      : session.newEmail ? "profile" : "home";
    if (live && session.view === "organiser") {
      if (!app.store.email) name = "signIn";
      else if (!role) name = "noAccess";
      else if (role === "payments") name = "checker";
    }
    var screen = problem ? notice(problem, C.ui.button("Try again", function () { location.reload(); }))
      : loading ? notice("Loading...")
      : name === "noAccess" ? notice("This account has no organiser access.")
      : C.ui.safe(name, function () { return C.views[name](app); });
    // The organiser page has a low header, to leave room for the work.
    document.body.classList.toggle("organising", session.view === "organiser");
    document.body.classList.toggle("home", name === "home" && !problem && !loading);
    document.getElementById("app").replaceChildren(screen);
  };

  // For buttons: show the outcome, then redraw.
  app.run = function (result, successMessage) {
    C.then(result, function (res) {
      C.ui.toast(res.ok ? successMessage : Object.values(res.errors)[0]);
      app.render();
    });
  };
  // Live site: fetch this screen's data again, then draw it. (The demo only needs to draw.)
  app.refresh = function () {
    if (!live) return app.render();
    var mine = ++loads;
    loading = true; problem = null;
    app.render();
    app.store.load(session.view).then(function (me) {
      if (mine !== loads) return;   // the person has already moved on
      if (session.view === "participant") {
        session.me = me ? me.id : null;
        session.newEmail = me ? null : app.store.email;
      }
      loading = false;
      app.render();
    }).catch(function (e) {
      if (mine !== loads) return;
      console.error(e);
      loading = false;
      problem = "Could not load. " + (e && e.code ? e.message : "Check your internet and try again.");
      app.render();
    });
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
    app.refresh();
    window.scrollTo(0, 0);
  };
  // Another section of the organiser page. The data is already loaded, so only redraw.
  app.tab = function (name, part) {
    var hash = name === "home" ? "#/organiser" : "#/organiser/" + name + (part ? "/" + part : "");
    try { history.pushState({ inApp: true }, "", hash); }
    catch (e) { console.warn("Address not updated", e); }
    readAddress();
    session.tab = name;
    session.sub = part || "";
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
  app.signOut = function () {
    if (!live) return leave();
    var reload = function () { location.replace(location.pathname); };
    app.store.signOut().then(reload, reload);
  };
  app.resetData = function (state, message) {
    app.store = C.createStore(CONFIG, state, C.storage.save);
    C.storage.save(state);
    session.org = null;
    leave();
    C.ui.toast(message);
  };

  function listen() {
    ["participant", "organiser"].forEach(function (v) {
      document.getElementById("tab-" + v).addEventListener("click", function () {
        if (session.org) session.org.q = "";   // a fresh visit starts without the last search
        app.go(v === "organiser" ? "#/organiser" : "#/");
      });
    });
    window.addEventListener("popstate", function () {
      readAddress();
      app.refresh();
      window.scrollTo(0, 0);
    });
  }
  function dates(text) {
    document.getElementById("dates").textContent = text + " Event day " + CONFIG.eventDay + ".";
  }
  function broken(e) {
    console.error(e);
    document.getElementById("app").textContent = "The site could not start. Please tell the organisers.";
  }

  function startDemo() {
    app.store = C.createStore(CONFIG, C.storage.load(CONFIG), C.storage.save);
    dates("Registration " + CONFIG.registrationWindow + ".");
    listen();
    readAddress();
    app.render();
  }

  function startLive() {
    var strip = document.querySelector(".demo-strip");
    strip.hidden = true;
    var client = supabase.createClient(CONFIG.server.url, CONFIG.server.key, { auth: { flowType: "pkce" } });
    app.store = C.createRemoteStore(CONFIG, client);
    // Google sends people back with an error in the address if sign-in was cancelled or refused.
    var failed = (location.search + location.hash).match(/error_description=([^&]+)/);
    readAddress();
    app.render();
    app.store.start().then(function () {
      dates(CONFIG.closesOn ? "Registration closes " + C.text.date(CONFIG.closesOn) + "." : "");
      if (/X/.test(CONFIG.payTo)) {
        strip.hidden = false;
        strip.textContent = "Test version. Do not send money.";
      }
      if (failed) C.ui.toast("Sign-in failed: " + decodeURIComponent(failed[1].replace(/\+/g, " ")));
      listen();
      app.refresh();
    }).catch(function (e) {
      console.error(e);
      loading = false;
      problem = "Could not reach the server. Check your internet and try again.";
      app.render();
    });
  }

  try {
    if (live) startLive(); else startDemo();
  } catch (e) { broken(e); }
})(globalThis.Celenica = globalThis.Celenica || {});
