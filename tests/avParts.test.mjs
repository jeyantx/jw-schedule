// The congregation's own audio / video parts, and the printed forms.
import "./_env.mjs";
import test from "node:test";
import assert from "node:assert/strict";
const { store } = await import("../js/store.js");
const { setLang, roleLabel } = await import("../js/i18n.js");
const { avParts, kindFields, fieldParts, scheduleHtml, printPrefs, recordProgress, weeklyCardHtml } = await import("../js/features/boards.js");
const { collectAssignments, pickOptions } = await import("../js/features/intelligence.js");
const { partsToSave } = await import("../js/views/avParts.js");
const { ROLES } = await import("../js/config.js");
setLang("ta");
const B = (id, o = {}) => ({ id, name: `Br. ${id}`, gender: "brother", roles: [], active: true, ...o });
const reset = (sheet = {}) => { store.docs = { publishers: [B("a"), B("b"), B("c"), B("d", { exempt: true }), B("s", { name: "Sr. s", gender: "sister" })], groups: [], clm: [], weekend: [], cleaning: [], fsm: [], attendant: [], av: [], meta: { sheet } }; };
const OWN = [{ key: "mixer", n: 1 }, { key: "q1", n: 2, ta: "மைக்", en: "Mic" }, { key: "media", n: 1, off: true }];

test("without a list of its own a congregation has the usual four parts", () => {
  reset(); assert.deepEqual(avParts().map((p) => [p.key, p.n]), [["mixer", 1], ["media", 1], ["micLeft", 1], ["micRight", 1]]);
  reset({ avParts: [{ key: "x", n: 1, off: true }] }); assert.equal(avParts().length, 4);
});
test("own list: names, number of brothers, order", () => {
  reset({ avParts: OWN });
  assert.deepEqual(kindFields("av", undefined, "ta").map((f) => [f.key, f.label]), [["mixer", "ஆடியோ மிக்சர்"], ["q1", "மைக் 1"], ["q1_2", "மைக் 2"]]);
  assert.deepEqual(fieldParts(kindFields("av", undefined, "en")).map((p) => [p.label, p.fields.length]), [["Audio Mixer", 1], ["Mic", 2]]);
  assert.deepEqual(recordProgress("av", { mixer: "a", q1: "b" }), { filled: 2, total: 3 });
  reset({ avParts: [{ key: "k", n: 99, ta: "ஒன்று" }] }); assert.deepEqual([avParts()[0].n, kindFields("av", undefined, "en")[0].label], [6, "ஒன்று 1"]);
});
test("history: each brother counts; a part taken off still shows for the past only", () => {
  reset({ avParts: OWN });
  store.docs.av = [{ id: "1", date: "2020-01-05", mixer: "a", q1: "b", q1_2: "c", media: "d" }, { id: "2", date: "2999-01-06", mixer: "a", media: "d" }];
  assert.deepEqual(collectAssignments().map((x) => `${x.pubId}:${x.role}:${x.date.slice(0, 4)}`), ["a:av.mixer:2020", "b:av.q1:2020", "c:av.q1:2020", "d:av.media:2020", "a:av.mixer:2999"]);
  assert.deepEqual([roleLabel("av.q1", "en"), roleLabel("av.media", "ta"), roleLabel("av.gone", "ta")], ["Mic", "மீடியா & Zoom", "av.gone"]);
});
test("any brother can be given any part; no audio / video roles to tick", () => {
  reset(); store.docs.av = [{ id: "1", date: "2026-01-05", media: "a" }];
  const o = pickOptions("av.mixer", { gender: "brother", date: "2026-02-01", label: (p) => p.name, text: { unmarked: "no", exempt: "ex", never: "never" } });
  assert.deepEqual(o.map((x) => [x.value, x.extra, x.meta]), [["b", false, "never"], ["c", false, "never"], ["a", false, "2026-01-05"], ["d", false, "ex"]]);
  assert.ok(!ROLES.some((r) => r.area === "av"));
});
test("saving: usual names aren't stored, a removed part with names is kept switched off", () => {
  const before = avParts({ avParts: [{ key: "mixer", n: 1 }, { key: "media", n: 1 }, { key: "q9", n: 1, ta: "அ" }] }, { all: true });
  const out = partsToSave(before, [{ key: "mixer", n: 2, ta: "ஆடியோ மிக்சர்", en: "Sound" }, { key: "q2", n: 0, ta: " மேடை ", en: "" }], (k) => k === "media");
  assert.deepEqual(out, [{ key: "mixer", n: 2, en: "Sound" }, { key: "q2", n: 1, ta: "மேடை" }, { key: "media", n: 1, off: true }]);
});
test("printed forms: cards standing by default, weekend lying; settings and the export choice win", () => {
  reset(); assert.deepEqual([printPrefs("av"), printPrefs("weekend")], [{ look: "cards", page: "portrait" }, { look: "cards", page: "landscape" }]);
  reset({ avParts: OWN, print: { av: { look: "table" } } }); assert.deepEqual(printPrefs("av"), { look: "table", page: "portrait" });
  const recs = [{ id: "1", date: "2027-01-03", weekOf: "2027-01-03", q1: "a", q1_2: "b" }], o = { congName: "ஊர்", month: "ஜனவரி" };
  for (const kind of ["av", "cleaning", "attendant", "fsm", "weekend"]) for (const look of ["cards", "table"]) for (const page of ["portrait", "landscape"]) {
    const h = scheduleHtml(kind, recs, { ...o, look, page });
    assert.ok(h.includes(`size:A4 ${page}`), `${kind} ${look} ${page}`); assert.equal(h.includes('class="cards"'), look === "cards"); assert.ok(h.includes("ஊர்") && h.includes("ஜனவரி 3"));
  }
  assert.ok(scheduleHtml("av", recs, { ...o, look: "cards" }).includes("<i>Br. a</i><i>Br. b</i>"));
  assert.ok(scheduleHtml("av", recs, { ...o, look: "table", page: "landscape" }).includes("Br. a<br>Br. b"));
  assert.ok(scheduleHtml("av", recs, { ...o, look: "cards" }).includes("ஊர் சபையின் - ஒலி / ஒளி அமைப்பு"));
});
test("weekend cards over several months: a page each, deleted meetings left out", () => {
  reset(); const h = scheduleHtml("weekend", [{ id: "1", date: "2027-01-31", chairman: "a" }, { id: "2", date: "2027-02-07", off: true }, { id: "3", date: "2027-02-14", info: "மாநாடு" }], { congName: "", month: "x", look: "cards" });
  assert.equal((h.match(/<div class="board/g) || []).length, 2); assert.ok(h.includes("ஜனவரி 2027") && h.includes("பிப்ரவரி 2027") && !h.includes("பிப்ரவரி 7"));
});
test("one date to send: only what is filled in, no heading with nothing under it", () => {
  reset(); const h = weeklyCardHtml("weekend", { id: "1", date: "2027-01-31", chairman: "a", wt: { reader: "b" } });
  assert.ok(h.includes("சேர்மன்") && h.includes("காவற்கோபுரம்") && h.includes("Br. b") && !h.includes("பொதுப் பேச்சு") && !h.includes("பேச்சாளர்"));
});
