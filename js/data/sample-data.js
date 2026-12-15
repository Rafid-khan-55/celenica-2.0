// Made-up people so the organiser view has something to show.
// Uses the first solo and first team segment in config.js, whatever they are called.
(function (C) {
  "use strict";
  C.sampleState = function (config) {
    var s = C.createStore(config);
    var size = function (i) { return config.tshirtSizes[Math.min(i, config.tshirtSizes.length - 1)]; };
    var add = function (name, email, phone, uni, sid, i) {
      return s.createProfile({ name: name, email: email, phone: phone, university: uni, studentId: sid, tshirt: size(i) }).user.id;
    };
    var a = add("Arif Hasan", "arif@example.com", "01700000001", "BUET", "2100001", 2);
    var b = add("Nadia Karim", "nadia@example.com", "01700000002", "University of Dhaka", "DU-5521", 1);
    var c = add("Sakib Rahman", "sakib@example.com", "01700000003", "RUET", "1903042", 3);
    var d = add("Mitu Das", "mitu@example.com", "01700000004", "SUST", "2019331077", 0);
    var e = add("Fahim Chowdhury", "fahim@example.com", "01700000005", "CUET", "1804110", 1);
    add("Arif  HASAN", "arif.second@example.com", "01700000006", "BUET", "2100091", 2);
    s.addAmbassador(e, 50, "DEMO50");
    s.addAmbassador(c, "", "CLUB-DEMO", "club", "ASCE, RUET");

    var pay = function (trx, phone) { return { method: "bKash", sender: phone, trxId: trx }; };
    var solo = config.segments.find(function (x) { return x.type === "solo"; });
    var team = config.segments.find(function (x) { return x.type === "team"; });
    var verify = function (result) { if (result && result.ok) s.setPaymentStatus(result.reg.id, "verified"); };

    var answers = function (seg) {
      var info = {};
      (seg.fields || []).forEach(function (f) { info[f.id] = f.options ? f.options[0] : "Sample answer"; });
      return info;
    };
    var first = solo && s.registerSolo(a, solo.id, pay("DEMO0000A1", "01700000001"), answers(solo));
    var t1 = team && s.registerTeam(a, team.id, { teamName: "Null Pointers",
      memberIds: [b, c].slice(0, team.maxMembers - 1), info: answers(team), payment: pay("DEMO0000T1", "01700000001") });
    if (t1 && t1.ok) [b, c].forEach(function (id) { s.respondInvite(id, t1.reg.id, true); });
    if (solo) s.registerSolo(b, solo.id,
      Object.assign(pay("DEMO0000B1", "01700000002"), { refCode: "DEMO50" }), answers(solo));
    if (team) s.registerTeam(d, team.id, { teamName: "Heat Sink",
      memberIds: [e].slice(0, team.maxMembers - 1), info: answers(team),
      payment: Object.assign(pay("DEMO0000T2", "01700000004"), { refCode: "CLUB-DEMO" }) });
    verify(first);
    verify(t1);
    s.addNotice("Rulebooks are out", "The rulebooks for all contests are published. Read them at https://example.com/rulebooks and ask the organisers if anything is unclear.", false);
    return s.state;
  };
})(globalThis.Celenica = globalThis.Celenica || {});
