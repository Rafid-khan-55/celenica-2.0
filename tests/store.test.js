// Run from the demo folder with: node --test
const test = require("node:test");
const assert = require("node:assert");
const CONFIG = require("../config.js");
const { createStore, sampleState, normPhone } = require("../store.js");

const person = (n, extra) => Object.assign({
  name: "Person " + "ABCDEFG"[n], email: `p${n}@example.com`, phone: `0171000000${n}`,
  university: "BUET", studentId: `21000${n}`, tshirt: "M" }, extra);
const pay = (trx) => ({ method: "bKash", sender: "01710000000", trxId: trx });
function setup(count) {
  const s = createStore(CONFIG);
  const ids = [];
  for (let i = 0; i < count; i++) ids.push(s.createProfile(person(i)).user.id);
  return { s, ids };
}

test("phone formats collapse to one value", () => {
  for (const p of ["01712345678", "+880 1712-345678", "8801712345678", "০১৭১২৩৪৫৬৭৮"])
    assert.strictEqual(normPhone(p), "+8801712345678");
  assert.strictEqual(normPhone("12345"), null);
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
  assert.ok(s.registerSolo(a, "solo", pay("abc12345")).ok);
  assert.ok(s.registerSolo(b, "solo", pay("ABC12345")).errors.trxId);
});

test("headcount counts a person once across segments", () => {
  const { s, ids: [a] } = setup(1);
  const solo = s.registerSolo(a, "solo", pay("TRX000001")).reg;
  s.registerTeam(a, "team", { teamName: "Alpha", memberIds: [], payment: pay("TRX000002") });
  assert.strictEqual(s.stats().expected, 1);
  assert.strictEqual(s.stats().confirmed, 0);
  s.setPaymentStatus(solo.id, "verified");
  assert.strictEqual(s.stats().confirmed, 1);
});

test("rejected payment leaves the count and can be resubmitted", () => {
  const { s, ids: [a] } = setup(1);
  const r = s.registerSolo(a, "solo", pay("TRX000001")).reg;
  s.setPaymentStatus(r.id, "rejected");
  assert.strictEqual(s.stats().expected, 0);
  assert.ok(s.resubmitPayment(a, r.id, pay("TRX000009")).ok);
  assert.strictEqual(s.stats().expected, 1);
});

test("sample data loads and flags the likely duplicate", () => {
  const s = createStore(CONFIG, sampleState(CONFIG));
  assert.strictEqual(s.stats().profiles, 6);
  assert.strictEqual(s.possibleDuplicates().length, 1);
  assert.ok(s.csv().includes('"01700-000001"'));
});
