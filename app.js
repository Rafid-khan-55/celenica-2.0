(function () {
  "use strict";
  var KEY = "celenica2-demo";

  function load() {
    try { var s = JSON.parse(localStorage.getItem(KEY)); if (s && s.users && s.regs) return s; } catch (e) {}
    return Store.sampleState(CONFIG);
  }
  function save(state) { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} }

  var store = Store.createStore(CONFIG, load(), save);
  var view = "participant";
  var me = null;          // signed-in participant ID
  var newEmail = null;    // signed in, but no profile yet

  // Builds elements without innerHTML, so typed text is never run as HTML.
  function h(tag, attrs) {
    var el = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k];
      if (k.slice(0, 2) === "on") el.addEventListener(k.slice(2), v);
      else if (v === true) el.setAttribute(k, "");
      else if (v !== false && v != null) el.setAttribute(k, v);
    });
    [].slice.call(arguments, 2).flat(Infinity).forEach(function (c) {
      if (c != null && c !== false) el.append(c.nodeType ? c : String(c));
    });
    return el;
  }

  function toast(msg) {
    var t = document.getElementById("toast");
    t.textContent = msg;
    t.className = "show";
    clearTimeout(toast.timer);
    toast.timer = setTimeout(function () { t.className = ""; }, 3500);
  }

  function field(name, label, attrs, options) {
    var id = "f" + (field.n = (field.n || 0) + 1);
    var input;
    if (options) {
      input = h("select", Object.assign({ id: id, name: name }, attrs),
        h("option", { value: "" }, "Choose"),
        options.map(function (o) { return h("option", { value: o }, o); }));
    } else input = h("input", Object.assign({ id: id, name: name }, attrs));
    return h("div", null, h("label", { for: id }, label), input, h("p", { class: "error", "data-for": name }));
  }

  // A form that reads its fields, runs an action and shows errors next to the fields.
  function form(children, submitLabel, action, done) {
    var f = h("form", { novalidate: true }, children,
      h("p", { class: "error", "data-for": "form" }),
      h("button", { type: "submit" }, submitLabel));
    f.addEventListener("submit", function (e) {
      e.preventDefault();
      var data = Object.fromEntries(new FormData(f));
      var res = action(data);
      f.querySelectorAll("[data-for]").forEach(function (p) {
        var key = p.getAttribute("data-for");
        p.textContent = (res.errors && res.errors[key]) || "";
        var input = f.elements[key];
        if (input) input.setAttribute("aria-invalid", p.textContent ? "true" : "false");
      });
      if (res.ok) { toast(done); render(); }
    });
    return f;
  }

  function button(label, onclick, cls) { return h("button", { type: "button", class: cls, onclick: onclick }, label); }
  function run(result, msg) { toast(result.ok ? msg : result.errors.form); render(); }
  function badge(status) {
    var text = { pending: "Payment being checked", verified: "Confirmed", rejected: "Payment rejected",
                 accepted: "Joined", invited: "Invited", declined: "Declined" }[status];
    return h("span", { class: "status " + status }, text);
  }

  function signIn(email) {
    var u = store.findUserByEmail(email);
    me = u ? u.id : null;
    newEmail = u ? null : email.trim().toLowerCase();
    render();
  }
  function signOut() { me = newEmail = null; render(); }

  function signInView() {
    return h("div", { class: "sheet narrow" },
      h("h2", null, "Sign in"),
      h("p", { class: "hint" }, "The real site will use a Google sign-in button. In this demo, type any email."),
      form(field("email", "Email", { type: "email", placeholder: "you@example.com", autocomplete: "off" }),
        "Continue", function (d) {
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email.trim())) return { errors: { email: "Enter a valid email address." } };
          setTimeout(function () { signIn(d.email); });
          return {};
        }),
      h("label", null, "Or open a sample account"),
      h("div", { class: "row" }, store.state.users.map(function (u) {
        return button(u.id + " " + u.name.split(" ")[0], function () { signIn(u.email); }, "quiet small");
      })));
  }

  function profileView() {
    var uniList = CONFIG.universities.concat("Other");
    var other = field("otherUni", "Full name of your university", { placeholder: "No short forms" });
    other.hidden = true;
    var uni = field("university", "University", {
      onchange: function (e) { other.hidden = e.target.value !== "Other"; } }, uniList);
    return h("div", { class: "sheet narrow" },
      h("h2", null, "Create your profile"),
      h("p", { class: "hint" }, "Signed in as " + newEmail + ". You do this once and get one ID for every segment."),
      form([
        field("name", "Full name"),
        field("phone", "Mobile number", { type: "tel", placeholder: "01712345678" }),
        uni, other,
        field("studentId", "Student ID", { placeholder: "As printed on your ID card" }),
        field("tshirt", "T-shirt size", null, CONFIG.tshirtSizes)
      ], "Get my Celenica ID", function (d) {
        d.email = newEmail;
        if (d.university === "Other") d.university = d.otherUni;
        var res = store.createProfile(d);
        if (res.ok) { me = res.user.id; newEmail = null; }
        else if (res.errors.email) res.errors.form = res.errors.email;
        return res;
      }, "Profile created"),
      button("Use a different email", signOut, "quiet small"));
  }

  function paymentFields(fee) {
    return h("div", { class: "paybox" },
      h("h3", null, "Pay ৳" + fee),
      h("p", { class: "hint" }, "Send money to " + CONFIG.payTo + " (demo placeholder), then fill in these three."),
      field("method", "Paid with", null, ["bKash", "Nagad"]),
      field("sender", "Number you paid from", { type: "tel", placeholder: "01712345678" }),
      field("trxId", "Transaction ID", { placeholder: "From the confirmation SMS", autocomplete: "off" }));
  }

  function memberList(r, isLeader) {
    return h("ul", { class: "plain" }, r.members.map(function (m) {
      var u = store.user(m.userId);
      return h("li", null, h("span", null, u.name + " (" + u.id + ")" + (u.id === r.leaderId ? ", leader" : "")),
        u.id === r.leaderId ? null : badge(m.status));
    }));
  }

  function registrationCard(seg, r) {
    var isLeader = r.leaderId === me;
    var p = r.payment;
    var card = h("section", { class: "sheet" },
      h("div", { class: "row" }, h("h2", null, seg.name), badge(p.status)),
      r.teamName ? h("h3", null, "Team " + r.teamName) : null,
      r.teamName ? memberList(r, isLeader) : null,
      isLeader ? h("p", { class: "hint" }, p.method + " " + Store.localPhone(p.sender) + ", transaction " + p.trxId + ", ৳" + p.amount) : null);

    var openSlot = r.members.filter(function (m) { return m.status !== "declined"; }).length < seg.maxMembers;
    if (isLeader && seg.type === "team" && openSlot) {
      card.append(form(field("memberId", "Add a teammate by ID", { placeholder: "CEL-0004" }), "Send invite",
        function (d) { return store.invite(me, r.id, d.memberId); }, "Invite sent"));
    }
    if (p.status === "rejected" && isLeader) {
      card.append(
        h("p", { class: "error" }, "The organisers could not match this payment. Check the details and send them again."),
        form(paymentFields(p.amount), "Send payment details again",
          function (d) { return store.resubmitPayment(me, r.id, d); }, "Payment details sent"),
        button("Cancel this registration", function () { run(store.cancelRejected(me, r.id), "Registration cancelled"); }, "quiet small"));
    }
    if (!isLeader && p.status !== "verified")
      card.append(button("Leave team", function () { run(store.leaveTeam(me, r.id), "You left the team"); }, "quiet small"));
    return card;
  }

  function signupCard(seg) {
    var fields = [];
    if (seg.type === "team") {
      fields.push(field("teamName", "Team name"));
      for (var i = 1; i < seg.maxMembers; i++)
        fields.push(field("member" + i, "Teammate " + i + " ID (optional)", { placeholder: "CEL-0004" }));
      fields.push(h("p", { class: "error", "data-for": "members" }));
    }
    fields.push(paymentFields(seg.fee));
    var body = form(fields, "Register", function (d) {
      if (seg.type === "solo") return store.registerSolo(me, seg.id, d);
      var ids = [];
      for (var i = 1; i < seg.maxMembers; i++) ids.push(d["member" + i]);
      return store.registerTeam(me, seg.id, { teamName: d.teamName, memberIds: ids, payment: d });
    }, "Registered. The organisers will check your payment.");
    return h("section", { class: "sheet" },
      h("h2", null, seg.name),
      h("p", { class: "hint" }, seg.type === "team"
        ? "Up to " + seg.maxMembers + " people, ৳" + seg.fee + " per team. The leader registers and pays."
        : "Individual entry, ৳" + seg.fee + "."),
      body);
  }

  function dashboardView() {
    var u = store.user(me);
    var mine = store.regsOf(me);
    var invites = mine.filter(function (r) {
      return r.members.some(function (m) { return m.userId === me && m.status === "invited"; });
    });
    var pass = h("aside", null,
      h("div", { class: "pass" },
        h("div", { class: "slot" }),
        h("div", { class: "who" }, h("h2", null, u.name), h("p", null, u.university), h("p", null, "Student ID " + u.studentId)),
        h("div", { class: "code" }, u.id),
        h("div", { class: "foot" }, "T-shirt " + u.tshirt + ". Give this ID to your team leader.")),
      h("p", null, button("Sign out", signOut, "quiet small")));

    var list = h("div", { class: "stack" });
    invites.forEach(function (r) {
      list.append(h("section", { class: "sheet" },
        h("h2", null, store.user(r.leaderId).name + " invited you to team " + r.teamName),
        memberList(r),
        h("div", { class: "row" },
          button("Join team", function () { run(store.respondInvite(me, r.id, true), "You joined " + r.teamName); }),
          button("Decline", function () { run(store.respondInvite(me, r.id, false), "Invite declined"); }, "quiet"))));
    });
    CONFIG.segments.forEach(function (seg) {
      var r = store.joined(me, seg.id);
      list.append(r ? registrationCard(seg, r) : signupCard(seg));
    });
    return h("div", { class: "dash" }, pass, list);
  }

  function table(head, rows, empty) {
    if (!rows.length) return h("p", { class: "hint" }, empty);
    return h("div", { class: "scroll" }, h("table", null,
      h("thead", null, h("tr", null, head.map(function (c) { return h("th", null, c); }))),
      h("tbody", null, rows.map(function (r) { return h("tr", null, r.map(function (c) { return h("td", null, c); })); }))));
  }

  function download() {
    var a = h("a", { href: URL.createObjectURL(new Blob(["﻿" + store.csv()], { type: "text/csv;charset=utf-8" })),
                     download: "celenica-participants.csv" });
    a.click();
    URL.revokeObjectURL(a.href);
  }

  function reset(state) {
    store = Store.createStore(CONFIG, state, save);
    save(state);
    me = newEmail = null;
    render();
  }

  function organiserView() {
    var s = store.stats();
    var payments = store.state.regs.slice().sort(function (a, b) {
      return (a.payment.status !== "pending") - (b.payment.status !== "pending");
    }).map(function (r) {
      var p = r.payment;
      var set = function (status, label, msg, cls) {
        return button(label, function () { run(store.setPaymentStatus(r.id, status), msg); }, cls);
      };
      return [
        store.segment(r.segmentId).name + (r.teamName ? ", " + r.teamName : ""),
        store.user(r.leaderId).name + " (" + r.leaderId + ")",
        p.method + " " + Store.localPhone(p.sender), p.trxId, "৳" + p.amount, badge(p.status),
        h("div", { class: "row" }, p.status === "pending"
          ? [set("verified", "Confirm", "Payment confirmed", "small"), set("rejected", "Reject", "Payment rejected", "quiet small")]
          : set("pending", "Undo", "Moved back to checking", "quiet small"))
      ];
    });
    var dups = store.possibleDuplicates().map(function (g) {
      return [g[0].name, g[0].university, g.map(function (u) { return u.id + " (student ID " + u.studentId + ")"; }).join(", ")];
    });

    return h("div", { class: "stack" },
      h("p", { class: "hint" }, "In the real site only organisers can open this page."),
      h("div", { class: "headline" },
        [[s.confirmed, "people confirmed (paid)"], [s.expected, "people if pending payments clear"], [s.profiles, "profiles created"]]
          .map(function (x) { return h("div", null, h("b", null, x[0]), h("span", null, x[1])); })),
      h("div", { class: "grid2" },
        h("section", { class: "sheet" }, h("h2", null, "T-shirts"),
          table(["Size", "Confirmed", "With pending"], s.sizes.map(function (x) { return [x.size, x.confirmed, x.expected]; }))),
        h("section", { class: "sheet" }, h("h2", null, "Segments"),
          table(["Segment", "Entries", "People"], s.segments.map(function (x) { return [x.name, x.entries, x.people]; })),
          h("p", null, "Money confirmed ৳" + s.money.verified + ", waiting to be checked ৳" + s.money.pending + "."))),
      h("section", { class: "sheet" }, h("h2", null, "Payments"),
        h("p", { class: "hint" }, "Match each transaction ID and amount with your bKash or Nagad statement before confirming."),
        table(["Entry", "Paid by", "From", "Transaction ID", "Amount", "Status", ""], payments, "No payments yet.")),
      h("section", { class: "sheet" }, h("h2", null, "Possible duplicates"),
        h("p", { class: "hint" }, "Same name and university on two IDs. They may be two different people, so check ID cards."),
        table(["Name", "University", "IDs"], dups, "Nothing to check.")),
      h("div", { class: "row" },
        button("Download participants (CSV)", download),
        button("Reload sample data", function () { reset(Store.sampleState(CONFIG)); toast("Sample data loaded"); }, "quiet"),
        button("Start empty", function () { reset(Store.emptyState()); toast("All demo data cleared"); }, "quiet")));
  }

  function render() {
    ["participant", "organiser"].forEach(function (v) {
      var b = document.getElementById("tab-" + v);
      if (v === view) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
    });
    var content = view === "organiser" ? organiserView() : me ? dashboardView() : newEmail ? profileView() : signInView();
    document.getElementById("app").replaceChildren(content);
  }

  document.getElementById("dates").textContent =
    "Registration " + CONFIG.registrationWindow + ". Event day " + CONFIG.eventDay + ".";
  ["participant", "organiser"].forEach(function (v) {
    document.getElementById("tab-" + v).addEventListener("click", function () { view = v; render(); });
  });
  render();
})();
