// The weak-signal queue of live receiving (js/data/kits-remote.js), with a pretend database.
const test = require("node:test");
const assert = require("node:assert");
const { C } = require("./load.js");

function setup() {
  const db = { up: true, given: {}, calls: [] };
  const person = (id) => ({ id, name: "Person " + id, paid: "yes", assigned: 1, tshirt: "M",
    station: db.given[id] ? db.given[id].station : null, at: db.given[id] ? db.given[id].at : null, mine: !!db.given[id] && db.given[id].me });
  const call = (name, args) => {
    if (!db.up) return Promise.reject({ code: "", message: "Failed to fetch" });
    db.calls.push(name);
    if (name === "kit_list") return Promise.resolve({ role: "volunteer", settings: { stations: 2, plan: [], closed_at: null },
      people: ["CEL-1", "CEL-2"].map(person) });
    if (name === "give_kit") {
      const had = db.given[args.code];
      if (!had) db.given[args.code] = { station: args.at_station, at: args.tapped_at, me: true };
      return Promise.resolve({ result: had && !had.me ? "again" : "given", person: person(args.code) });
    }
    if (name === "undo_kit") { delete db.given[args.code]; return Promise.resolve({ person: person(args.code) }); }
    return Promise.resolve({ person: person(args.code) });
  };
  const saved = {};
  const disk = { get: (k) => (saved[k] ? JSON.parse(saved[k]) : null), set: (k, v) => { saved[k] = JSON.stringify(v); }, remove: (k) => { delete saved[k]; } };
  const open = () => { const store = {}; C.remoteKits(store, call, disk, 50); return store; };
  return { db, open, saved };
}
const at = (store, id) => store.kitData().people.find((p) => p.id === id).at;

test("with no signal a mark is kept on the phone, survives a restart and is sent later", async () => {
  const { db, open } = setup();
  const store = open();
  await store.loadKits();
  db.up = false;
  const res = await store.giveKit("CEL-1", 1);
  assert.strictEqual(res.result, "queued");
  assert.ok(at(store, "CEL-1"), "shows as given on this phone");
  assert.strictEqual(store.kitQueue().waiting, 1);
  assert.strictEqual(store.kitQueue().online, false);
  const again = open();   // the page was reloaded
  assert.ok(at(again, "CEL-1"));
  db.up = true;
  await again.flushKits();
  assert.strictEqual(again.kitQueue().waiting, 0);
  assert.strictEqual(db.given["CEL-1"].station, 1);
});

test("a mark the database already has from someone else is reported", async () => {
  const { db, open } = setup();
  const store = open();
  await store.loadKits();
  db.up = false;
  await store.giveKit("CEL-2", 1);
  db.given["CEL-2"] = { station: 2, at: "2027-02-19T04:00:00Z", me: false };
  db.up = true;
  await store.flushKits();
  assert.strictEqual(store.kitQueue().problems.length, 1);
  assert.strictEqual(store.kitQueue().problems[0].result, "again");
  assert.strictEqual(store.kitQueue().problems[0].station, 2);
  store.dismissKitProblem("CEL-2");
  assert.strictEqual(store.kitQueue().problems.length, 0);
});

test("undo: an unsent mark just goes, a sent one is taken back in the database", async () => {
  const { db, open } = setup();
  const store = open();
  await store.loadKits();
  await store.giveKit("CEL-1", 1);
  assert.ok((await store.undoKit("CEL-1")).ok);
  assert.strictEqual(db.given["CEL-1"], undefined);
  assert.strictEqual(at(store, "CEL-1"), null);
  db.up = false;
  await store.giveKit("CEL-2", 1);   // tried once, so it might have arrived
  await store.undoKit("CEL-2");
  assert.strictEqual(at(store, "CEL-2"), null);
  db.up = true;
  await store.flushKits();
  assert.strictEqual(db.given["CEL-2"], undefined);
  assert.strictEqual(store.kitQueue().waiting, 0);
});

test("names leave the phone at sign-out", async () => {
  const { open, saved } = setup();
  const store = open();
  await store.loadKits();
  assert.ok(saved.list);
  store.forgetKits();
  assert.strictEqual(saved.list, undefined);
  assert.strictEqual(store.kitData(), null);
});
