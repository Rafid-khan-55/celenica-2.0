// Screen: the home page, shown before sign-in. Banner, contests, key dates, how to register, and the sign-in box.
(function (C) {
  "use strict";
  C.views = C.views || {};
  var h = C.ui.h;
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  // Dates come as a database time, "2027-02-05" or "19 February 2027". All become { y, m, d } (month from 0).
  // Real times are read in Dhaka, so the day shown does not depend on where the visitor is.
  function parts(v, year) {
    if (!v) return null;
    if (v instanceof Date) {
      if (isNaN(v)) return null;
      var p = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(v).split("-");
      return { y: +p[0], m: p[1] - 1, d: +p[2] };
    }
    var iso = /^(\d{4})-(\d\d)-(\d\d)/.exec(v);
    if (iso) return { y: +iso[1], m: iso[2] - 1, d: +iso[3] };
    var t = /^(\d{1,2}) ([A-Za-z]+)(?: (\d{4}))?$/.exec(String(v).trim());
    if (!t) return null;
    var m = MONTHS.findIndex(function (x) { return x.toLowerCase() === t[2].slice(0, 3).toLowerCase(); });
    return m < 0 ? null : { y: +(t[3] || year), m: m, d: +t[1] };
  }
  var utc = function (p) { return Date.UTC(p.y, p.m, p.d); };

  function daysToEvent(config) {
    var event = parts(config.eventDay);
    var today = parts(new Date());
    return event ? Math.max(0, Math.round((utc(event) - utc(today)) / 86400000)) : null;
  }

  // The dates people plan around, oldest first. A date that is not set is left out.
  function keyDates(config) {
    var event = parts(config.eventDay);
    var year = event ? event.y : new Date().getFullYear();
    var window = /^(\d{1,2} [A-Za-z]+) to (\d{1,2} [A-Za-z]+ \d{4})$/.exec(config.registrationWindow || "");   // the offline demo
    var list = [
      [config.opens ? parts(config.opens) : window && parts(window[1], year), "Registration opens"],
      [config.closes ? parts(config.closes) : window && parts(window[2], year), "Registration closes"],
      [parts(config.editAnswersUntil), "Last day to edit your answers"],
      [event, "Event day"]
    ].filter(function (x) { return x[0]; });
    return list.sort(function (a, b) { return utc(a[0]) - utc(b[0]); }).map(function (x) {
      return { date: x[0].d + " " + MONTHS[x[0].m], what: x[1], event: x[1] === "Event day" };
    });
  }

  function scrollTo(id) {
    var el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function hero(app) {
    var cfg = app.config, days = daysToEvent(cfg);
    var closes = cfg.closesOn ? "Registration closes " + C.text.date(cfg.closesOn) : cfg.registrationWindow ? "Registration " + cfg.registrationWindow : "";
    var n = cfg.segments.length;
    return h("section", { class: "hero" },
      h("div", { class: "hero-text" },
        h("p", { class: "eyebrow" }, "National inter-university competition, hosted by BUET"),
        h("h2", { class: "big" }, "CELENCIA", h("br"), "2.0"),
        h("p", { class: "lead" }, (n ? n + (n === 1 ? " contest" : " contests") + ", one ID. " : "") + cfg.eventDay + " at BUET."),
        h("div", { class: "row" },
          C.ui.button("Get your Celencia ID", function () { scrollTo("sign-in-box"); }, "light"),
          C.ui.button("See the contests", function () { scrollTo("contests-box"); }, "ghost"))),
      h("div", { class: "idcard-wrap" }, h("div", { class: "idcard" },
        h("div", { class: "slot" }),
        days === null ? null : [h("div", { class: "days" }, String(days)), h("div", { class: "days-text" }, days === 1 ? "day to the event" : "days to the event")],
        h("div", { class: "code" }, cfg.idPrefix + "?????"),
        closes ? h("div", { class: "foot" }, closes) : null)));
  }

  function contestCard(seg) {
    var kind = seg.type === "team" ? "Team of up to " + seg.maxMembers : "Individual";
    var time = seg.date ? seg.date.split(",").pop().trim() : "";
    var where = [time, seg.venue].filter(Boolean).join(", ");
    return h("li", { class: "ccard" },
      h("div", { class: "ctop" }, h("span", null, kind),
        h("strong", null, "৳" + seg.fee, seg.type === "team" ? h("small", null, " per team") : null)),
      h("h3", null, seg.name),
      seg.about ? h("p", null, seg.about) : null,
      h("div", { class: "cfoot" }, h("span", null, where),
        seg.open === false ? h("span", { class: "status rejected" }, "Closed") : null));
  }

  function contests(app) {
    var segs = app.config.segments, filter = "all";
    var list = h("ul", { class: "cgrid" });
    var chips = h("div", { class: "row" });
    function draw() {
      list.replaceChildren.apply(list, segs.filter(function (s) { return filter === "all" || s.type === (filter === "team" ? "team" : "solo"); }).map(contestCard));
      chips.replaceChildren.apply(chips, [["all", "All"], ["solo", "Individual"], ["team", "Team"]].map(function (f) {
        return h("button", { type: "button", class: "chip", "aria-pressed": String(filter === f[0]),
          onclick: function () { filter = f[0]; draw(); } }, f[1]);
      }));
    }
    draw();
    if (!segs.length) return h("section", { id: "contests-box" }, h("h2", null, "Contests"),
      h("p", { class: "hint" }, "The contests will be listed here soon."));
    return h("section", { id: "contests-box" },
      h("div", { class: "sheet-head" }, h("h2", null, "Contests"), segs.some(function (s) { return s.type === "team"; }) &&
        segs.some(function (s) { return s.type !== "team"; }) ? chips : null),
      list);
  }

  function dates(app) {
    var list = keyDates(app.config);
    if (!list.length) return null;
    return h("section", null, h("h2", null, "Dates to remember"),
      h("div", { class: "keydates" }, list.map(function (d) {
        return h("div", { class: d.event ? "event" : null }, h("b", null, d.date), h("span", null, d.what));
      })));
  }

  function steps() {
    return h("section", null, h("h2", null, "How it works"),
      h("ol", { class: "steps" },
        h("li", null, h("b", null, "1"), h("h3", null, "Sign in with Google"), h("p", null, "You get one Celencia ID that works for every contest.")),
        h("li", null, h("b", null, "2"), h("h3", null, "Fill in your profile"), h("p", null, "Your name, university, student ID, phone number and T-shirt size.")),
        h("li", null, h("b", null, "3"), h("h3", null, "Pick contests and pay"), h("p", null, "Send the fee by bKash or Nagad and enter the transaction ID. The organisers check it and confirm your place."))));
  }

  C.views.home = function (app) {
    var safe = C.ui.safe;
    return h("div", null,
      safe("banner", function () { return hero(app); }),
      h("div", { class: "wrap" },
        safe("contest list", function () { return contests(app); }),
        safe("key dates", function () { return dates(app); }),
        h("div", { class: "split" },
          steps(),
          h("div", { id: "sign-in-box" }, safe("sign in", function () { return C.views.signIn(app); })))));
  };
})(globalThis.Celenica = globalThis.Celenica || {});
