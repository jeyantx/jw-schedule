// The congregation's own wording, the admin role, and names in two languages.
import "./_env.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
const { WORDS, WORD_GROUPS } = await import("../js/words.js");
const { setTexts, word, t, roleLabel, screenWords, setLang } = await import("../js/i18n.js");
const { ROLES, CLM_SECTIONS } = await import("../js/config.js");
const { store } = await import("../js/store.js");
const { withText, textGroups } = await import("../js/views/texts.js");
const { weekendBoardHtml, roleBoardHtml, kindFields, pubLabel } = await import("../js/features/boards.js");
const { buildClmHtml, clmTitle } = await import("../js/features/clmSheet.js");
const { resolveMemberPubId } = await import("../js/views/dashboard.js");

test("every word has both languages, and every word the code asks for exists", () => {
  for (const [id, pair] of Object.entries(WORDS)) assert.ok(pair.length === 2 && pair[0] && pair[1], id);
  for (const [k, pair] of Object.entries(screenWords())) assert.ok(pair[0] && pair[1], `t.${k}`);
  for (const r of ROLES) assert.ok(WORDS[`role.${r.key}`], r.key);
  for (const s of CLM_SECTIONS) assert.ok(WORDS[`sheet.${s.key}`], s.key);
  const files = ["js", "js/views", "js/features"].flatMap((d) => readdirSync(d).filter((f) => f.endsWith(".js")).map((f) => `${d}/${f}`));
  const src = files.map((f) => readFileSync(f, "utf8")).join("\n"), screen = screenWords();
  for (const m of src.matchAll(/\b(?:word|W)\("([\w.]+)"/g)) assert.ok(WORDS[m[1]] || /^\w+$/.test(m[1]), m[1]);
  for (const m of src.matchAll(/(?<![\w.])t\("(\w+)"\)/g)) assert.ok(screen[m[1]], `t("${m[1]}")`);
});
test("the screen lists every text once", () => {
  const ids = textGroups().flatMap((g) => Object.keys(g.words));
  assert.equal(new Set(ids).size, ids.length);
  // audio / video parts are named on their own form
  assert.equal(ids.length, Object.keys(WORDS).filter((k) => !/^av\.(?!heading)/.test(k)).length + Object.keys(screenWords()).length);
  assert.ok(textGroups().every((g) => Object.values(g.words).every(Boolean)));
});
test("one edit: saved per language, blank or the original removes it", () => {
  let x = withText({}, "sheet.prayer", "ta", "  பிரார்த்தனை ", "ஜெபம்");
  assert.deepEqual(x, { "sheet.prayer": { ta: "பிரார்த்தனை" } });
  x = withText(x, "sheet.prayer", "en", "Opening prayer", "Prayer");
  assert.deepEqual(x["sheet.prayer"], { ta: "பிரார்த்தனை", en: "Opening prayer" });
  x = withText(x, "sheet.prayer", "ta", "", "ஜெபம்"); assert.deepEqual(x["sheet.prayer"], { en: "Opening prayer" });
  assert.deepEqual(withText(x, "sheet.prayer", "en", "Prayer", "Prayer"), {});
});
test("a changed word shows on screen and in every print, in its own language only", () => {
  setLang("ta");
  setTexts({ "weekend.speaker": { ta: "உரையாளர்" }, "av.mixer": { en: "Sound" }, "sheet.treasures": { ta: "புதையல்" }, "sheet.min": { ta: "நிமிடம்" }, "role.clm.gems": { ta: "முத்துகள்" }, "t.save": { ta: "பதிவு செய்" }, "cleaning.partA": { en: "Sweep" } });
  store.docs = { publishers: [], groups: [], meta: {} };
  assert.ok(weekendBoardHtml([{ id: "1", date: "2027-01-03" }], {}).includes("உரையாளர்"));
  assert.equal(word("weekend.speaker", "en"), "Speaker");
  assert.ok(roleBoardHtml("av", [{ id: "1", date: "2027-01-03" }], {}).includes("ஆடியோ மிக்சர்"));
  assert.equal(kindFields("av", undefined, "en")[0].label, "Sound");
  assert.deepEqual([roleLabel("clm.gems", "ta"), roleLabel("clm.gems", "en"), t("save"), t("cancel")], ["முத்துகள்", "Spiritual Gems", "பதிவு செய்", "ரத்து"]);
  const html = buildClmHtml([{ date: "2027-01-06", sections: { treasures: [{ min: 10 }], apply: [], living: [] } }], { congName: "X", month: new Date(2027, 0, 1), lang: "ta", pubs: [] });
  assert.ok(html.includes("புதையல்<") && html.includes("10 நிமிடம்") && !html.includes("பைபிளில் இருக்கும் புதையல்கள்"));
  // one cleaning text per language; the old single setting still works for the other
  const prefs = { cleaningFormat: "parts", cleaningPartA: "பழையது" };
  assert.deepEqual([kindFields("cleaning", prefs, "en")[0].label, kindFields("cleaning", prefs, "ta")[0].label], ["Sweep", "பழையது"]);
  setTexts(null); assert.equal(t("save"), "சேமி");
});
test("the sheet's title, with and without a congregation name", () => {
  assert.equal(clmTitle("ஊரப்பாக்கம்", "ta"), "ஊரப்பாக்கம் சபையின் - நம் கிறிஸ்தவ வாழ்க்கையும் ஊழியமும் கூட்டத்திற்கான அட்டவணை");
  assert.equal(clmTitle("", "ta"), "நம் கிறிஸ்தவ வாழ்க்கையும் ஊழியமும் கூட்டத்திற்கான அட்டவணை");
  assert.equal(clmTitle("", "en"), "Our Christian Life and Ministry Meeting Schedule");
  setTexts({ "sheet.title": { ta: "கூட்டம்: {name}" } }); assert.equal(clmTitle("A", "ta"), "கூட்டம்: A"); setTexts(null);
});
test("changing the settings document changes the words at once", () => {
  store.congId = "1"; store.docs = { meta: {} };
  store.set("meta", { texts: { "t.save": { ta: "சரி" } } }); store._timers.forEach((x) => clearTimeout(x));
  assert.equal(t("save"), "சரி"); setTexts(null);
});
test("admins can do everything; others can't reach the settings", () => {
  store.email = "a@x.com"; store.congregation = { ownerEmail: "Own@x.com" };
  store.permissions = { admin: true };
  assert.deepEqual([store.isOwner(), store.isAdmin(), store.canEditKind("av"), store.canEditKind("meta"), store.canReadKind("clm")], [false, true, true, true, true]);
  store.permissions = { clm: { view: true, edit: true } };
  assert.deepEqual([store.isAdmin(), store.canEditKind("clm"), store.canEditKind("publishers"), store.canEditKind("meta"), store.canReadKind("av")], [false, true, true, false, false]);
  store.permissions = {}; store.email = "own@x.com"; assert.equal(store.isAdmin(), true);
});
test("names: each language, with the same Br./Sr.", () => {
  assert.equal(pubLabel({ name: "Br. ஆனந்த்", nameEn: "Br. Anand" }, "en"), "Br. Anand");
  assert.equal(pubLabel({ name: "Br. ஜெயந்த்", nameEn: "Jeyant" }, "en"), "Br. Jeyant");
  assert.equal(pubLabel({ name: "Br. ஜெயந்த்", nameEn: "" }, "en"), "Br. ஜெயந்த்");
  assert.equal(pubLabel({ name: "ஆனந்த்", nameEn: "Anand" }, "en"), "Anand");
  const pubs = [{ id: "1", name: "Br. ஆனந்த்", nameEn: "Br. Anand" }, { id: "2", name: "Br. ஜெயந்த்", nameEn: "Jeyant" }];
  assert.equal(resolveMemberPubId({ nameEn: "anand" }, pubs), "1"); assert.equal(resolveMemberPubId({ nameEn: "Br. Jeyant" }, pubs), "2");
});
