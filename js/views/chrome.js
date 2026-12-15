// The parts around every page: the menu, the sign-in or pass button, the yellow notice banner and the footer.
(function (C) {
  "use strict";
  C.views = C.views || {};
  var ITEMS = [["home", "#/", "Home"], ["contests", "#/contests", "Contests"], ["schedule", "#/schedule", "Schedule"], ["notices", "#/notices", "Notices"]];

  function menu(app, el, here) {
    el.hidden = app.session.view === "organiser";
    el.replaceChildren.apply(el, ITEMS.map(function (x) {
      var b = C.ui.button(x[2], function () { app.go(x[1]); });
      if (x[0] === here) b.setAttribute("aria-current", "page");
      return b;
    }));
  }

  // Facebook is a link once its address is set in config.js, and a reminder until then.
  function footer(app) {
    var h = C.ui.h, site = app.config.site || {};
    var mail = site.contactEmail ? (C.text.isEmail(site.contactEmail)
      ? h("a", { href: "mailto:" + site.contactEmail }, site.contactEmail) : site.contactEmail) : null;
    var fb = site.facebookUrl && /^https:\/\//.test(site.facebookUrl)
      ? h("a", { href: site.facebookUrl, target: "_blank", rel: "noopener" }, "Facebook page") : "[Facebook page]";
    return h("div", { class: "in" },
      h("div", null, h("div", { class: "name" }, "CELENCIA 2.0"), (site.department ? site.department + ", " : "") + "BUET"),
      h("div", null, mail ? ["Questions: ", mail, h("br")] : null, fb),
      h("div", null, h("a", { href: "privacy.html", target: "_blank", rel: "noopener" }, "How we use your details")));
  }

  C.views.chrome = function (app) {
    var s = app.session, organising = s.view === "organiser";
    var here = organising ? null : s.page === "contest" ? "contests" : s.page;
    menu(app, document.getElementById("menu"), here);
    menu(app, document.getElementById("tabs"), here);

    var pass = document.getElementById("tab-participant");
    pass.textContent = organising ? "Participant" : s.me ? "My pass" : s.newEmail ? "Make my ID" : "Sign in";
    if (!organising && (s.page === "pass" || s.page === "signin")) pass.setAttribute("aria-current", "page"); else pass.removeAttribute("aria-current");

    var urgent = organising ? null : app.store.notices().filter(function (n) { return n.important; })[0];
    var banner = document.getElementById("banner");
    banner.replaceChildren.apply(banner, urgent ? [C.ui.h("button", { type: "button", onclick: function () { app.go("#/notices"); } },
      C.ui.h("span", { class: "tag" }, "Important"), urgent.text)] : []);

    var foot = document.getElementById("site-foot");
    foot.replaceChildren(footer(app));
  };
})(globalThis.Celenica = globalThis.Celenica || {});
