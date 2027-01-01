// Reading the Meeting Workbook. The pages here are made up; only their shape is real.
import "./_env.mjs";
import test from "node:test";
import assert from "node:assert/strict";
const W = await import("../js/features/workbook.js");
const { api, ApiError } = await import("../js/api.js");

const part = (n, title, min, rest = "") => `<h3 class="x"><strong>${n}. ${title}</strong></h3>\n<p>(${min} நிமி.) ${rest}</p>`;
const page = (h1, { apply = 2, living = 2 } = {}) => `<h1 id="p1"><strong>${h1}</strong></h1><h2><strong>எசே 1-2</strong></h2><p>பாட்டு 1; (1 நிமி.)</p>
<div class="dc-icon--gem"></div><h2>A</h2>${part(1, "“முதல் பேச்சு”", 10)}${part(2, "புதையல்களைத் தோண்டி எடுங்கள்", 10)}${part(3, "பைபிள் வாசிப்பு", 4, 'எசே 1:1-9 (<a href="#">th</a> படிப்பு 2)')}
<div class="dc-icon--wheat"></div><h2>B</h2>${["பேச ஆரம்பிப்பது", "மறுபடியும் சந்திப்பது", "நீங்கள் என்ன சொல்வீர்கள்?"].slice(0, apply).map((t, i) => part(4 + i, t, 3 + i, "வீட்டுக்கு வீடு ஊழியம். நீண்ட விளக்கம் இங்கே வரும். (lmd பாடம் 1 குறிப்பு 3)")).join("")}
<div class="dc-icon--sheep"></div><h2>C</h2><h3>பாட்டு 2</h3>${living > 1 ? part(7, "சபைத் தேவைகள்", 15) : ""}${part(8, "சபை பைபிள் படிப்பு", 30)}<h3>முடிவான குறிப்புகள் (3 நிமி.)</h3>`;

test("week headings in both languages, across months and years", () => {
  const at = (h, i) => W.weekStart(h, i);
  assert.equal(at("ஜனவரி 4-10", "202701"), "2027-01-04");
  assert.equal(at("JANUARY 4-10", "202701"), "2027-01-04");
  assert.equal(at("மார்ச் 29–ஏப்ரல் 4", "202703"), "2027-03-29");
  assert.equal(at("டிசம்பர் 28, 2026–ஜனவரி 3, 2027", "202611"), "2026-12-28");
  assert.equal(at("டிசம்பர் 29–ஜனவரி 4", "202601"), "2025-12-29");
  assert.equal(at("2027 நினைவு நாள் பைபிள் வாசிப்பு", "202703"), null);
  assert.equal(at("ஜனவரி 5-11", "202701"), null, "not a Monday in that year");
});
test("a date looks in its Monday's month first, then the month before", () => {
  assert.deepEqual(W.issuesFor("2027-02-03"), ["202702", "202701"]);
  assert.deepEqual(W.issuesFor("2027-01-02"), ["202612", "202611"]);
  assert.deepEqual(W.issuesFor("2027-01-06"), ["202701", "202612"]);
});
test("a week page: parts, minutes, types, short notes", () => {
  const w = W.readWeek(page("ஜனவரி 4-10", { apply: 3 }), "202701");
  assert.deepEqual(w.treasures.map((p) => [p.kind, p.min]), [["talk", 10], ["gems", 10], ["reading", 4]]);
  assert.equal(w.treasures[2].info, "எசே 1:1-9 (th படிப்பு 2)");
  assert.deepEqual(w.apply.map((p) => [p.type, p.min]), [["SC", 3], ["FU", 4], [null, 5]]);
  assert.equal(w.apply[0].info, "வீட்டுக்கு வீடு ஊழியம் · lmd பாடம் 1 குறிப்பு 3");
  assert.deepEqual(w.living.map((p) => [p.title, p.min, p.cbs]), [["சபைத் தேவைகள்", 15, false], ["சபை பைபிள் படிப்பு", 30, true]]);
  assert.equal(W.readWeek("<h1>2027 நினைவு நாள்</h1>", "202703"), null);
});
const hit = (o) => ({ program: W.readWeek(page("ஜனவரி 4-10", o), "202701"), image: "data:image/jpeg;base64,AA" });
test("a new week has everything but names", () => {
  const w = W.newWeek("w1", "2027-01-06", hit());
  assert.equal(w.image, "data:image/jpeg;base64,AA");
  assert.equal(w.sections.apply[0].title, "பேச ஆரம்பிப்பது");
  assert.equal(w.sections.living[1].reader, true);
  assert.equal(JSON.stringify(w).includes("assignee"), false);
});
test("completing a week never changes names, titles or minutes already there", () => {
  const week = { id: "w", date: "2027-01-06", chairman: "p1", image: "https://wol.jw.org/x/thumbnail", tint: "#eee", sections: {
    treasures: [{ min: 8, assignee: "p2" }, { min: 10, title: "சொந்த தலைப்பு", assignee: "p3" }, { min: 4, assignee: "p4", nd: [{ id: "p9", slot: "assignee" }] }],
    apply: [{ min: 3, type: "MD", assignee: "p5", assistant: "p6" }, { min: 4, type: null, assignee: "p7" }],
    living: [{ min: 5, title: "உள்ளூர் அறிவிப்பு", assignee: "p8" }] } };
  const copy = JSON.stringify(week), full = W.completeWeek(week, hit());
  assert.equal(JSON.stringify(week), copy, "the original is untouched");
  assert.deepEqual([full.chairman, full.tint, full.image], ["p1", "#eee", "data:image/jpeg;base64,AA"]);
  assert.deepEqual(full.sections.treasures.map((p) => [p.min, p.title, p.assignee]), [[8, "“முதல் பேச்சு”", "p2"], [10, "சொந்த தலைப்பு", "p3"], [4, "பைபிள் வாசிப்பு", "p4"]]);
  assert.deepEqual(full.sections.treasures[2].nd, [{ id: "p9", slot: "assignee" }]);
  assert.deepEqual(full.sections.apply.map((p) => p.type), ["MD", "FU"]);
  assert.deepEqual(full.sections.living, week.sections.living, "a section changed on purpose is left alone");
  assert.equal(W.completeWeek(full, hit()), null, "nothing left to add the second time");
});
test("fetching: two-month issues, the Memorial week, not out yet, Tamil then English, server down", async () => {
  const asked = [];
  const files = { "202701TL": [page("ஜனவரி 4-10"), page("பிப்ரவரி 1-7")], "202703TL": [page("மார்ச் 15-21"), page("மார்ச் 29–ஏப்ரல் 4")], "202705E": [page("MAY 3-9")] };
  api.workbook = async (i, l) => { asked.push(i + l); if (i === "202709") throw new ApiError("x", 502); const f = files[i + l]; if (!f) throw new ApiError("no", 404); return { weeks: f.map((html) => ({ html, image: null })) }; };
  const { found, missing } = await W.programmesFor(["2027-01-06", "2027-02-03", "2027-03-24", "2027-03-31", "2027-05-05", "2027-07-07"]);
  assert.deepEqual([...found.keys()], ["2027-01-06", "2027-02-03", "2027-03-31", "2027-05-05"]);
  assert.deepEqual(missing, ["2027-07-07"]);
  assert.equal(asked.filter((a) => a === "202701TL").length, 1, "each issue is asked for once");
  await assert.rejects(W.programmesFor(["2027-09-08"]), (e) => e.status === 502);
});
test("saved weeks are never added twice", () => assert.deepEqual(W.pendingWeekDates(["2027-01-06"], ["2027-01-13", "2027-01-06", "2027-01-13"]), ["2027-01-13"]));
