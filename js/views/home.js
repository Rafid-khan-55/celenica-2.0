// Screen: the home page, shown before sign-in. What the event is, the contests, how to register, and the sign-in box.
(function (C) {
  "use strict";
  C.views = C.views || {};

  function scrollTo(id) {
    var el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function contestCard(app, seg) {
    var h = C.ui.h;
    var meta = [C.views.contestMeta(seg), seg.date].filter(Boolean).join(". ");
    return h("li", { class: "card" },
      h("span", null, h("strong", null, seg.name), h("small", null, meta)),
      seg.open === false ? h("span", { class: "status rejected" }, "Closed") : null);
  }

  C.views.home = function (app) {
    var h = C.ui.h, safe = C.ui.safe;
    var segs = app.config.segments;
    var hero = h("section", { class: "hero" },
      h("p", { class: "eyebrow" }, "Hosted by BUET"),
      h("h2", null, "Register for the contests"),
      h("p", null, "Open to university students from across the country. Sign in once, get one ID, and use it for every contest."),
      h("div", { class: "row" },
        C.ui.button("Sign in to register", function () { scrollTo("sign-in-box"); }, "light"),
        C.ui.button("See the contests", function () { scrollTo("contests-box"); }, "ghost")));

    var signIn = h("div", { id: "sign-in-box" }, safe("sign in", function () { return C.views.signIn(app); }));

    function contests() {
      return h("section", { id: "contests-box" }, h("h2", null, "Contests"),
        segs.length ? h("ul", { class: "contests" }, segs.map(function (s) { return contestCard(app, s); }))
          : h("p", { class: "hint" }, "The contests will be listed here soon."));
    }

    var steps = h("section", null, h("h2", null, "How it works"),
      h("ol", { class: "steps" },
        h("li", null, h("b", null, "1"), h("h3", null, "Sign in with Google"), h("p", null, "You get one Celencia ID that works for every contest.")),
        h("li", null, h("b", null, "2"), h("h3", null, "Fill in your profile"), h("p", null, "Your name, university, student ID, phone number and T-shirt size.")),
        h("li", null, h("b", null, "3"), h("h3", null, "Pick contests and pay"), h("p", null, "Send the fee by bKash or Nagad and enter the transaction ID. The organisers check it and confirm your place."))));

    return h("div", { class: "stack" }, hero, signIn, safe("contest list", contests), steps);
  };
})(globalThis.Celenica = globalThis.Celenica || {});
