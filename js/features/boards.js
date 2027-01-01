// ============================================================================
// BOARDS — maps app data + per-congregation preferences (meta.sheet) to the
// printable board templates. Views call these to export monthly PDFs and
// weekly WhatsApp cards; keeping the mapping here makes it unit-testable.
//
// meta.sheet = {
//   theme: "light-1",                              // THEMES key
//   custom: { frame?, wed?, sun?, accents: {} },   // colour overrides
//   cleaningFormat: "parts",       // group | group-incharge | parts | parts-incharge
//   cleaningPartA / cleaningPartB, // custom part labels (Tamil/any text)
//   attendantFormat: "2" | "3",    // hall+entrance (+ video conferencing)
//   tints: [..4 colours],          // CLM sheet day tints
//   guidelines: { av, cleaning, fsm, attendant, weekend },  // shown under boards
// }
// ============================================================================
import { store } from "../store.js";
import { getContentLang } from "../i18n.js";
import { fmtDate } from "../state.js";
import { renderRoleBoard, renderDateBoard, renderBoardCard, resolveTheme } from "./boardTemplate.js";

// Boards are SCHEDULE CONTENT, so they follow the content language (Tamil in
// "mixed" mode even though the app chrome is English) — each builder resolves
// its OWN kind through contentLangFor so one schedule can override another.
//
// Per-schedule content-language override: meta.sheet.langOverrides = { clm:
// "ta"|"en", weekend: …, av/cleaning/fsm/attendant: … }. Missing/"" → inherit
// the app-wide content language. Views + exports resolve THEIR kind through
// this so one schedule can print Tamil while another prints English.
export function contentLangFor(kind) {
  const o = (sheetPrefs().langOverrides || {})[kind];
  return o === "ta" || o === "en" ? o : getContentLang();
}

// Congregation display name per language. The backend holds ONE canonical name
// (whatever it was created with, typically English); meta.congNames = { ta, en }
// adds per-language variants so both the chrome and the printed sheets can name
// the congregation in the reader's language. Falls back across languages and
// then to the backend name, so a half-filled setting never renders blank.
export function congLabel(lang = getContentLang()) {
  const names = (store.get("meta") || {}).congNames || {};
  const preferred = lang === "ta" ? names.ta || names.en : names.en || names.ta;
  return preferred || (store.congregation || {}).name || "";
}

// The weekday the congregation actually meets midweek, read off its saved weeks
// (needs 3+). Used only until the day is set explicitly in Settings.
function usualMidweekDay() {
  const n = {};
  for (const w of store.get("clm") || []) if (w.date) { const d = new Date(w.date + "T00:00:00").getDay(); n[d] = (n[d] || 0) + 1; }
  const top = Object.entries(n).sort((a, b) => b[1] - a[1])[0];
  return top && top[1] >= 3 ? Number(top[0]) : 4;
}

export const sheetPrefs = () => ({
  theme: "light-1", cleaningFormat: "parts", attendantFormat: "2",
  midweekDay: usualMidweekDay(), weekendDay: 0, fsmDay: 6, // meeting weekdays (0=Sun..6=Sat; default Thu)
  weekendExportMonths: 3, // public-talk board span: 1 | 2 | 3 months
  ...((store.get("meta") || {}).sheet || {}),
});
export function boardTheme(prefs = sheetPrefs()) {
  const base = resolveTheme(prefs.theme);
  const c = prefs.custom || {};
  return { ...base, ...c, accents: { ...base.accents, ...(c.accents || {}) } };
}

// ---- shared helpers ---------------------------------------------------------
// Raw publisher name (no prefix) in the requested language: English UI prefers
// nameEn (falls back to name), Tamil UI prefers name (falls back to nameEn).
export function pubLabel(p, lang = getContentLang()) {
  if (!p) return "";
  return (lang === "en" ? (p.nameEn || p.name) : (p.name || p.nameEn)) || "";
}
// Group name in the requested language, same nameEn/name preference.
export function groupLabel(g, lang = getContentLang()) {
  if (!g) return "";
  return (lang === "en" ? (g.nameEn || g.name) : (g.name || g.nameEn)) || "";
}
export function displayName(idOrText, pubs = store.get("publishers"), lang = getContentLang()) {
  if (!idOrText) return "";
  const p = pubs.find((x) => x.id === idOrText);
  if (!p) return String(idOrText); // free text (e.g. visiting speaker)
  const raw = pubLabel(p, lang);
  if (/^(Br|Sr)\./.test(raw)) return raw;
  return `${p.gender === "sister" ? "Sr." : "Br."} ${raw}`;
}
const groupName = (id, lng = getContentLang()) => { const g = store.get("groups").find((x) => x.id === id); return g ? groupLabel(g, lng) : (id || ""); };
const shortDate = (iso, lng = getContentLang()) => fmtDate(iso, lng).replace(/,\s*\d{4}$/, "");
const dateObj = (iso, lng = getContentLang()) => ({ label: shortDate(iso, lng), iso });
const fullDate = (iso, lng = getContentLang()) => ({ label: fmtDate(iso, lng), iso });
const guideline = (prefs, kind) => ((prefs.guidelines || {})[kind] || "").trim() || undefined;

// ---- per-kind field definitions (drive BOTH the view editors and the boards) --
// Labels default to the content language (so tables/boards render Tamil in mixed
// mode). The editor modal passes the UI language so its field labels stay chrome.
export function kindFields(kind, prefs = sheetPrefs(), fieldLang = getContentLang()) {
  const L = (ta, en) => (fieldLang === "ta" ? ta : en);
  switch (kind) {
    case "av": return [
      { key: "mixer", icon: "mixer", label: L("ஆடியோ மிக்சர்", "Audio Mixer"), type: "person", role: "av.mixer" },
      { key: "media", icon: "media", label: L("மீடியா & Zoom", "Media & Zoom"), type: "person", role: "av.media" },
      { key: "micLeft", icon: "mic", label: L("மைக் - இடது / மேடை", "Mic - Left / Stage"), type: "person", role: "av.mic" },
      { key: "micRight", icon: "mic", label: L("மைக் - வலது", "Mic - Right"), type: "person", role: "av.mic" },
    ];
    case "cleaning": {
      const f = prefs.cleaningFormat;
      const partA = prefs.cleaningPartA || L("பெருக்குதல் & கழிவறை", "Brooming & Toilet");
      const partB = prefs.cleaningPartB || L("துடைத்தல் & மேடை", "Mopping & Stage");
      const rows = f === "group" || f === "group-incharge"
        ? [{ key: "partA", icon: "sparkle", label: L("குழு", "Group"), type: "group" }]
        : [{ key: "partA", icon: "broom", label: partA, type: "group" },
           { key: "partB", icon: "droplet", label: partB, type: "group" }];
      if (f.endsWith("incharge")) rows.push({ key: "incharge", icon: "chair", label: L("பொறுப்பாளர்", "In-charge"), type: "person", role: "cleaning.incharge" });
      return rows;
    }
    case "attendant": {
      const rows = [
        { key: "hall", icon: "users", label: L("மண்டபம்", "Hall"), type: "person", role: "attendant.attendant" },
        { key: "entrance", icon: "door", label: L("நுழைவாயில்", "Entrance"), type: "person", role: "attendant.attendant" },
      ];
      if (prefs.attendantFormat === "3") rows.push({ key: "video", icon: "video", label: L("வீடியோ கான்ஃபரன்ஸ்", "Video Conferencing"), type: "person", role: "attendant.attendant" });
      return rows;
    }
    case "fsm": return [
      { key: "time", icon: "clock", label: L("நேரம்", "Time"), type: "text" },
      { key: "loc", icon: "pin", label: L("கூட்ட இடம்", "Meeting Location"), type: "text" },
      { key: "zoom", icon: "video", label: "Zoom", type: "check" },
      { key: "field", icon: "home", label: L("வெளி ஊழியப் பகுதி", "Field Territory"), type: "text" },
      { key: "conductor", icon: "chair", label: L("நடத்துபவர்", "Conductor"), type: "person", role: "fsm.conductor" },
    ];
  }
  return [];
}
// ---- per-kind meeting weekdays (drive the ghost rows in the app views) ------
// Which weekday(s) a kind meets on; DOM-free so it stays unit-testable.
export function kindMeetingDays(kind, prefs = sheetPrefs()) {
  const mid = prefs.midweekDay ?? 4, wkd = prefs.weekendDay ?? 0;
  return { clm: [mid], weekend: [wkd], av: [mid, wkd], cleaning: [wkd], attendant: [wkd], fsm: [prefs.fsmDay ?? 6] }[kind] || [];
}

export const kindMeta = (kind, lng = getContentLang()) => {
  const Lk = (ta, en) => (lng === "ta" ? ta : en);
  return {
    av: { icon: "speaker", title: Lk("ஒலி / ஒளி அமைப்பு", "Audio / Video") },
    cleaning: { icon: "sparkle", title: Lk("சுத்தம் செய்தல்", "Cleaning") },
    attendant: { icon: "users", title: Lk("வரவேற்பாளர்", "Attendants") },
    fsm: { icon: "home", title: Lk("வெளி ஊழியக் கூட்டம்", "Field service meeting") },
    weekend: { icon: "tower", title: Lk("வார இறுதி கூட்டம்", "Weekend meeting") },
  }[kind];
};

const fieldValue = (kind, rec, f, lng = getContentLang()) => {
  if (f.type === "person") return displayName(rec[f.key], undefined, lng);
  if (f.type === "group") return groupName(rec[f.key], lng);
  if (f.type === "check") return rec[f.key] ? "Zoom" : "";
  return rec[f.key] || "";
};

// ---- monthly boards ---------------------------------------------------------
// AV / Cleaning / Attendants → roles left, dates top.
export function roleBoardHtml(kind, records, { congName, month } = {}) {
  const prefs = sheetPrefs();
  const clang = contentLangFor(kind); // this schedule's content language
  const meta = kindMeta(kind, clang);
  const dateField = kind === "cleaning" ? "weekOf" : "date";
  const recs = [...records].sort((a, b) => (a[dateField] || "").localeCompare(b[dateField] || ""));
  const fields = kindFields(kind, prefs, clang).filter((f) => f.type !== "check");
  return renderRoleBoard({
    kind, theme: boardTheme(prefs), lang: clang,
    title: meta.title, icon: meta.icon,
    congName, month,
    dates: recs.map((r) => dateObj(r[dateField], clang)),
    rows: fields.map((f) => ({ icon: f.icon, label: f.label, cells: recs.map((r) => fieldValue(kind, r, f, clang)) })),
    notes: prefs.notes?.[kind], guideline: guideline(prefs, kind),
  });
}

// FSM → dates left, role columns top.
export function fsmBoardHtml(records, { congName, month } = {}) {
  const prefs = sheetPrefs();
  const clang = contentLangFor("fsm");
  const Lc = (ta, en) => (clang === "ta" ? ta : en);
  const meta = kindMeta("fsm", clang);
  const recs = [...records].sort((a, b) => (a.date || "").localeCompare(b.date || ""));
  return renderDateBoard({
    kind: "fsm", theme: boardTheme(prefs), lang: clang,
    title: meta.title, icon: meta.icon, congName, month, dateWidth: 112,
    columns: [
      { key: "time", icon: "clock", label: Lc("நேரம்", "Time"), width: 140 },
      { key: "loc", icon: "pin", label: Lc("கூட்ட இடம்", "Meeting Location"), align: "left" },
      { key: "field", icon: "home", label: Lc("வெளி ஊழியப் பகுதி", "Field Territory"), align: "left" },
      { key: "conductor", icon: "chair", label: Lc("நடத்துபவர்", "Conductor"), width: 180 },
    ],
    rows: recs.map((r) => ({ date: dateObj(r.date, clang), cells: {
      time: r.time || "", loc: { text: r.loc || "", hint: r.zoom ? "+ Zoom" : "" },
      field: r.field || "", conductor: displayName(r.conductor, undefined, clang),
    } })),
    guideline: guideline(prefs, "fsm"),
  });
}

// Weekend → dates left, role columns top. A4 LANDSCAPE by default (per user
// request — use the page width so names rarely wrap): the public-talk column
// stays flexible + widest; the four person columns are fixed at 154px, whose
// 134px content fits the widest single-word Tamil name ("Br. ஜெயக்குமார்" =
// 117px at 13px Noto Sans Tamil, measured) AND the common name+initial pattern
// ("Br. ஜெயக்குமார் ர." = 133px) on one line. landscape:false keeps the older
// narrow portrait/compact variant.
export function weekendBoardHtml(records, { congName, month, notes, landscape = true } = {}) {
  const prefs = sheetPrefs();
  const clang = contentLangFor("weekend");
  const Lc = (ta, en) => (clang === "ta" ? ta : en);
  const meta = kindMeta("weekend", clang);
  const recs = [...records].sort((a, b) => (a.date || "").localeCompare(b.date || ""));
  // a full quarter gives the talk titles more room so they take fewer lines
  const personW = landscape ? (recs.length > 9 ? 138 : 154) : 114;
  return renderDateBoard({
    kind: "weekend", theme: boardTheme(prefs), lang: clang,
    title: meta.title, icon: meta.icon, congName, month,
    orientation: landscape ? "landscape" : "portrait", compact: !landscape,
    // 126px fits the widest Tamil short date ("செப்டம்பர் 28" = 102px at 14px)
    // after the 22px .dl indent, so date labels never wrap either
    dateWidth: landscape ? (recs.length > 9 ? 118 : 126) : 72,
    columns: [
      { key: "chair", icon: "chair", label: Lc("சேர்மன்", "Chairman"), width: personW },
      { key: "talk", icon: "talk", label: Lc("பொது பேச்சு", "Public Talk"), align: "left" },
      { key: "speaker", icon: "mic", label: Lc("பேச்சாளர்", "Speaker"), width: landscape && recs.length > 9 ? 180 : personW, align: "left" },
      { key: "cond", icon: "book", label: Lc("காவற்கோபுரம்", "Watchtower"), width: personW },
      { key: "reader", icon: "reader", label: Lc("வாசிப்பு", "Reader"), width: personW },
    ],
    rows: recs.filter((w) => !isOff(w)).map((w) => isInfo(w) ? { date: dateObj(w.date, clang), span: w.info } : ({ date: dateObj(w.date, clang), cells: {
      chair: displayName(w.chairman, undefined, clang),
      talk: { no: w.talk?.number ?? null, text: w.talk?.theme || "" },
      speaker: { text: displayName(w.talk?.speaker, undefined, clang), hint: w.talk?.speakerCong || "" },
      cond: displayName(w.wt?.conductor, undefined, clang), reader: displayName(w.wt?.reader, undefined, clang),
    } })),
    notes, guideline: guideline(prefs, "weekend"),
  });
}

// ---- weekly cards (WhatsApp) --------------------------------------------------
export function weeklyCardHtml(kind, rec) {
  const prefs = sheetPrefs();
  const clang = contentLangFor(kind);
  const Lc = (ta, en) => (clang === "ta" ? ta : en);
  const meta = kindMeta(kind, clang);
  const dateField = kind === "cleaning" ? "weekOf" : "date";
  let fields;
  if (kind === "weekend" && isInfo(rec)) {
    fields = [{ value: rec.info, wide: true }];
  } else if (kind === "weekend") {
    fields = [
      { icon: "chair", label: Lc("சேர்மன்", "Chairman"), value: displayName(rec.chairman, undefined, clang) },
      { icon: "talk", label: Lc("பொது பேச்சு", "Public Talk"), value: `${rec.talk?.number ? rec.talk.number + ". " : ""}${rec.talk?.theme || ""}` },
      { icon: "mic", label: Lc("பேச்சாளர்", "Speaker"), value: displayName(rec.talk?.speaker, undefined, clang) + (rec.talk?.speakerCong ? ` (${rec.talk.speakerCong})` : "") },
      { icon: "book", label: Lc("காவற்கோபுரம்", "Watchtower"), value: displayName(rec.wt?.conductor, undefined, clang) },
      { icon: "reader", label: Lc("வாசிப்பு", "Reader"), value: displayName(rec.wt?.reader, undefined, clang) },
    ];
  } else if (kind === "fsm") {
    fields = kindFields("fsm", prefs, clang).filter((f) => f.type !== "check")
      .map((f) => ({ icon: f.icon, label: f.label, value: f.key === "loc" ? (rec.loc || "") + (rec.zoom ? " + Zoom" : "") : fieldValue(kind, rec, f, clang) }));
  } else {
    fields = kindFields(kind, prefs, clang).map((f) => ({ icon: f.icon, label: f.label, value: fieldValue(kind, rec, f, clang) }));
  }
  return renderBoardCard({
    kind, theme: boardTheme(prefs), lang: clang,
    title: meta.title, icon: meta.icon, congName: congLabel(clang),
    date: fullDate(rec[dateField], clang),
    fields: fields.filter((f) => f.value),
    guideline: undefined,
  });
}

// ---- weekend rows that are not an ordinary meeting ---------------------------
// { id, date, info: "Regional convention…" } → a week that only carries a text
// { id, date, off: true }                    → that date's meeting was deleted
// Names filled in before a week became an info week stay on the record, unused.
export const isInfo = (w) => !!w && typeof w.info === "string";
export const isOff = (w) => !!w && w.off === true;
export const weekendRows = (list = store.get("weekend")) => (list || []).filter((w) => !isOff(w));

// ---- progress ---------------------------------------------------------------
// How much of one saved record is filled in, counting only what must be decided
// for that schedule (an optional field such as Zoom never counts as missing).
// "Local Needs" is often printed as the topic alone, so it is complete without a name.
export const isTopicOnly = (part) => !!part && !part.assignee && /local needs|சபை(யின்)?த?்? ?தேவை/i.test(part.title || "");

export function recordProgress(kind, rec, prefs = sheetPrefs()) {
  let slots;
  if (kind === "clm") {
    slots = [rec.chairman, rec.openingPrayer, rec.closingPrayer];
    const s = rec.sections || {};
    for (const p of [...(s.treasures || []), ...(s.apply || [])]) slots.push(p.assignee);
    for (const p of s.living || []) {
      slots.push(p.assignee || isTopicOnly(p));
      if (p.cbs || p.reader === true || typeof p.reader === "string") slots.push(typeof p.reader === "string" ? p.reader : null);
    }
  } else if (kind === "weekend" && isInfo(rec)) {
    slots = [rec.info || true];
  } else if (kind === "weekend") {
    slots = [rec.talk?.theme, rec.talk?.speaker, rec.chairman, rec.wt?.conductor, rec.wt?.reader];
  } else {
    slots = kindFields(kind, prefs).filter((f) => f.type !== "check").map((f) => rec[f.key]);
  }
  return { filled: slots.filter(Boolean).length, total: slots.length };
}
// Every meeting date a schedule expects in a month, each with its record (or
// null) and a state: done | part | empty. Extra saved dates are included.
export function monthStatus(kind, dates, records) {
  const field = kind === "cleaning" ? "weekOf" : "date";
  const all = [...new Set([...dates, ...records.map((r) => r[field]).filter(Boolean)])].sort();
  return all.map((date) => {
    const rec = records.find((r) => r[field] === date) || null;
    if (!rec) return { date, rec, state: "empty", filled: 0, total: 0 };
    const p = recordProgress(kind, rec);
    return { date, rec, ...p, state: p.filled >= p.total ? "done" : "part" };
  });
}
