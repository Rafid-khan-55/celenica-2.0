// Run from the demo folder with: node --test
const test = require("node:test");
const assert = require("node:assert");
const { C, CONFIG } = require("./load.js");

const person = (n, extra) => Object.assign({
  name: "Person " + "ABCDEFG"[n], email: `p${n}@example.com`, phone: `0171000000${n}`,
  university: "BUET", studentId: `21000${n}`, tshirt: "M" }, extra);
const pay = (trx) => ({ method: "bKash", sender: "01710000000", trxId: trx });
const copy = () => structuredClone(CONFIG);
function setup(count, config = CONFIG) {
  const s = C.createStore(config);
  const ids = [];
  for (let i = 0; i < count; i++) ids.push(s.createProfile(person(i)).user.id);
  return { s, ids };
}

test("phone formats collapse to one value", () => {
  for (const p of ["01712345678", "+880 1712-345678", "8801712345678", "০১৭১২৩৪৫৬৭৮"])
    assert.strictEqual(C.text.phone(p), "+8801712345678");
  assert.strictEqual(C.text.phone("12345"), null);
});

test("same email, phone or university + student ID is rejected", () => {
  const { s } = setup(1);
  assert.ok(s.createProfile(person(1, { email: " P0@Example.com " })).errors.email);
  assert.ok(s.createProfile(person(1, { phone: "+880 1710-000000" })).errors.phone);
  assert.ok(s.createProfile(person(1, { studentId: "21-000 0" })).errors.studentId);
  assert.ok(s.createProfile(person(1, { university: "RUET", studentId: "210000" })).ok);
});

test("team: invite, accept, one team per person, size limit", () => {
  const { s, ids: [a, b, c, d] } = setup(4);
  const r = s.registerTeam(a, "team", { teamName: "X", memberIds: [b], payment: pay("TRX000001") });
  assert.ok(r.errors.teamName);
  const team = s.registerTeam(a, "team", { teamName: "Alpha", memberIds: [b, "3"], payment: pay("TRX000001") }).reg;
  assert.strictEqual(team.members[2].userId, c);
  assert.ok(s.respondInvite(b, team.id, true).ok);
  assert.ok(!s.invite(a, team.id, d).ok, "team already full");
  assert.ok(s.registerTeam(d, "team", { teamName: "Beta", memberIds: [b], payment: pay("TRX000002") }).errors.members);
  assert.ok(s.registerTeam(d, "team", { teamName: "Beta", memberIds: ["CEL-0999"], payment: pay("TRX000002") }).errors.members);
});

test("a transaction ID cannot be reused", () => {
  const { s, ids: [a, b] } = setup(2);
  assert.ok(s.registerSolo(a, "solo", pay("abc12345"), { year: "1st" }).ok);
  assert.ok(s.registerSolo(b, "solo", pay("ABC12345"), { year: "1st" }).errors.trxId);
});

test("headcount counts a person once across segments", () => {
  const { s, ids: [a] } = setup(1);
  const solo = s.registerSolo(a, "solo", pay("TRX000001"), { year: "1st" }).reg;
  s.registerTeam(a, "team", { teamName: "Alpha", memberIds: [], payment: pay("TRX000002") });
  assert.strictEqual(s.stats().expected, 1);
  assert.strictEqual(s.stats().confirmed, 0);
  s.setPaymentStatus(solo.id, "verified");
  assert.strictEqual(s.stats().confirmed, 1);
});

test("rejected payment leaves the count and can be resubmitted", () => {
  const { s, ids: [a] } = setup(1);
  const r = s.registerSolo(a, "solo", pay("TRX000001"), { year: "1st" }).reg;
  s.setPaymentStatus(r.id, "rejected");
  assert.strictEqual(s.stats().expected, 0);
  assert.ok(s.resubmitPayment(a, r.id, pay("TRX000009")).ok);
  assert.strictEqual(s.stats().expected, 1);
});

test("sample data loads and flags the likely duplicate", () => {
  const s = C.createStore(CONFIG, C.sampleState(CONFIG));
  assert.strictEqual(s.stats().profiles, 6);
  assert.strictEqual(s.possibleDuplicates().length, 1);
  assert.ok(s.csv().includes('"01700-000001"'));
});

test("extra and renamed segments work without code changes", () => {
  const config = copy();
  config.segments = [
    { id: "quiz", name: "Quiz", type: "solo", fee: 100, maxMembers: 1 },
    { id: "poster", name: "Poster", type: "solo", fee: 150, maxMembers: 1 },
    { id: "robot", name: "Robotics", type: "team", fee: 900, maxMembers: 5 }
  ];
  const { s, ids: [a] } = setup(1, config);
  assert.ok(s.registerSolo(a, "poster", pay("TRX000001")).ok);
  assert.strictEqual(s.stats().segments.length, 3);
  assert.strictEqual(C.createStore(config, C.sampleState(config)).stats().profiles, 6);
});

test("saved entries for a removed segment do not crash the reports", () => {
  const state = C.sampleState(CONFIG);
  const config = copy();
  config.segments = [config.segments[1]];   // solo removed after people registered
  const s = C.createStore(config, state);
  assert.ok(s.csv().includes("Removed segment (solo)"));
  assert.doesNotThrow(() => s.stats());
});

test("profile edits: name, phone and T-shirt only, phone stays unique", () => {
  const { s, ids: [a] } = setup(2);
  assert.ok(s.updateProfile(a, { name: "New Name", phone: "01710000001", tshirt: "L" }).errors.phone);
  assert.ok(s.updateProfile(a, { name: "New Name", phone: "01710000000", tshirt: "L", studentId: "9" }).ok);
  assert.strictEqual(s.user(a).name, "New Name");
  assert.strictEqual(s.user(a).studentId, "210000");
});

test("required contest answers are checked and kept", () => {
  const { s, ids: [a] } = setup(1);
  assert.ok(s.registerSolo(a, "cad", pay("TRX000001"), {}).errors.info_software);
  assert.ok(s.registerSolo(a, "cad", pay("TRX000001"), { software: "Paint" }).errors.info_software);
  const r = s.registerSolo(a, "cad", pay("TRX000001"), { software: "AutoCAD" }).reg;
  assert.ok(s.csv().includes("Software you will use: AutoCAD"));
  assert.strictEqual(r.info.software, "AutoCAD");
});

test("status per contest", () => {
  const { s, ids: [a, b] } = setup(2);
  assert.strictEqual(s.statusFor(a, "quiz"), null);
  const t = s.registerTeam(a, "team", { teamName: "Alpha", memberIds: [b], payment: pay("TRX000001") }).reg;
  assert.strictEqual(s.statusFor(a, "team"), "pending");
  assert.strictEqual(s.statusFor(b, "team"), "invited");
  s.respondInvite(b, t.id, true);
  s.setPaymentStatus(t.id, "verified");
  assert.strictEqual(s.statusFor(b, "team"), "verified");
  assert.ok(s.registerTeam(b, "poster", { teamName: "Alpha", memberIds: [], info: { title: "T" }, payment: pay("TRX000002") }).ok,
    "same team name is fine in another contest");
});

test("answers: only the registrant, only until the cutoff", () => {
  const { s, ids: [a, b] } = setup(2);
  const r = s.registerSolo(a, "cad", pay("TRX000001"), { software: "AutoCAD" }).reg;
  const before = new Date("2027-02-05T23:00:00+06:00"), after = new Date("2027-02-06T00:30:00+06:00");
  assert.ok(!s.updateAnswers(b, r.id, { software: "Other" }, before).ok);
  assert.ok(s.updateAnswers(a, r.id, { software: "" }, before).errors.info_software);
  assert.ok(s.updateAnswers(a, r.id, { software: "Other" }, before).ok);
  assert.ok(!s.updateAnswers(a, r.id, { software: "AutoCAD" }, after).ok);
  assert.strictEqual(r.info.software, "Other");
});

test("organiser edits keep the duplicate rules", () => {
  const { s, ids: [a, b] } = setup(2);
  const u = s.user(b);
  assert.ok(s.adminUpdateProfile(b, { ...u, email: "p0@example.com" }).errors.email);
  assert.ok(s.adminUpdateProfile(b, { ...u, studentId: "210000" }).errors.studentId);
  assert.ok(s.adminUpdateProfile(b, { ...u, university: "RUET", studentId: "210000" }).ok);
  s.registerSolo(a, "quiz", pay("TRX000001"));
  const r = s.registerSolo(b, "quiz", pay("TRX000002")).reg;
  s.setPaymentStatus(r.id, "verified");
  const same = { info: {}, payment: pay("TRX000001") };
  assert.ok(s.adminUpdateEntry(r.id, same).errors.trxId);
  assert.ok(s.adminUpdateEntry(r.id, { info: {}, payment: pay("TRX000003") }).ok);
  assert.strictEqual(r.payment.status, "verified");
  assert.strictEqual(r.payment.amount, 100);
});

test("organiser manages a confirmed team", () => {
  const { s, ids: [a, b, c, d] } = setup(4);
  const r = s.registerTeam(a, "team", { teamName: "Alpha", memberIds: [b], payment: pay("TRX000001") }).reg;
  s.respondInvite(b, r.id, true);
  s.setPaymentStatus(r.id, "verified");
  assert.ok(!s.adminRemoveMember(r.id, a).ok, "leader cannot be removed");
  assert.ok(s.adminAddMember(r.id, "3").ok);
  assert.ok(!s.adminAddMember(r.id, d).ok, "full");
  assert.ok(s.adminSetLeader(r.id, b).ok);
  assert.ok(s.adminRemoveMember(r.id, a).ok);
  assert.strictEqual(s.stats().confirmed, 2);
  assert.ok(!s.adminDeleteProfile(c).ok, "still in an entry");
  assert.ok(s.adminDeleteProfile(a).ok);
  assert.ok(!s.adminMoveEntry(r.id, "quiz").ok, "different type");
  assert.ok(s.adminMoveEntry(r.id, "showcase").ok);
  assert.strictEqual(s.statusFor(c, "showcase"), "verified");
  assert.ok(s.adminDeleteEntry(r.id).ok);
  assert.strictEqual(s.stats().confirmed, 0);
});

test("a contest list has only the chosen columns and the chosen payments", () => {
  const { s, ids } = setup(3);
  const team = s.registerTeam(ids[0], "team", { teamName: "=Beta", memberIds: [ids[1]], payment: pay("TRX000001") });
  assert.ok(team.ok);
  const entry = s.state.regs[0];
  s.respondInvite(ids[1], entry.id, true);
  const picked = ["id", "name", "team", "role"];
  assert.strictEqual(s.exportList("team", "confirmed", picked).length, 1);
  const rows = s.exportList("team", "expected", picked);
  assert.deepStrictEqual(rows[0], ["ID", "Name", "Team", "Leader or member"]);
  assert.deepStrictEqual(rows.slice(1), [[ids[0], "Person A", "=Beta", "Leader"], [ids[1], "Person B", "=Beta", "Member"]]);
  assert.ok(s.toCsv(rows).includes(`"'=Beta"`));
  s.setPaymentStatus(entry.id, "verified");
  assert.strictEqual(s.exportList("", "confirmed", ["id"]).length, 3);
  assert.strictEqual(s.exportList("", "all", ["id"]).length, 4);   // the third person joined nothing
});

test("a reference code is optional, cleaned, kept on resubmit and listed", () => {
  const { s, ids } = setup(2);
  assert.ok(s.registerSolo(ids[0], "solo", Object.assign(pay("TRX000001"), { refCode: "bad code!" }), { year: "1st" }).errors.refCode);
  assert.ok(s.registerSolo(ids[0], "solo", Object.assign(pay("TRX000001"), { refCode: " amb 07 " }), { year: "1st" }).ok);
  assert.ok(s.registerSolo(ids[1], "solo", pay("TRX000002"), { year: "1st" }).ok);
  const entry = s.state.regs[0];
  s.setPaymentStatus(entry.id, "rejected");
  assert.ok(s.resubmitPayment(ids[0], entry.id, pay("TRX000003")).ok);
  const rows = s.referenceRows();
  assert.strictEqual(rows.length, 2);
  assert.deepStrictEqual([rows[1][0], rows[1][3], rows[1][8]], ["AMB07", ids[0], "Being checked"]);
});

test("the file form link is only for the confirmed registrant, until it closes", () => {
  const { s, ids } = setup(2);
  assert.ok(s.registerSolo(ids[0], "solo", pay("TRX000001"), { year: "1st" }).ok);
  const r = s.state.regs[0];
  const before = new Date("2027-01-10"), after = new Date("2027-02-07");
  assert.strictEqual(s.submissionFor(ids[0], r, before), null);
  s.setPaymentStatus(r.id, "verified");
  assert.strictEqual(s.submissionFor(ids[0], r, before).url, "https://example.com/upload?id=" + ids[0]);
  assert.strictEqual(s.submissionFor(ids[1], r, before), null);
  assert.strictEqual(s.submissionFor(ids[0], r, after), null);
});

test("a university that is not listed is used at once and queued for the organiser", () => {
  const { s, ids } = setup(0);
  const a = s.createProfile(person(1, { university: "  hill tracts test university " }));
  const b = s.createProfile(person(2, { university: "Hill Tracts Test University" }));
  assert.ok(a.ok && b.ok);
  assert.strictEqual(b.user.university, a.user.university);
  assert.deepStrictEqual(s.newUniversities(), [{ name: a.user.university, people: 2 }]);
  assert.ok(!s.universities().includes(a.user.university));
  assert.ok(s.approveUniversity(a.user.university, "Hill Tracts Test University").ok);
  assert.ok(s.universities().includes("Hill Tracts Test University"));
  assert.strictEqual(s.user(a.user.id).university, "Hill Tracts Test University");
  assert.strictEqual(s.newUniversities().length, 0);
});

test("a typed name finds the listed one, and a wrong name can be merged", () => {
  const { s } = setup(0);
  const a = s.createProfile(person(1, { university: "buet" }));
  assert.strictEqual(a.user.university, "Bangladesh University of Engineering & Technology (BUET)");
  assert.strictEqual(s.findUniversity("north south university"), "North South University (NSU)");
  assert.strictEqual(s.findUniversity("DIU"), null);   // two universities use it
  assert.strictEqual(s.createProfile(person(2, { university: "XY" })).ok, false);
  const b = s.createProfile(person(3, { university: "Dhaka Tecnology Instutute", studentId: a.user.studentId }));
  const buet = a.user.university;
  assert.ok(!s.mergeUniversity(b.user.university, buet).ok);   // same student ID
  assert.ok(s.mergeUniversity(b.user.university, "Khulna University (KU)").ok);
  assert.strictEqual(s.user(b.user.id).university, "Khulna University (KU)");
});
