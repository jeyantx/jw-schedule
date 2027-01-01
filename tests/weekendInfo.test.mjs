import "./_env.mjs";
import test from "node:test";
import assert from "node:assert/strict";
const { store } = await import("../js/store.js");
const { weekendBoardHtml, weeklyCardHtml, recordProgress, weekendRows } = await import("../js/features/boards.js");
const { collectAssignments } = await import("../js/features/intelligence.js");
const { expectedDates, monthItems } = await import("../js/views/dashboard.js");

const INFO = { id: "a", date: "2027-01-10", info: "மண்டல மாநாடு\nசென்னை <2>", chairman: "p1", wt: { reader: "p1" } };
const OFF = { id: "b", date: "2027-01-17", off: true };
const MEET = { id: "c", date: "2027-01-24", chairman: "p1", talk: { theme: "T" } };
const JAN = new Date(2027, 0, 1);
const docs = { publishers: [{ id: "p1", name: "Br. A" }], groups: [], clm: [], weekend: [INFO, OFF, MEET], av: [], cleaning: [], fsm: [], attendant: [], meta: { sheet: { weekendDay: 0 } } };
store.get = (kind) => docs[kind];

test("information weeks print as one line and deleted meetings don't print", () => {
  const html = weekendBoardHtml([INFO, OFF, MEET], {});
  assert.match(html, /colspan="5">மண்டல மாநாடு\nசென்னை &lt;2&gt;</);
  assert.equal((html.match(/<tr class="r/g) || []).length, 2);
  assert.match(weeklyCardHtml("weekend", INFO), /class="cell info"[^>]*>மண்டல மாநாடு/);
});
test("details kept on an information week are not counted as assignments", () => {
  assert.deepEqual(collectAssignments().filter((a) => a.area === "weekend").map((a) => a.date), ["2027-01-24"]);
});
test("progress: an information week is complete, a deleted date is not expected", () => {
  assert.deepEqual(recordProgress("weekend", INFO), { filled: 1, total: 1 });
  assert.deepEqual(expectedDates("weekend", JAN), ["2027-01-03", "2027-01-10", "2027-01-24", "2027-01-31"]);
  assert.deepEqual(monthItems("weekend", JAN).map((i) => [i.date.slice(8), i.state]), [["03", "empty"], ["10", "done"], ["24", "part"], ["31", "empty"]]);
  assert.equal(weekendRows().length, 2);
});
