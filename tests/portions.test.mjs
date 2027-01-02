import "./_env.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";

const { portionMatrix, monthStudentParts } = await import("../js/views/portions.js");

const clm = [
  { date: "2026-07-15", sections: {
    treasures: [{ assignee: "p2" }, { assignee: "p3" }, { assignee: "p6" }], // index 2 → BR for p6
    apply: [
      { type: "SC", assignee: "p4", assistant: "p5" }, // SC.m p4, SC.a p5
      { assignee: "p6" },                               // no type → S.m p6
      { type: "MD", assignee: "p5" },                   // MD.m p5
    ],
  } },
  { date: "2026-03-11", sections: {
    treasures: [{ assignee: "p1" }, { assignee: "p2" }, { assignee: "p4" }], // BR for p4 (March)
    apply: [{ type: "FU", assignee: "p4" }],
  } },
  { date: "2025-12-10", sections: { apply: [{ type: "EB", assignee: "p4" }] } }, // different year → excluded
];

test("portionMatrix: codes, roles, month placement, year filter", () => {
  const m = portionMatrix(2026, clm);
  // p6: BR (July, idx6) + S (July) = 2 in July
  assert.equal(m.p6[6].length, 2);
  assert.deepEqual(m.p6[6].map((c) => c.code).sort(), ["BR", "S"]);
  // p4: BR (March idx2) + FU (March) + SC.m (July); 2025 EB excluded by year
  assert.deepEqual(m.p4[2].map((c) => c.code).sort(), ["BR", "FU"]);
  assert.deepEqual(m.p4[6].map((c) => c.code), ["SC"]);
  const total4 = m.p4.reduce((n, arr) => n + arr.length, 0);
  assert.equal(total4, 3); // 2025 EB not counted
  // assistant vs student role suffix
  assert.equal(m.p5[6].find((c) => c.code === "SC").role, "a");
  assert.equal(m.p4[6].find((c) => c.code === "SC").role, "m");
});

test("portionMatrix: empty when no docs match the year", () => {
  assert.deepEqual(portionMatrix(2030, clm), {});
});

/* ---------------- ND (Not Done) + volunteer chips ------------------------- */

const ndClm = [
  { id: "w1", date: "2026-07-15", sections: {
    treasures: [{ assignee: "p1" }, { assignee: "p2" },
                { assignee: "p3", nd: [{ id: "p7", slot: "assignee" }] }],   // BR reassigned away from p7
    apply: [
      { type: "SC", assignee: "p4", assistant: "p5",
        vol: { assignee: true },                                             // p4 volunteered
        nd: [{ id: "p8", slot: "assignee" }, { id: "p9", slot: "assistant", vol: true }] },
      { type: "T", assignee: "p6" },
    ],
    living: [{ assignee: "p1", nd: [{ id: "pX", slot: "assignee" }] }],       // not a student part → ignored
  } },
];

test("portionMatrix: ND records surface as ND chips carrying the original code", () => {
  const m = portionMatrix(2026, ndClm);
  assert.deepEqual(m.p7[6].map((c) => c.code), ["ND"]);
  assert.equal(m.p7[6][0].of, "BR", "remembers which portion was missed");
  assert.equal(m.p7[6][0].nd, true);
  assert.equal(m.p8[6][0].code, "ND");
  assert.equal(m.p8[6][0].of, "SC");
  assert.equal(m.p8[6][0].role, "m");
  assert.equal(m.p9[6][0].role, "a", "ND on the assistant slot keeps the .a suffix");
  assert.equal(m.p9[6][0].vol, true, "a volunteer who then didn't do it stays flagged");
});

test("portionMatrix: ND counts toward the Count column (matches the sheet)", () => {
  const m = portionMatrix(2026, ndClm);
  const total = (id) => (m[id] || []).reduce((n, a) => n + a.length, 0);
  assert.equal(total("p7"), 1);
  assert.equal(total("p8"), 1);
  assert.equal(total("p9"), 1);
});

test("portionMatrix: volunteer flag rides on the live assignment chip", () => {
  const m = portionMatrix(2026, ndClm);
  const sc = m.p4[6].find((c) => c.code === "SC");
  assert.equal(sc.vol, true);
  assert.equal(m.p5[6].find((c) => c.code === "SC").vol, false, "assistant wasn't flagged");
  assert.equal(m.p6[6][0].vol, false);
});

test("portionMatrix: ND on a non-student part is ignored", () => {
  const m = portionMatrix(2026, ndClm);
  assert.equal(m.pX, undefined, "living-section ND is not a student portion");
});

test("portionMatrix: chips locate their part so the cell editor can act", () => {
  const m = portionMatrix(2026, ndClm);
  const chip = m.p8[6][0];
  assert.equal(chip.weekId, "w1");
  assert.equal(chip.date, "2026-07-15");
  assert.equal(chip.secKey, "apply");
  assert.equal(chip.idx, 0);
  assert.equal(chip.slot, "assignee");
});

test("monthStudentParts: every student slot in the month, with its holder", () => {
  const slots = monthStudentParts(2026, 6, ndClm);   // July
  // BR (1 slot) + apply part 0 (2 slots) + apply part 1 (2 slots) = 5
  assert.equal(slots.length, 5);
  assert.deepEqual(slots.map((s) => s.code), ["BR", "SC", "SC", "T", "T"]);
  assert.deepEqual(slots.map((s) => s.slot), ["assignee", "assignee", "assistant", "assignee", "assistant"]);
  assert.equal(slots.find((s) => s.code === "BR").holder, "p3");
  assert.equal(slots.find((s) => s.code === "T" && s.slot === "assistant").holder, null);
  assert.equal(slots.find((s) => s.code === "BR").no, 3, "Bible Reading is part 3");
});

test("monthStudentParts: other months are excluded", () => {
  assert.deepEqual(monthStudentParts(2026, 0, ndClm), []);
});

test("entries of which only the month is known count like the others", () => {
  const notes = [{ id: "p4", ym: "2026-07", code: "ND" }, { id: "p9", ym: "2026-10", code: "SC", role: "a" }, { id: "p4", ym: "2025-07", code: "ND" }];
  const m = portionMatrix(2026, clm, notes);
  assert.deepEqual(m.p4[6].map((c) => c.code), ["SC", "ND"]); assert.equal(m.p4[6][1].nd, true); assert.equal(m.p4[6][1].note, notes[0]);
  assert.deepEqual([m.p9[9][0].code, m.p9[9][0].role, m.p9[9][0].nd], ["SC", "a", false]);
});
