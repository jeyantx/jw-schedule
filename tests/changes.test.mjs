import "./_env.mjs";
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
const { diffDoc, applyChanges, isInverse, same } = await import("../js/features/changes.js");
const { store } = await import("../js/store.js"), { api, ApiError } = await import("../js/api.js");
const { History } = await import("../js/features/history.js").then((m) => ({ History: m.history.constructor }));
const { undoing } = await import("../js/ui.js");
const { describe } = await import("../js/features/changeText.js");
localStorage.setItem("jw_lang", "en"); const { setLang } = await import("../js/i18n.js"); setLang("en");

const week = (id, date, apply, x = {}) => ({ id, date, chairman: "a", sections: { treasures: [{ assignee: "a" }, { assignee: "b" }, { assignee: "c" }], apply, living: [{ cbs: true, assignee: "a", reader: "b" }] }, ...x });
const clm = [week("w1", "2026-12-02", [{ type: "SC", assignee: "s" }, { type: "EB", assignee: "k", assistant: "f", nd: [{ id: "l", slot: "assignee" }, { id: "i", slot: "assistant" }] }], { image: "data:BIG" }), week("w2", "2026-12-09", [{ type: "T", assignee: "b" }])];
const clone = (v) => JSON.parse(JSON.stringify(v)), edit = (doc, fn) => { const d = clone(doc); fn(d); return d; };

test("only what differs is kept, and both ways lead back exactly", () => {
  const cases = {
    "a name": (d) => { d[0].sections.apply[0].assignee = "x"; }, "an ND removed": (d) => { d[0].sections.apply[1].nd.shift(); }, "the last ND": (d) => { delete d[0].sections.apply[1].nd; },
    "a part added": (d) => { d[1].sections.apply.push({ type: "SC" }); }, "a week deleted": (d) => { d.splice(0, 1); }, "a week added": (d) => { d.unshift(week("w3", "2026-12-16", [])); },
    "cleared": (d) => { d[0].chairman = null; }, "several": (d) => { d[0].chairman = "z"; d[1].closingPrayer = "b"; d.push(week("w4", "x", [])); },
  };
  for (const [name, fn] of Object.entries(cases)) {
    const after = edit(clm, fn), c = clone(diffDoc(clm, after));
    assert.ok(c.length, name); if (!/week|several/.test(name)) assert.ok(!JSON.stringify(c).includes("BIG"), name);
    assert.deepEqual(applyChanges(after, c, "undo"), clm, name); assert.deepEqual(applyChanges(clm, c, "redo"), after, name);
  }
  const meta = { sheet: { theme: "a" } }, next = { sheet: { theme: "b" }, portionNotes: [{ id: "l", ym: "2026-01", code: "ND" }] }, c = diffDoc(meta, next);
  assert.deepEqual(applyChanges(next, c, "undo"), meta); assert.deepEqual(applyChanges(meta, c, "redo"), next);
  assert.deepEqual(diffDoc(clm, clone(clm)), []); assert.ok(same({ a: 1, b: undefined }, { a: 1 }));
});
test("an old mistake can be undone without losing newer work, but never over a newer change", () => {
  const one = edit(clm, (d) => { d[0].sections.apply[1].nd.shift(); }), c = diffDoc(clm, one);
  const later = edit(one, (d) => { d[0].chairman = "q"; d[0].sections.apply[1].assistant = "r"; d[1].chairman = "t"; }), back = applyChanges(later, c, "undo");
  assert.equal(back[0].sections.apply[1].nd.length, 2); assert.equal(back[0].chairman, "q"); assert.equal(back[1].chairman, "t");
  assert.equal(applyChanges(edit(one, (d) => { d[0].sections.apply[1].nd = []; }), c, "undo"), null);
  assert.equal(applyChanges(one.slice(1), c, "undo"), null);
  const del = diffDoc(clm, clm.slice(1)); assert.equal(applyChanges([{ id: "w1", other: 1 }, clm[1]], del, "undo"), null);
});

const tick = () => new Promise((r) => setTimeout(r, 0));
let h, server, sent;
beforeEach(() => {
  localStorage.clear(); localStorage.setItem("jw_lang", "en"); store.congId = "1"; store.email = "me@x"; store.sync = "online"; store.canEditKind = () => true; store._pending.clear(); store._timers.forEach((t) => clearTimeout(t)); store._syncSubs.clear();
  store.docs = { clm: clone(clm), publishers: [["a", "Br. Anand"], ["b", "Br. Boaz"], ["l", "Sr. Lini"]].map(([id, name]) => ({ id, name, nameEn: name })) }; server = clone(store.docs); sent = [];
  api.putData = async (_, k, d) => { server[k] = clone(d); }; api.getData = async (_, k) => clone(server[k] ?? null);
  api.addHistory = async (_, e) => { sent.push(...clone(e)); }; api.history = async () => ({ entries: [] });
  h = new History(); h.start();
});
const set = async (fn) => { store.set("clm", edit(store.get("clm"), fn)); await tick(); };

test("undo, redo, and a new change ends the redo", async () => {
  await set((d) => { d[0].chairman = "b"; }); await set((d) => { d[1].chairman = "b"; }); assert.equal(h.mine.length, 2);
  assert.equal(await h.turn("undo"), "ok"); assert.equal(await h.turn("undo"), "ok"); assert.deepEqual(store.get("clm"), clm); assert.equal(await h.turn("undo"), "none");
  assert.equal(await h.turn("redo"), "ok"); assert.equal(store.get("clm")[0].chairman, "b"); assert.equal(store.get("clm")[1].chairman, "a");
  await set((d) => { d[1].openingPrayer = "b"; }); assert.equal(h.next(), null); assert.equal(h.mine.length, 3);
  const again = new History(); again.start(); assert.equal(again.top().id, h.top().id);                          // after a reload
});
test("a message's Undo counts as the undo; doing the opposite by hand is a change of its own", async () => {
  const before = store.get("clm"), back = () => store.set("clm", [...store.get("clm"), before[0]]);
  await set((d) => { d.splice(0, 1); }); undoing.on = true; back(); undoing.on = false; await tick();
  assert.equal(h.mine.length, 1); assert.equal(h.top(), null); assert.equal(h.next().id, h.mine[0].id);
  await set((d) => { d[0].chairman = "b"; }); await set((d) => { d[0].chairman = "a"; }); assert.equal(h.mine.length, 3); await h.turn("undo"); assert.equal(store.get("clm")[0].chairman, "b");
});
test("someone else's newer change is fetched first and never overwritten", async () => {
  await set((d) => { d[0].chairman = "b"; }); await store._flush("clm");
  server.clm = edit(server.clm, (d) => { d[1].chairman = "zz"; }); assert.equal(await h.turn("undo"), "ok"); assert.equal(store.get("clm")[1].chairman, "zz"); assert.equal(store.get("clm")[0].chairman, "a");
  await h.turn("redo"); await store._flush("clm"); server.clm = edit(server.clm, (d) => { d[0].chairman = "theirs"; }); assert.equal(await h.turn("undo"), "changed"); assert.equal(store.get("clm")[0].chairman, "theirs");
});
test("sent once, kept when the server is away, and everybody's list comes together", async () => {
  await set((d) => { d[0].chairman = "b"; }); await h.send(); assert.equal(sent.length, 0);      // not before the week itself is saved
  api.addHistory = async () => { throw new ApiError("away", 0); }; store.sync = "online"; await h.send(); assert.equal(h.mine[0].sent, undefined);
  api.addHistory = async (_, e) => { sent.push(...clone(e)); }; await h.send(); await h.send(); assert.equal(sent.length, 1); assert.ok(!("sent" in sent[0]));
  await h.turn("undo"); store.sync = "online"; await h.send(); assert.deepEqual(sent.map((e) => e.act || "change"), ["change", "undo"]);
  const theirs = { id: "hthem", at: Date.now() + 5, sets: [{ kind: "clm", changes: diffDoc(clm, edit(clm, (d) => { d[1].chairman = "b"; })) }], who: "Anand" };
  api.history = async () => ({ entries: [theirs, ...clone(sent).reverse().map((e) => ({ ...e, me: true }))] });
  const { entries } = await h.all(); assert.deepEqual(entries.map((e) => [e.me || e.who, !!e.undone]), [["Anand", false], [true, true]]);
  server.clm = edit(store.get("clm"), (d) => { d[1].chairman = "b"; }); store._pending.clear(); assert.equal(await h.turn("undo", entries[0]), "ok"); assert.equal(store.get("clm")[1].chairman, "a");
});

test("in words", () => {
  const say = (fn, kind = "clm", from = clm) => describe({ sets: [{ kind, changes: diffDoc(from, edit(from, fn)) }] });
  let d = say((x) => { x[0].sections.apply[1].nd.shift(); }); assert.deepEqual([d.where, d.lines], ["December 2 · part 5", ["ND removed: Sr. Lini"]]);
  d = say((x) => { x[0].chairman = "b"; }); assert.deepEqual(d.lines, ["Chairman: Br. Anand → Br. Boaz"]);
  d = say((x) => { x[0].sections.living[0].reader = null; }); assert.deepEqual([d.where, d.lines], ["December 2 · part 6", ["Bible Study Reader: Br. Boaz → empty"]]);
  store.docs.clm = clm.slice(1); assert.deepEqual(say((x) => { x.splice(0, 1); }).lines, ["Week deleted"]);
  store.docs.av = []; d = say((x) => { x.push({ id: "v", date: "2027-01-06", mixer: "a" }); }, "av", []); assert.deepEqual([d.where, d.lines], ["January 6", ["Audio Mixer: empty → Br. Anand"]]);
  d = say((x) => { x.push({ id: "k", date: "2027-01-17", chairman: "a", talk: { theme: "T", number: 5, speaker: "Guest" }, wt: { reader: "b" } }); }, "weekend", []); assert.ok(d.lines.includes("Speaker: empty → Guest") && d.lines.includes("Reader: empty → Br. Boaz"), d.lines);
  d = say((x) => { x[0].roles = ["av.mixer", "attendant.attendant"]; }, "publishers", [{ id: "a", name: "Br. Anand", nameEn: "Br. Anand", roles: ["av.mixer"] }]); assert.deepEqual([d.where, d.lines], ["Br. Anand", ["Role added: Attendant"]]);
  d = say((x) => { x.portionNotes = [{ id: "l", ym: "2026-01", code: "ND" }]; }, "meta", {}); assert.deepEqual([d.kind, d.lines], ["portions", ["ND added: Sr. Lini · January 2026"]]);
});
