// Who you are comes from the server's pass, never from a typed email.
import "./_env.mjs";
import test from "node:test";
import assert from "node:assert/strict";
const calls = [];
let reply = () => ({ status: 200, body: {} });
globalThis.fetch = async (url, init) => { calls.push({ url, init }); const r = reply(url, init); return { ok: r.status < 400, status: r.status, text: async () => JSON.stringify(r.body) }; };
const { store } = await import("../js/store.js");
const { api, onSessionEnded } = await import("../js/api.js");

test("Google's credential is swapped for a pass that goes with every request", async () => {
  reply = () => ({ status: 200, body: { session: "s.1", email: "A@Gmail.com", name: "A" } });
  await store.signInWithGoogle("google-token");
  assert.equal(calls.at(-1).url.endsWith("/auth/google"), true);
  assert.deepEqual([store.signedIn, store.email, localStorage.getItem("jw_session")], [true, "a@gmail.com", "s.1"]);
  await api.me();
  assert.equal(calls.at(-1).init.headers["X-Session"], "s.1");
  assert.equal("X-User-Email" in calls.at(-1).init.headers, false);
});
test("a refused pass asks for sign-in but keeps unsaved edits and who it was", async () => {
  let ended = 0; onSessionEnded(() => { ended++; store.endSession(); });
  store.congId = "1"; reply = () => ({ status: 401, body: { error: "x" } });
  store.set("clm", [{ id: "a" }]); store._timers.forEach((t) => clearTimeout(t));
  await store._flush("clm");
  assert.deepEqual([ended, store.signedIn, store.email], [1, false, "a@gmail.com"]);
  assert.equal(store._pending.has("clm"), true); assert.ok(store._dirtyBase("clm"));
  reply = () => ({ status: 200, body: { session: "s.2", email: "a@gmail.com" } });
  await store.signInWithGoogle("again"); await store._flush("clm");
  assert.equal(store._pending.size, 0); assert.equal(calls.at(-1).init.headers["X-Session"], "s.2");
  clearTimeout(store._retry);
});
test("a wrong Google credential does not count as an expired pass", async () => {
  let ended = 0; onSessionEnded(() => ended++);
  reply = () => ({ status: 401, body: { error: "no" } });
  await assert.rejects(store.signInWithGoogle("bad"), (e) => e.status === 401);
  assert.equal(ended, 0);
});
test("signing out forgets the pass", () => {
  store.signOut(); assert.deepEqual([store.signedIn, localStorage.getItem("jw_session"), localStorage.getItem("jw_email")], [false, null, null]);
});
