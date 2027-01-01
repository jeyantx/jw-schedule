// ============================================================================
// WORD PICTURES — what the Wording screen shows: each printed sheet, and each screen
// of the app with its pop-ups, drawn by the very code that prints or shows them, from
// a few example people and dates. Nothing here is saved.
//
// A place = { id, area, title, pictures: [{ title, width, sheet?|draw? }], more? }
//   sheet() → the html that would be printed;  draw() → an element
//   more: words that only come up at some moment, each with where that is
// ============================================================================
import { store } from "../store.js";
import { api } from "../api.js";
import { getLang, t, word, withMarks } from "../i18n.js";
import { ROLES } from "../config.js";
import { el, grabLayers, confirmDialog, combo } from "../ui.js";
import { S, firstOfMonth, monthName, todayIso } from "../state.js";
import { scheduleHtml, sheetPrefs, congLabel, pubLabel, printPrefs, avParts, avSlot, kindMeetingDays } from "../features/boards.js";
import { PRINTABLE } from "../features/boardTemplate.js";
import { buildClmHtml } from "../features/clmSheet.js";
import { renderDashboard } from "./dashboard.js";
import { renderClm } from "./clm.js";
import { renderWeekend } from "./weekend.js";
import { makeRoster } from "./roster.js";
import { renderPublishers, openProfile, openEdit } from "./publishers.js";
import { renderGroups } from "./groups.js";
import { renderPortions } from "./portions.js";
import { renderAccess } from "./access.js";
import { renderSettings } from "./settings.js";
import { openHelper } from "./helper.js";

/* ---- example people, weeks and dates ------------------------------------- */
const PEOPLE = [["x1", "brother", "ஆனந்த்", "Anand"], ["x2", "brother", "டேவிட்", "David"], ["x3", "brother", "சாமுவேல்", "Samuel"], ["x4", "brother", "பீட்டர்", "Peter"],
  ["y1", "sister", "மேரி", "Mary"], ["y2", "sister", "ரூத்", "Ruth"], ["y3", "sister", "லீலா", "Leela"]];
// The date of that weekday (0 = Sunday) in this week, which runs Monday to Sunday.
function dayOfWeek(day, weeks = 0) {
  const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + ((day + 6) % 7) + weeks * 7); return todayIso(d);
}
function sample() {
  const ta = getLang() === "ta", meta = store.get("meta") || {};
  const mid = kindMeetingDays("clm")[0], end = kindMeetingDays("weekend")[0], out = kindMeetingDays("fsm")[0];
  const all = ROLES.map((r) => r.key);
  const publishers = PEOPLE.map(([id, gender, ta_, en]) => ({ id, gender, name: `${gender === "sister" ? "Sr." : "Br."} ${ta_}`, nameEn: `${gender === "sister" ? "Sr." : "Br."} ${en}`,
    groupId: id === "x4" || id === "y3" ? "" : "g", roles: gender === "sister" ? ["clm.student"] : all, baptized: true, active: true, ...(id === "y2" ? { exempt: true } : {}) }));
  publishers.push({ id: "z", gender: "brother", name: "Br. தாமஸ்", nameEn: "Br. Thomas", roles: ["clm.student"], active: false });
  const part = (min, assignee, x = {}) => ({ min, assignee, ...x });
  const week = (id, date, x = {}) => ({ id, date, chairman: "x1", openingPrayer: "x2", closingPrayer: "x3", ...x, sections: {
    treasures: [part(10, "x2"), part(10, "x3"), part(4, "x4")],
    apply: [part(3, "y1", { type: "SC", assistant: "y2" }), part(4, "y2", { type: "FU", assistant: "y1" }), part(5, "y3", { type: "MD", assistant: "y1" }), ...(x.extra || [])],
    living: [part(15, "x4", { title: ta ? "சபைத் தேவைகள்" : "Local needs" }), part(30, "x1", { cbs: true, reader: "x4" })] } });
  const open = week("w2", dayOfWeek(mid, 1), { chairman: null, extra: [part(4, null, { type: "EB" }), part(5, "x4", { type: "T" }), part(5, "x2", { type: "D" })] });
  open.sections.treasures[2] = part(4, "x3", { nd: [{ id: "x4", slot: "assignee" }] });
  open.sections.apply[0].vol = { assignee: true };
  const meeting = (date) => ({ id: `e${date}`, date, chairman: "x1", talk: { number: 12, theme: ta ? "பேச்சின் தலைப்பு" : "Title of the talk", speaker: "x2", speakerCong: "" }, wt: { conductor: "x3", reader: "x4" } });
  const names = ["x1", "x2", "x3", "x4"], av = (date, k) => Object.assign({ id: `a${date}`, date }, ...avParts().flatMap((p, i) => Array.from({ length: p.n }, (_, n) => ({ [avSlot(p.key, n)]: names[(i + n + k) % 4] }))));
  const w1 = dayOfWeek(end), w2 = dayOfWeek(end, 1);
  return {
    publishers, groups: [{ id: "g", name: "நகர்", nameEn: "Town", overseerId: "x1", assistantId: "x2" }],
    clm: [week("w1", dayOfWeek(mid)), open], weekend: [meeting(w1), meeting(w2)], av: [av(dayOfWeek(mid), 0), av(w1, 1)],
    cleaning: [w1, w2].map((d) => ({ id: d, weekOf: d, partA: "g", partB: "g", incharge: "x1" })),
    fsm: [0, 1].map((k) => ({ id: `f${k}`, date: dayOfWeek(out, k), time: "9:30", loc: ta ? "ராஜ்ய மன்றம்" : "Kingdom Hall", field: ta ? "நகர்" : "Town", conductor: names[k], zoom: !k })),
    attendant: [w1, w2].map((d, k) => ({ id: d, date: d, hall: names[k], entrance: names[k + 1], video: names[k + 2] })),
    meta: { ...meta, sheet: { ...(meta.sheet || {}), langOverrides: {}, clmNotes: [ta ? "உங்கள் குறிப்பு இங்கே" : "Your note here"] } },
  };
}
// The member list comes from the server; an example answers at once.
const members = () => [{ email: store.congregation?.ownerEmail || "owner@example.com", nameEn: "Anand", permissions: {} }, { email: "admin@example.com", nameEn: "David", permissions: { admin: true } },
  { email: "member@example.com", nameEn: "Mary", permissions: { clm: { view: true, edit: true }, weekend: { view: true } } }];

// Runs fn on the example data, in `lang`, with the texts as typed so far.
function pretend(lang, texts, fn) {
  const was = { docs: store.docs, month: S.month, list: api.listAccess };
  try {
    return withMarks({ lang, texts }, () => {
      store.docs = { ...was.docs, ...sample() }; S.month = firstOfMonth(new Date(`${store.docs.clm[1].date}T00:00:00`));
      store.set = () => {};      // whatever a picture presses, nothing is ever saved
      api.listAccess = () => ({ then: (ok) => { ok(members()); return { catch() {} }; } });
      return fn();
    });
  } finally { delete store.set; store.docs = was.docs; S.month = was.month; api.listAccess = was.list; }
}

/* ---- drawing ------------------------------------------------------------- */
// A copy that does nothing when touched, with what was typed or chosen kept.
function still(node) {
  const c = node.cloneNode(true), from = node.querySelectorAll("select"), to = c.querySelectorAll("select");
  from.forEach((s, i) => { to[i].selectedIndex = s.selectedIndex; });
  [c, ...c.querySelectorAll("*")].forEach((e) => { e.removeAttribute("id"); e.removeAttribute("data-route"); e.removeAttribute("data-fk"); if (e.matches("a, button, input, select, textarea, [tabindex]")) e.tabIndex = -1; if (e.tagName === "A") e.removeAttribute("href"); });
  return c;
}
// → { html, ids } for a sheet, { node, ids } for a screen
export function drawPicture(pic, lang, texts) {
  if (pic.sheet) { const { out, ids } = pretend(lang, texts, pic.sheet); return { html: out, ids }; }
  const { out, ids } = pretend(lang, texts, () => still(pic.draw()));
  return { node: out, ids };
}
const press = (view, sel, n = 0) => grabLayers(() => view.querySelectorAll(sel)[n].click())[0];
const layer = (fn) => grabLayers(fn)[0];
// The month of a schedule's second example date, drawn; and the menu of that date's row.
const inItsMonth = (kind, render) => { S.month = firstOfMonth(new Date(`${store.get(kind)[1].date}T00:00:00`)); return render(); };
const rowMenu = (kind, render, has) => grabLayers(() => [...inItsMonth(kind, render).querySelectorAll("tbody tr")].filter((r) => r.textContent.includes(has)).at(-1).querySelector(".acol button").click())[0];
const weekendMenu = () => rowMenu("weekend", renderWeekend, "12."), serviceMenu = () => rowMenu("fsm", makeRoster("fsm"), "9:30");

/* ---- the places ---------------------------------------------------------- */
const sheetOf = (kind) => () => {
  const page = "portrait", recs = store.get(kind);
  return scheduleHtml(kind, kind === "weekend" ? [recs[0], { id: "i", date: recs[1].date, info: word("weekend.regional") }] : recs, { congName: congLabel(), month: monthName(S.month, getLang()), look: printPrefs(kind).look, page });
};
const CARDS = ["அச்சிடும் வடிவம் “அட்டைகள்” ஆக இருந்தால்", "When its printed form is “Cards”"];
const board = (kind, more) => ({ id: kind, area: kind, group: "print", title: null, pictures: [{ width: PRINTABLE.portrait + 20, sheet: sheetOf(kind) }], more: { "print.title": CARDS, ...more } });
function partPopup() {
  [...renderClm().querySelectorAll("button.no")].find((b) => b.textContent === "4").click();
  const pop = document.querySelector(".part-pop"); pop.remove(); return pop;
}
// The list that opens while choosing a name, as it looks after `typed`.
function nameList(options, value, typed, allowFree = false) {
  const c = combo({ options, value, allowFree, freeOnBlur: false }), input = c.firstChild, host = el("div", { style: { position: "fixed", left: "-9999px" } }, c);
  document.body.append(host); input.value = typed; input.dispatchEvent(new Event("input"));
  const list = [...document.querySelectorAll("body > .combo-menu")].at(-1); list.remove(); host.remove();
  return el("div", { class: "pic-list" }, c, el("div", { class: "combo-menu" }, [...list.childNodes]));
}
const toastLike = (...x) => el("div", { class: "toast" }, x);

export const PLACES = [
  { id: "clm", area: "clm", group: "print", title: null, pictures: [{ width: 1060, sheet: () => buildClmHtml(store.get("clm").map((w) => ({ ...w, chairman: w.chairman || "x3" })), { congName: congLabel(), month: S.month, lang: getLang(), pubs: store.get("publishers"), notes: store.get("meta").sheet.clmNotes, tints: sheetPrefs().tints, icons: { treasures: "assets/clm/treasures.jpg", ministry: "assets/clm/ministry.jpg", living: "assets/clm/living.jpg" } }) }] },
  board("weekend", { "weekend.conductor": CARDS }), board("av"),
  board("cleaning", { "cleaning.group": ["அமைப்புகளில் சுத்தம் “ஒரு குழு” என இருந்தால்", "When Settings has Cleaning as “One group”"], "cleaning.incharge": ["அமைப்புகளில் சுத்தத்திற்கு “பொறுப்பாளர்” இருந்தால்", "When Settings has Cleaning with “in-charge”"],
    "cleaning.partA": ["அமைப்புகளில் சுத்தம் “இரண்டு வேலைகள்” என இருந்தால்", "When Settings has Cleaning as “Two jobs”"], "cleaning.partB": ["அமைப்புகளில் சுத்தம் “இரண்டு வேலைகள்” என இருந்தால்", "When Settings has Cleaning as “Two jobs”"] }),
  board("fsm"),
  board("attendant", { "attendant.video": ["அமைப்புகளில் வரவேற்பாளர்களுக்கு “வீடியோ” இருந்தால்", "When Settings has Attendants with “video”"] }),

  { id: "menu", area: "more", group: "app", title: ["மெனு", "Menu"], pictures: [
    { title: ["பக்கத்தில் உள்ள மெனு", "The menu at the side"], width: 300, draw: () => S.drawMenu() },
    { title: ["மேலே வலது மூலையில் உள்ள எழுத்தைத் தொட்டால்", "Touching the round letter at the top right"], width: 250, draw: () => S.drawUserMenu() }],
    more: { "t.createCong": ["சபையின் பெயரைத் தொட்டால் வரும் மெனுவில்", "In the menu under the congregation's name"], "t.theme": ["மேலே ☀ பொத்தானின் மேல் சுட்டியை வைத்தால்", "Pointing at the ☀ button at the top"], "t.expand": ["சுருக்கிய மெனுவின் அம்புக்குறியின் மேல் சுட்டியை வைத்தால்", "Pointing at the arrow of the collapsed menu"] } },
  { id: "dashboard", area: "dashboard", group: "app", title: null, pictures: [{ width: 820, draw: renderDashboard }], more: { "t.today": ["இன்று ஒரு கூட்டம் இருந்தால், அதன் தேதிக்குப் பதிலாக", "In place of the date, when there is a meeting today"], "role.clm.discussion": ["“உங்கள் நியமனங்கள்” பகுதியில், கலந்தாலோசிப்பு உங்களுக்கு இருந்தால்", "Under your own assignments, when you have a discussion"] } },
  { id: "clm-app", area: "clm", group: "app", title: null, pictures: [
    { width: 760, draw: renderClm },
    { title: ["ஒரு பகுதியின் எண்ணைத் தொட்டால்", "Touching a part's number"], width: 340, draw: partPopup },
    { title: ["“மேலும்” (⋯) மெனு", "The “More” (⋯) menu"], width: 300, draw: () => press(renderClm(), ".toolbar .btn-icon") },
    { title: ["“உதவி” பொத்தானைத் தொட்டால்", "The “Helper” button"], width: 600, draw: () => layer(() => openHelper({ key: "chairman" })) },
    { title: ["ஒரு மாணவரின் பெயரைத் தொட்டால்", "Touching a student's name"], width: 560, draw: () => press(renderClm(), ".apply .who .cell") },
    { title: ["பெயரைத் தேர்ந்தெடுக்கும்போது திறக்கும் பட்டியல்", "The list that opens while choosing a name"], width: 420, draw: () => { const p = store.get("publishers"), o = (i, meta) => ({ value: p[i].id, label: pubLabel(p[i], getLang()), meta });
      return el("div", { class: "pic-stack" }, nameList([o(0, ""), o(1, t("neverYet")), o(2, t("notMarked"))], "x1", ""), nameList([o(0)], null, "…", true), nameList([o(0)], null, "…")); } }],
    more: { "t.isVolunteer": ["ஒருவரை மாற்றும்போது, புதிய பெயரைத் தேர்ந்தெடுத்ததும்", "While switching a student, once the new name is chosen"], "t.viewOnlyNote": ["பார்க்க மட்டும் அனுமதி உள்ளவருக்கு, மேலே", "At the top, for someone who may only look"],
      "t.lastAssigned": ["பெயர் பட்டியலில் தேதியின் மேல் சுட்டியை வைத்தால்", "In the name list, pointing at the date"], "t.count": ["பெயர் பட்டியலில் தேதியின் மேல் சுட்டியை வைத்தால்", "In the name list, pointing at the date"] } },
  { id: "weekend-app", area: "weekend", group: "app", title: null, pictures: [
    { width: 880, draw: () => inItsMonth("weekend", renderWeekend) },
    { title: ["ஒரு வரியின் மெனு (⋯)", "A row's menu (⋯)"], width: 320, draw: weekendMenu },
    { title: ["“எல்லா விவரங்களும்” படிவம்", "The form with all details"], width: 620, draw: () => layer(() => weekendMenu().querySelectorAll(".menu-item")[1].click()) },
    { title: ["தகவல் வாரம் (மாநாடு…)", "Information week (convention…)"], width: 560, draw: () => layer(() => weekendMenu().querySelectorAll(".menu-item")[2].click()) }] },
  { id: "rows", area: "fsm", group: "app", title: ["ஒலி/ஒளி, சுத்தம், ஊழியம், வரவேற்பாளர்கள்", "A/V, Cleaning, Service, Attendants"], pictures: [
    { title: ["நான்கு பக்கங்களும் இப்படித்தான் இருக்கும்", "All four screens look like this one"], width: 880, draw: () => inItsMonth("fsm", makeRoster("fsm")) },
    { title: ["ஒரு வரியின் மெனு (⋯)", "A row's menu (⋯)"], width: 300, draw: serviceMenu },
    { title: ["“எல்லா விவரங்களும்” படிவம்", "The form with all details"], width: 560, draw: () => layer(() => serviceMenu().querySelectorAll(".menu-item")[1].click()) }],
    more: { "t.add": ["புதிய தேதியைச் சேர்க்கும் படிவத்தின் தலைப்பில்", "In the heading of the form that adds a date"] } },
  { id: "publishers", area: "publishers", group: "app", title: null, pictures: [
    { width: 880, draw: () => { store.docs.publishers = store.docs.publishers.map((p, i) => ({ ...p, roles: p.roles.slice(i % 4, i % 4 + 1).concat(p.gender === "sister" ? p.roles : []).slice(0, 1) })); return renderPublishers(); } },
    { title: ["ஒருவரைத் திருத்தும்போது", "Editing a person"], width: 760, draw: () => layer(() => openEdit(store.get("publishers")[0])) },
    { title: ["ஒருவரின் பெயரைத் தொட்டால்", "Touching a person's name"], width: 760, draw: () => layer(() => openProfile(store.get("publishers")[5], { popup: true })) }],
    more: { "t.removedPerson": ["நீக்கப்பட்ட ஒருவரின் பெயர் இருந்த இடத்தில்", "In place of the name of someone who was deleted"] } },
  { id: "groups", area: "groups", group: "app", title: null, pictures: [
    { width: 760, draw: renderGroups },
    { title: ["ஒரு குழுவின் மெனு (⋯)", "A group's menu (⋯)"], width: 260, draw: () => press(renderGroups(), ".panel-h .btn-icon") }] },
  { id: "portions", area: "portions", group: "app", title: null, pictures: [
    { width: 900, draw: renderPortions },
    { title: ["ஒரு மாதத்தின் கட்டத்தைத் தொட்டால்", "Touching a month's box"], width: 560, draw: () => layer(() => [...renderPortions().querySelectorAll("td.pcell")].find((c) => c.querySelector(".pcode-ND")).click()) }] },
  { id: "access", area: "access", group: "app", title: null, pictures: [
    { width: 760, draw: renderAccess },
    { title: ["ஓர் உறுப்பினரைச் சேர்க்கும்போது", "Adding a member"], width: 560, draw: () => press(renderAccess(), ".btn-primary") }] },
  { id: "settings", area: "settings", group: "app", title: null, pictures: [{ width: 900, draw: renderSettings }] },
  { id: "messages", area: "texts", group: "app", title: ["செய்திகள்", "Messages"], pictures: [
    { title: ["ஒன்றைச் செய்ததும் கீழே தோன்றும் சிறு செய்திகள்", "Short notes at the bottom after you do something"], width: 420, draw: () => el("div", { class: "pic-stack" },
      toastLike(t("saved")), toastLike(`${t("removed")} · …`, el("button", { class: "toast-act" }, t("undo"))), toastLike(`${t("copied")} · …`), toastLike(t("preparing")), toastLike(t("downloaded")), toastLike(t("nothingBefore")), toastLike(t("dateTaken")), toastLike(`${t("name")} — ${t("required")}`)) },
    { title: ["மேலே, சேமிக்கும் நிலை", "At the top, how saving is going"], width: 420, draw: () => el("div", { class: "pic-stack" }, [["saving", "saving"], ["", "saved"], ["offline", "offline"], ["error", "unsaved"]].map(([c, k]) => el("div", { class: `sync ${c}` }, el("i"), el("span", {}, t(k))))) },
    { title: ["எதையாவது நீக்கும் முன்", "Before something is deleted"], width: 560, draw: () => layer(() => confirmDialog("…")) },
    { title: ["சேவையகம் பதிலளிக்காதபோது", "When the server doesn't answer"], width: 460, draw: () => S.drawServerDown() }] },
];
