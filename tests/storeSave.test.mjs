// Saving must never lose an edit: in-flight races, reloads, refusals.
import "./_env.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { store } from "../js/store.js";
import { api, ApiError } from "../js/api.js";

const reset = () => { localStorage.clear(); store.congId = "1"; store.docs = {}; store._pending.clear(); store._timers.forEach((t) => clearTimeout(t)); };
const settle = () => store._timers.forEach((t) => clearTimeout(t));

test("an edit made while a save is in flight is still sent", async () => {
  reset();
  const sent = []; let release;
  api.putData = (c, k, d) => { sent.push(d[0].v); return sent.length === 1 ? new Promise((r) => { release = r; }) : Promise.resolve(); };
  store.set("clm", [{ id: "a", v: 1 }]); settle();
  const first = store._flush("clm");
  store.set("clm", [{ id: "a", v: 2 }]); settle();
  release(); await first;
  assert.deepEqual(sent, [1, 2]);
  assert.equal(store._pending.size, 0);
  assert.equal(store._dirtyBase("clm"), null);
});
test("an unsaved edit survives a reload and keeps the other person's change", async () => {
  reset();
  store.docs.clm = [{ id: "a", v: 1 }, { id: "b", v: 1 }];
  store.set("clm", [{ id: "a", v: 2 }, { id: "b", v: 1 }]); settle();
  store.docs = {}; store._pending.clear();                                // reload
  api.getAllData = async () => ({ clm: [{ id: "a", v: 1 }, { id: "b", v: 7 }] });
  await store._loadDocs(); settle();
  assert.deepEqual(store.get("clm"), [{ id: "a", v: 2 }, { id: "b", v: 7 }]);
  assert.equal(store._pending.has("clm"), true);
});
test("a refused save is not replayed forever", async () => {
  reset();
  api.putData = async () => { throw new ApiError("no", 403); };
  store.set("clm", [{ id: "a" }]); settle(); await store._flush("clm");
  assert.equal(store._dirtyBase("clm"), null);
  assert.equal(store.sync, "error");
});
test("a server failure keeps the cached congregation instead of 'no congregations'", async () => {
  reset(); store.email = "x@y.z";
  localStorage.setItem(store._mk(), JSON.stringify([{ congregation: { id: 1 } }]));
  api.me = async () => { throw new ApiError("boom", 500); };
  assert.equal((await store.loadMemberships()).length, 1);
});
