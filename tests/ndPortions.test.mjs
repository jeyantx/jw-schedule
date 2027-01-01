// ND (Not Done) + volunteer bookkeeping on student portions.
import "./_env.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { isStudentPart, slotsFor, codeFor, roleFor, ndList, isVolunteer, ndFor, hasNd,
         addNd, removeNd, setVolunteer, reassign, ND_CODE } from "../js/features/ndPortions.js";

const part = (o = {}) => ({ min: 3, role: "clm.student", ...o });

test("isStudentPart: apply parts and only treasures[2]", () => {
  assert.equal(isStudentPart("apply", 0), true);
  assert.equal(isStudentPart("apply", 3), true);
  assert.equal(isStudentPart("treasures", 2), true);   // the 4-min Bible Reading
  assert.equal(isStudentPart("treasures", 0), false);
  assert.equal(isStudentPart("treasures", 1), false);
  assert.equal(isStudentPart("living", 0), false);
});

test("slotsFor: Bible Reading has no assistant", () => {
  assert.deepEqual(slotsFor("apply"), ["assignee", "assistant"]);
  assert.deepEqual(slotsFor("treasures"), ["assignee"]);
});

test("codeFor: type, BR, or S fallback", () => {
  assert.equal(codeFor({ type: "SC" }, "apply"), "SC");
  assert.equal(codeFor({}, "apply"), "S");
  assert.equal(codeFor({ type: "SC" }, "treasures"), "BR");   // reading wins over type
  assert.equal(roleFor("assistant"), "a");
  assert.equal(roleFor("assignee"), "m");
});

test("addNd appends, is idempotent per (id, slot), and omits the key when empty", () => {
  const p = part({ assignee: "p1" });
  assert.deepEqual(ndList(p), []);
  assert.equal("nd" in p, false);

  addNd(p, "assignee", "p9");
  assert.deepEqual(p.nd, [{ id: "p9", slot: "assignee" }]);

  addNd(p, "assignee", "p9");                       // same pair → no duplicate
  assert.equal(p.nd.length, 1);

  addNd(p, "assistant", "p9");                      // same person, other slot → kept
  assert.equal(p.nd.length, 2);

  addNd(p, "assignee", "p8", { vol: true });
  assert.deepEqual(p.nd[2], { id: "p8", slot: "assignee", vol: true });

  assert.equal(hasNd(p, "p9"), true);
  assert.equal(hasNd(p, "p9", "assistant"), true);
  assert.equal(hasNd(p, "p7"), false);
  assert.equal(ndFor(p, "p9").length, 2);
});

test("addNd ignores a missing publisher id", () => {
  const p = part();
  addNd(p, "assignee", null);
  assert.equal("nd" in p, false);
});

test("removeNd drops one record and deletes the key at zero", () => {
  const p = part();
  addNd(p, "assignee", "p9");
  addNd(p, "assistant", "p9");

  removeNd(p, "p9", "assignee");
  assert.deepEqual(p.nd, [{ id: "p9", slot: "assistant" }]);

  removeNd(p, "p9", "assistant");
  assert.equal("nd" in p, false, "nd key removed once the list empties");

  addNd(p, "assignee", "p1");
  addNd(p, "assistant", "p1");
  removeNd(p, "p1");                                 // slot null → every slot
  assert.equal("nd" in p, false);
});

test("setVolunteer toggles per slot and deletes the map at zero", () => {
  const p = part({ assignee: "p1", assistant: "p2" });
  setVolunteer(p, "assignee", true);
  assert.deepEqual(p.vol, { assignee: true });
  assert.equal(isVolunteer(p, "assignee"), true);
  assert.equal(isVolunteer(p, "assistant"), false);

  setVolunteer(p, "assistant", true);
  assert.deepEqual(p.vol, { assignee: true, assistant: true });

  setVolunteer(p, "assignee", false);
  assert.deepEqual(p.vol, { assistant: true });

  setVolunteer(p, "assistant", false);
  assert.equal("vol" in p, false);
});

test("reassign with markNd records the outgoing person and installs the new one", () => {
  const p = part({ assignee: "p1" });
  reassign(p, "assignee", "p2", { markNd: true });
  assert.equal(p.assignee, "p2");
  assert.deepEqual(p.nd, [{ id: "p1", slot: "assignee" }]);
});

test("reassign without markNd replaces silently — no ND record", () => {
  const p = part({ assignee: "p1" });
  reassign(p, "assignee", "p2");
  assert.equal(p.assignee, "p2");
  assert.equal("nd" in p, false);
});

test("reassign carries the outgoing person's volunteer flag onto their ND record", () => {
  const p = part({ assignee: "p1", vol: { assignee: true } });
  reassign(p, "assignee", "p2", { markNd: true });
  assert.deepEqual(p.nd, [{ id: "p1", slot: "assignee", vol: true }]);
  assert.equal(isVolunteer(p, "assignee"), false, "the incoming person starts unflagged");
});

test("reassign can flag the incoming person as a volunteer", () => {
  const p = part({ assignee: "p1" });
  reassign(p, "assignee", "p2", { markNd: true, volunteer: true });
  assert.equal(isVolunteer(p, "assignee"), true);
  assert.deepEqual(p.nd, [{ id: "p1", slot: "assignee" }]);
});

test("reassign to the same person never self-records an ND", () => {
  const p = part({ assignee: "p1" });
  reassign(p, "assignee", "p1", { markNd: true });
  assert.equal(p.assignee, "p1");
  assert.equal("nd" in p, false);
});

test("clearing a slot records ND and drops the volunteer flag", () => {
  const p = part({ assignee: "p1", vol: { assignee: true } });
  reassign(p, "assignee", null, { markNd: true });
  assert.equal(p.assignee, null);
  assert.equal("vol" in p, false, "an empty slot cannot hold a volunteer flag");
  assert.deepEqual(p.nd, [{ id: "p1", slot: "assignee", vol: true }]);
});

test("assigning someone who was ND on this part clears their stale ND", () => {
  const p = part({ assignee: "p1" });
  reassign(p, "assignee", "p2", { markNd: true });     // p1 -> ND
  reassign(p, "assignee", "p1");                       // p1 does it after all
  assert.equal(p.assignee, "p1");
  assert.equal("nd" in p, false, "p1 is no longer Not Done");
});

test("a stale ND is cleared only for the slot being filled", () => {
  const p = part({ assignee: "pA", assistant: "pB" });
  addNd(p, "assignee", "p9");
  addNd(p, "assistant", "p9");
  reassign(p, "assignee", "p9");
  assert.deepEqual(p.nd, [{ id: "p9", slot: "assistant" }]);
});

test("ND_CODE is the sheet's literal marker", () => {
  assert.equal(ND_CODE, "ND");
});
