import "./_env.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";

const { store } = await import("../js/store.js");
const { recordProgress, monthStatus } = await import("../js/features/boards.js");
const { pickOptions } = await import("../js/features/intelligence.js");
const { parseTalk } = await import("../js/views/weekend.js");
const { monthItems } = await import("../js/views/dashboard.js");

store.docs.meta = { sheet: { midweekDay: 3 } };
store.docs.publishers = [
  { id: "a", name: "அ", nameEn: "Alan", gender: "brother", roles: ["attendant.attendant"], active: true },
  { id: "b", name: "ஆ", nameEn: "Ben", gender: "brother", roles: ["attendant.attendant"], active: true },
  { id: "c", name: "இ", nameEn: "Carl", gender: "brother", roles: ["attendant.attendant"], active: true, exempt: true },
  { id: "d", name: "ஈ", nameEn: "Dan", gender: "brother", roles: [], active: true },
  { id: "e", name: "உ", nameEn: "Ed", gender: "brother", roles: ["attendant.attendant"], active: false },
];
store.docs.attendant = [{ id: "1", date: "2027-01-03", hall: "a" }, { id: "2", date: "2027-01-06", hall: "b" }];

const opts = (o = {}) => pickOptions("attendant.attendant", { label: (p) => p.nameEn, text: { unmarked: "unmarked", exempt: "exempt", never: "never" }, ...o });

test("pickOptions: longest-without first, then exempt, then unmarked; inactive left out", () => {
  assert.deepEqual(opts().map((o) => o.value), ["a", "b", "c", "d"]);
  assert.deepEqual(opts().map((o) => !!o.extra), [false, false, false, true]);
});
test("pickOptions: the current holder is listed even when inactive or unmarked", () => {
  assert.ok(opts({ current: "e" }).some((o) => o.value === "e" && !o.extra));
  assert.equal(opts({ current: "d" }).find((o) => o.value === "d").extra, false);
});
test("pickOptions: says what someone already has that day, and ignores the date being filled", () => {
  const o = opts({ date: "2027-01-06", busyLabel: () => "busy" });
  assert.equal(o.find((x) => x.value === "b").meta, "busy");
  assert.equal(o[0].value, "b"); // his only turn is the one being edited, so he ranks as never
});
test("parseTalk: splits a leading number from the title", () => {
  assert.deepEqual(parseTalk("45. A title"), { "talk.number": 45, "talk.theme": "A title" });
  assert.deepEqual(parseTalk("A title"), { "talk.number": null, "talk.theme": "A title" });
  assert.deepEqual(parseTalk("2027 and beyond"), { "talk.number": null, "talk.theme": "2027 and beyond" });
});
test("recordProgress: optional Zoom never counts; a bare Local Needs topic is complete", () => {
  assert.deepEqual(recordProgress("fsm", { time: "9", loc: "x", field: "y", conductor: "a" }), { filled: 4, total: 4 });
  const w = { chairman: "a", openingPrayer: "a", closingPrayer: "b", sections: { treasures: [], apply: [], living: [{ title: "Local Needs" }, { cbs: true, assignee: "a", reader: true }] } };
  assert.deepEqual(recordProgress("clm", w), { filled: 5, total: 6 });
  w.sections.living[0].title = "Another topic";
  assert.equal(recordProgress("clm", w).filled, 4);
});
test("monthStatus: done / part / empty, including dates outside the usual day", () => {
  const s = monthStatus("av", ["2027-01-03", "2027-01-10"], [{ date: "2027-01-03", mixer: "a", media: "a", micLeft: "a", micRight: "b" }, { date: "2027-01-05", mixer: "a" }]);
  assert.deepEqual(s.map((x) => [x.date, x.state]), [["2027-01-03", "done"], ["2027-01-05", "part"], ["2027-01-10", "empty"]]);
});
test("monthItems: a midweek meeting held on another day doesn't leave a second date open", () => {
  store.docs.clm = [{ id: "w", date: "2027-01-05", sections: {} }]; // Tuesday; usual day is Wednesday 6th
  assert.deepEqual(monthItems("clm", new Date(2027, 0, 1)).map((i) => i.date), ["2027-01-05", "2027-01-13", "2027-01-20", "2027-01-27"]);
});
