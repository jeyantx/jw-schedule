import "./_env.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { mergeDoc } from "../js/features/mergeDoc.js";

const base = [{ id: "a", v: 1 }, { id: "b", v: 1 }, { id: "c", v: 1 }];

test("mergeDoc: my edit and someone else's edit both survive", () => {
  const local = [{ id: "a", v: 2 }, { id: "b", v: 1 }, { id: "c", v: 1 }];
  const remote = [{ id: "a", v: 1 }, { id: "b", v: 9 }, { id: "c", v: 1 }, { id: "d", v: 1 }];
  assert.deepEqual(mergeDoc(base, local, remote),
    [{ id: "a", v: 2 }, { id: "b", v: 9 }, { id: "c", v: 1 }, { id: "d", v: 1 }]);
});
test("mergeDoc: deletions on either side hold, my additions are kept", () => {
  const local = [{ id: "a", v: 1 }, { id: "b", v: 1 }, { id: "n", v: 1 }];        // c deleted, n added
  const remote = [{ id: "a", v: 1 }, { id: "c", v: 1 }];                           // b deleted there
  assert.deepEqual(mergeDoc(base, local, remote).map((r) => r.id), ["a", "n"]);
});
test("mergeDoc: meta merges per key", () => {
  const b = { sheet: { theme: "x", clmNotes: [] } };
  assert.deepEqual(mergeDoc(b, { sheet: { theme: "y", clmNotes: [] } }, { sheet: { theme: "x", clmNotes: ["n"] }, congNames: { ta: "ஊ" } }),
    { sheet: { theme: "y", clmNotes: ["n"] }, congNames: { ta: "ஊ" } });
});
test("mergeDoc: no server copy → local", () => assert.deepEqual(mergeDoc(null, base, null), base));
