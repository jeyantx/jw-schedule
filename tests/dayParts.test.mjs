import "./_env.mjs";
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";

const { store } = await import("../js/store.js");
const { dayMeetings, busyPeople, partLines } = await import("../js/features/dayParts.js");
const { pickOptions } = await import("../js/features/intelligence.js");

const WED = "2027-01-06", SUN = "2027-01-10";
const bro = (id, x = {}) => ({ id, name: id, gender: "brother", roles: [], active: true, ...x });
beforeEach(() => {
  store.canReadKind = () => true;
  store.docs.meta = { sheet: { midweekDay: 3, weekendDay: 0, clmSkip: ["2027-01-20"] } };
  store.docs.publishers = [..."abcdefgh"].map((id) => bro(id)).concat({ id: "s", name: "s", gender: "sister", roles: ["clm.student"] });
  store.docs.clm = [{ id: "w", date: WED, chairman: "a", openingPrayer: "b", closingPrayer: "a", sections: {
    treasures: [{ assignee: "c" }, { assignee: "d" }, { assignee: "e" }], apply: [{ type: "SC", assignee: "s", assistant: "s2" }],
    living: [{ title: "Local needs" }, { cbs: true, assignee: "f", reader: "g" }] } }];
  store.docs.weekend = [{ id: "k", date: SUN, chairman: "a", talk: { speaker: "Visitor" }, wt: { conductor: "b", reader: null } }];
  store.docs.av = [{ id: "v", date: SUN, mixer: "g", media: null }];
  store.docs.attendant = [{ id: "t", date: SUN, hall: "h" }];
});
const states = (kind, date) => dayMeetings(kind, date, "en").map((m) => `${m.kind}:${m.state}`);

test("a midweek date: everyone with a part, the long ones marked as such", () => {
  const [m] = dayMeetings("av", WED, "en"), busy = busyPeople([m]);
  assert.deepEqual(busy.get("a"), { main: true, labels: ["Chairman", "Closing prayer"], top: "Chairman" });
  assert.equal(busy.get("f").labels[0], "Bible Study Conductor");
  assert.equal(busy.get("g").main, true);
  assert.equal(busy.get("b").main, false);   // only a prayer
  assert.equal(busy.get("e").main, false);   // Bible reading
  assert.equal(busy.has("h"), false);
});

test("a weekend date: weekend parts, and the other duty but never the schedule itself", () => {
  assert.deepEqual(states("av", SUN), ["weekend:ok", "attendant:ok"]);
  assert.deepEqual(states("attendant", SUN), ["weekend:ok", "av:ok"]);
  const busy = busyPeople(dayMeetings("attendant", SUN, "en"));
  assert.deepEqual([busy.get("b").labels, busy.get("g").labels, busy.has("h")], [["Watchtower Conductor"], ["Audio Mixer"], false]);
});

test("says so when it can't know: empty, no meeting, moved, convention, no access", () => {
  assert.deepEqual(states("av", "2027-01-13"), ["clm:empty"]);
  assert.deepEqual(states("av", "2027-01-20"), ["clm:none"]);
  assert.deepEqual(states("av", "2027-01-17"), ["weekend:empty"]);
  assert.deepEqual(states("av", "2027-01-15"), []);             // not a meeting day
  store.docs.clm[0].date = "2027-01-05";
  const [m] = dayMeetings("av", WED, "en"); assert.equal(m.state, "moved"); assert.equal(m.date, "2027-01-05");
  store.docs.weekend = [{ id: "k", date: SUN, info: "Regional convention", chairman: "a" }];
  const [w] = dayMeetings("av", SUN, "en"); assert.equal(w.text, "Regional convention"); assert.equal(busyPeople([w]).size, 0);
  store.docs.weekend = [{ id: "k", date: SUN, off: true }]; assert.equal(states("av", SUN)[0], "weekend:none");
  store.docs.weekend = [{ id: "k", date: SUN, talk: { theme: "Only a title" } }]; assert.equal(states("av", SUN)[0], "weekend:empty");
  store.canReadKind = (k) => k === "av"; assert.deepEqual(states("av", SUN), ["weekend:hidden"]);
});

test("shown lines: open main parts stay visible, empty short ones and optional topics don't", () => {
  const [m] = dayMeetings("av", WED, "en"), { main, short } = partLines(m, (id) => id.startsWith("s"));
  assert.ok(!main.some((l) => /Living/.test(l.label)));
  assert.deepEqual(short.map((l) => l.label), ["Opening prayer", "Bible reading", "Closing prayer"]);
  const end = partLines(dayMeetings("av", SUN, "en")[0]).main.find((l) => l.label === "Watchtower Reader");
  assert.deepEqual(end.ids, [null]);
});

test("name list: free people first, then short parts, then the rest, each with the part named", () => {
  store.docs.av.push({ id: "v2", date: "2027-01-03", mixer: "h" });      // served before, so after those who never did
  const taken = busyPeople(dayMeetings("av", WED, "en"), [{ id: "h", label: "Media & Zoom" }]);
  const list = pickOptions("av.mixer", { date: WED, gender: "brother", taken, label: (p) => p.name, text: { never: "never" } });
  assert.deepEqual(list.map((o) => o.value), ["b", "e", "a", "c", "d", "f", "h", "g"]);
  const meta = Object.fromEntries(list.map((o) => [o.value, o.meta])); assert.equal(meta.g, "Bible Study Reader"); assert.equal(meta.h, "Media & Zoom");
  store.docs.publishers.push(bro("z"));
  // the part is named for someone who isn't marked as an attendant too
  const att = pickOptions("attendant.attendant", { date: WED, taken, label: (p) => p.name, text: { unmarked: "not marked" } });
  assert.equal(att.find((o) => o.value === "a").meta, "Chairman, Closing prayer"); assert.equal(att.at(-1).warn, true); assert.equal(att[0].meta, "not marked");
});

test("a short part never hides the long one: the chairman who also opens with prayer", () => {
  store.docs.clm[0].openingPrayer = "c"; assert.equal(busyPeople(dayMeetings("av", WED, "en")).get("c").top, "Treasures Talk");
});
