// Who is next: the Helper's rules, on made-up weeks.
import "./_env.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { PARTS, partOf, weekSlots, openSlots, midweekRecords, turns, rankFor, monthStrip } from "../js/features/helper.js";
import { isDiscussion, isStudentPart } from "../js/features/ndPortions.js";
const { WORDS } = await import("../js/words.js");
const { toParts } = await import("../js/features/workbook.js");
const { portionMatrix } = await import("../js/views/portions.js");
const { collectAssignments } = await import("../js/features/intelligence.js");
const { store } = await import("../js/store.js");

const ALL = ["clm.chairman", "clm.prayer", "clm.treasures", "clm.gems", "clm.student", "clm.living", "clm.cbs.conductor", "clm.cbs.reader"];
const B = (id, roles = ALL, o = {}) => ({ id, name: id, gender: "brother", roles, active: true, ...o }), S = (id, o = {}) => B(id, ["clm.student"], { gender: "sister", ...o });
const wk = (date, o = {}, s = {}) => ({ id: date, date, chairman: null, openingPrayer: null, closingPrayer: null, ...o,
  sections: { treasures: [{ role: "clm.treasures" }, { role: "clm.gems" }, { role: "clm.student" }], apply: [{ type: "SC" }, { title: "நீங்கள் என்ன சொல்வீர்கள்?", type: null }, { type: "T" }], living: [{ title: "x" }, { cbs: true, reader: true }], ...s } });
const keys = (w) => weekSlots(w).map((s) => s.key);
const names = (r) => r.map((x) => x.p.id);

test("every part has its name in both languages", () => { for (const p of PARTS) assert.ok(WORDS[p.name], p.name); });
test("a week's places in meeting order, the discussion on its own", () => {
  assert.deepEqual(keys(wk("2027-01-06")), ["chairman", "opening", "talk", "gems", "reading", "student", "assistant", "discussion", "speech", "living", "cbs", "reader", "closing"]);
  const s = weekSlots(wk("2027-01-06")); assert.deepEqual(s.filter((x) => x.no).map((x) => x.no), [1, 2, 3, 4, 4, 5, 6, 7, 8, 8]);
  assert.equal(s.find((x) => x.key === "reader").path, "sections.living.1.reader");
});
test("discussion: by its code, or an older title without one; never a student part", () => {
  assert.ok(isDiscussion({ type: "D" }) && isDiscussion({ title: "What would you say?" }));
  for (const p of [{}, { type: "SC", title: "x" }, { title: "Following Up" }, { title: "x", assistant: "a" }, null]) assert.ok(!isDiscussion(p));
  assert.equal(isStudentPart("apply", 1, { type: "D" }), false); assert.equal(isStudentPart("apply", 1, { type: "FU" }), true); assert.equal(isStudentPart("apply", 1), true);
  assert.deepEqual(toParts({ treasures: [], living: [], apply: [{ title: "What would you say?", type: null }, { title: "Talk", type: "T" }] }).apply.map((p) => p.type), ["D", "T"]);
  store.docs = { clm: [wk("2027-01-06", {}, { apply: [{ type: "D", assignee: "a" }, { type: "SC", assignee: "b" }] })], publishers: [], groups: [], weekend: [], av: [], fsm: [], cleaning: [], attendant: [], meta: {} };
  assert.deepEqual(Object.keys(portionMatrix(2027)), ["b"]);
  assert.deepEqual(collectAssignments().map((a) => a.role), ["clm.discussion", "clm.student"]);
});
test("open places: filled, optional and topic-only ones are left out", () => {
  const w = wk("2027-01-06", { chairman: "a" }, { apply: [{ type: "SC", assignee: "s" }, { type: "EB" }], living: [{ title: "Local Needs" }, { cbs: true, reader: "r" }] });
  assert.deepEqual(openSlots([w]).map((s) => s.key), ["opening", "talk", "gems", "reading", "assistant", "student", "cbs", "closing"]);
  assert.equal(openSlots([w], "student")[0].code, "EB");
});
test("longest without this very part first; a turn soon after counts as well; never comes first", () => {
  const clm = [wk("2026-06-03", { chairman: "a" }), wk("2026-09-02", { chairman: "b" }), wk("2027-02-10", { chairman: "c" }), wk("2027-01-20")];
  const slot = openSlots(clm, "chairman")[0], r = rankFor("chairman", { clm, pubs: [B("a"), B("b"), B("c"), B("d"), B("x", ["clm.gems"])], date: slot.date, slot });
  assert.deepEqual(names(r), ["d", "a", "b", "c"]); assert.deepEqual([r[3].next, r[3].last, r[3].gap], ["2027-02-10", null, 21]); assert.equal(r[1].year, 1);
});
test("another part that day goes to the bottom with the reason; a prayer doesn't clash, except for the chairman opening", () => {
  const clm = [wk("2027-01-20", { chairman: "a", openingPrayer: "b" })], pubs = [B("a"), B("b"), B("c")], of = (key) => rankFor(key, { clm, pubs, date: "2027-01-20", slot: openSlots(clm, key)[0] });
  const g = of("gems"); assert.deepEqual(names(g), ["c", "b", "a"]); assert.equal(g[2].why.kind, "busy"); assert.equal(g[2].why.slot.key, "chairman");
  const open = [wk("2027-01-20", { chairman: "a" })]; assert.deepEqual(names(rankFor("opening", { clm: open, pubs, date: "2027-01-20", slot: openSlots(open, "opening")[0] })), ["b", "c", "a"]);
});
test("closing prayer: that day's chairman first, even when not marked for prayer", () => {
  const clm = [wk("2027-01-20", { chairman: "z" })], r = rankFor("closing", { clm, pubs: [B("a"), B("z", ["clm.chairman"])], date: "2027-01-20", slot: openSlots(clm, "closing")[0] });
  assert.deepEqual([names(r), r[0].why.kind], [["z", "a"], "chairman"]);
});
test("assistant: same gender as the student, never the student, recent partners later", () => {
  const clm = [wk("2026-06-03", {}, { apply: [{ type: "FU", assignee: "s1", assistant: "s2" }] }), wk("2027-01-20", {}, { apply: [{ type: "SC", assignee: "s1" }] })];
  const r = rankFor("assistant", { clm, pubs: [S("s1"), S("s2"), S("s3"), B("b")], date: "2027-01-20", slot: openSlots(clm, "assistant")[0] });
  assert.deepEqual(names(r), ["s3", "s2"]); assert.equal(r[1].why.kind, "together");
});
test("students: someone with any student part within three weeks waits; away and exempt", () => {
  const clm = [wk("2027-01-13", {}, { apply: [{ type: "SC", assignee: "s1", assistant: "s2" }] }), wk("2027-01-20")];
  const r = rankFor("student", { clm, pubs: [S("s1"), S("s2"), S("s3"), B("e"), S("gone", { active: false }), S("ex", { exempt: true })], date: "2027-01-20", slot: openSlots(clm, "student").at(-1), gender: "sister" });
  assert.deepEqual(names(r), ["s3", "s2", "s1", "ex"]); assert.equal(r[1].why.kind, "recent"); assert.equal(r[3].tier, 3);
  const q = rankFor("reading", { clm, pubs: [S("s1"), B("elder"), B("b", ["clm.student"])], date: "2027-01-20" });
  assert.deepEqual([names(q), q[1].why.kind], [["b", "elder"], "teaches"]);
});
test("not done: shown, but not a turn", () => {
  const clm = [wk("2026-12-02", {}, { apply: [{ type: "SC", assignee: "s2", nd: [{ id: "s1", slot: "assignee" }] }] })], by = midweekRecords(clm);
  assert.deepEqual([by.s1[0].nd, turns(by.s1, "student", "2027-01-20")], [true, { last: null, next: null, gap: null, year: 0 }]);
  const r = rankFor("student", { clm, pubs: [S("s1"), S("s2")], date: "2027-01-20" }); assert.deepEqual([names(r), r[0].nd], [["s1", "s2"], "2026-12-02"]);
});
test("a tie goes to whoever has been longest without any part", () => {
  const clm = [wk("2026-11-04", { openingPrayer: "a" }), wk("2026-06-03", { openingPrayer: "b" })];
  assert.deepEqual(names(rankFor("gems", { clm, pubs: [B("a"), B("b"), B("c")], date: "2027-01-20" })), ["c", "b", "a"]);
});
test("a year of squares ends the month after", () => {
  const by = midweekRecords([wk("2026-12-02", { chairman: "a" }), wk("2027-02-03", { openingPrayer: "a" })]), m = monthStrip(by.a, "chairman", "2027-01-20");
  assert.deepEqual([m.length, m[0].ym, m[11].ym, m.map((x) => x.mark).join("")], [12, "2026-03", "2027-02", "000000000201"]); assert.equal(partOf("gems").role, "clm.gems");
});
