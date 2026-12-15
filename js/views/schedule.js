// Screen: the day's schedule and the venue. Contest times come from the contests; the rest from config.js.
(function (C) {
  "use strict";
  C.views = C.views || {};
  var h = C.ui.h;

  // "2:00 PM" gives minutes since midnight, anything else gives null.
  function minutes(t) {
    var m = /^(\d{1,2}):(\d\d)\s*([AP]M)$/i.exec(String(t).trim());
    return m ? (+m[1] % 12 + (m[3].toUpperCase() === "PM" ? 12 : 0)) * 60 + +m[2] : null;
  }

  C.views.schedule = function (app) {
    var site = app.config.site || {}, venue = site.venue || {};
    var contests = app.config.segments.map(function (seg, i) {
      return { time: C.views.contestTime(seg), name: seg.name, venue: seg.venue, at: minutes(C.views.contestTime(seg)), order: i };
    }).sort(function (a, b) {
      return (a.at === null ? 1e9 : a.at) - (b.at === null ? 1e9 : b.at) || a.order - b.order;
    });
    var rows = (site.daybefore || []).concat(contests, site.dayafter || []);
    return h("div", { class: "stack" },
      h("h1", { class: "page-title" }, "Schedule and venue"),
      h("div", { class: "cols" },
        h("section", { class: "sheet day" }, rows.map(function (r) {
          return h("div", null, h("div", { class: "time" }, r.time),
            h("div", { class: "what" }, h("strong", null, r.name), r.venue ? h("small", null, r.venue) : null));
        })),
        h("section", { class: "sheet venue" }, h("h2", null, "Venue"),
          h("p", { class: "plain-p" }, venue.name || "BUET, Dhaka", venue.detail ? [h("br"), h("span", { class: "hint" }, venue.detail)] : null),
          venue.mapImage ? h("img", { src: venue.mapImage, alt: "Campus map" }) : null,
          venue.mapUrl && /^https:\/\//.test(venue.mapUrl)
            ? h("a", { class: "button quiet", href: venue.mapUrl, target: "_blank", rel: "noopener" }, "Open in Google Maps") : null,
          venue.bring ? h("p", { class: "hint" }, venue.bring) : null)));
  };
})(globalThis.Celenica = globalThis.Celenica || {});
