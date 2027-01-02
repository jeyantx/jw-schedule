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
//   avParts: [{ key, n, ta?, en?, off? }],   // the audio / video parts (see avParts)
//   print: { av: { page: "portrait" | "landscape", look: "cards" | "table" }, … },
//   tints: [..4 colours],          // day tints of the sheets
//   guidelines: { av, cleaning, fsm, attendant, weekend },  // shown under boards
// }
// ============================================================================
import { store } from "../store.js";
import { getContentLang, word, customWord, marked, setPartNames } from "../i18n.js";
import { WORDS } from "../words.js";
import { fmtDate, monthName } from "../state.js";
import { renderRoleBoard, renderDateBoard, renderCards, resolveTheme } from "./boardTemplate.js";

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
// A publisher's name in the requested language, falling back to the other one. When
// only one of the two was typed with "Br."/"Sr.", the other is shown with it too.
const TITLE = /^(Br|Sr)\.\s*/;
export function pubLabel(p, lang = getContentLang()) {
  if (!p) return "";
  const raw = (lang === "en" ? (p.nameEn || p.name) : (p.name || p.nameEn)) || "", other = lang === "en" ? p.name : p.nameEn;
  return raw && !TITLE.test(raw) && TITLE.test(other || "") ? TITLE.exec(other)[0].trim() + " " + raw : raw;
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

// ---- audio / video parts ------------------------------------------------------
// The congregation's own list: meta.sheet.avParts = [{ key, n, ta?, en?, off? }], n
// brothers each. The first brother is saved under the part's key, the next ones
// under key_2, key_3… so changing the number never loses anyone.
export const AV_MAX = 6;
const AV_USUAL = ["mixer", "media", "micLeft", "micRight"].map((key) => ({ key, n: 1 }));
export const avSlot = (key, i) => (i ? `${key}_${i + 1}` : key);
export function avParts(prefs = sheetPrefs(), { all = false } = {}) {
  const own = (prefs.avParts || []).filter((p) => p && p.key);
  const list = (own.some((p) => !p.off) ? own : AV_USUAL).map((p) => ({ ...p, n: Math.min(AV_MAX, Math.max(1, Number(p.n) || 1)) }));
  return all ? list : list.filter((p) => !p.off);
}
// `exact` gives only what there is in that language, for the form.
export const avPartName = (p, lang = getContentLang(), exact = false) => p[lang] || (WORDS[`av.${p.key}`] ? word(`av.${p.key}`, lang) : exact ? "" : p.ta || p.en || "");
setPartNames((key, lang) => avPartName(avParts(undefined, { all: true }).find((p) => p.key === key) || { key }, lang));

// Fields of one part together (most have just one).
export const fieldParts = (fields) => fields.reduce((out, f) => {
  const last = out[out.length - 1];
  if (f.part && last && last.part === f.part) last.fields.push(f); else out.push({ part: f.part, label: f.head || f.label, icon: f.icon, fields: [f] });
  return out;
}, []);

// ---- per-kind field definitions (drive BOTH the view editors and the boards) --
// Labels default to the content language (so tables/boards render Tamil in mixed
// mode). The editor modal passes the UI language so its field labels stay chrome.
export function kindFields(kind, prefs = sheetPrefs(), fieldLang = getContentLang()) {
  const W = (id) => word(`${kind}.${id}`, fieldLang);
  switch (kind) {
    case "av": return avParts(prefs).flatMap((p) => {
      const head = avPartName(p, fieldLang);
      return Array.from({ length: p.n }, (_, i) => ({ key: avSlot(p.key, i), part: p.key, head, label: p.n > 1 ? `${head} ${i + 1}` : head, type: "person", role: `av.${p.key}` }));
    });
    case "cleaning": {
      const f = prefs.cleaningFormat;
      const job = (id, old) => (!customWord(`cleaning.${id}`, fieldLang) && old ? marked(`cleaning.${id}`, old) : W(id));
      const rows = f === "group" || f === "group-incharge"
        ? [{ key: "partA", icon: "sparkle", label: W("group"), type: "group" }]
        : [{ key: "partA", icon: "broom", label: job("partA", prefs.cleaningPartA), type: "group" },
           { key: "partB", icon: "droplet", label: job("partB", prefs.cleaningPartB), type: "group" }];
      if (f.endsWith("incharge")) rows.push({ key: "incharge", icon: "chair", label: W("incharge"), type: "person", role: "cleaning.incharge" });
      return rows;
    }
    case "attendant": {
      const rows = [
        { key: "hall", icon: "users", label: W("hall"), type: "person", role: "attendant.attendant" },
        { key: "entrance", icon: "door", label: W("entrance"), type: "person", role: "attendant.attendant" },
      ];
      if (prefs.attendantFormat === "3") rows.push({ key: "video", icon: "video", label: W("video"), type: "person", role: "attendant.attendant" });
      return rows;
    }
    case "fsm": return [
      { key: "time", icon: "clock", label: W("time"), type: "text" },
      { key: "loc", icon: "pin", label: W("loc"), type: "text" },
      { key: "zoom", icon: "video", label: "Zoom", type: "check" },
      { key: "field", icon: "home", label: W("field"), type: "text" },
      { key: "conductor", icon: "chair", label: W("conductor"), type: "person", role: "fsm.conductor" },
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
  const W = (k) => word(`${k}.heading`, lng);
  return {
    av: { icon: "speaker", title: W("av") },
    cleaning: { icon: "sparkle", title: W("cleaning") },
    attendant: { icon: "users", title: W("attendant") },
    fsm: { icon: "home", title: W("fsm") },
    weekend: { icon: "tower", title: W("weekend") },
  }[kind];
};

const fieldValue = (kind, rec, f, lng = getContentLang()) => {
  if (f.type === "person") return displayName(rec[f.key], undefined, lng);
  if (f.type === "group") return groupName(rec[f.key], lng);
  if (f.type === "check") return rec[f.key] ? "Zoom" : "";
  return rec[f.key] || "";
};

// ---- printed month ------------------------------------------------------------
// Each schedule prints as cards (one per date, the midweek sheet's own look) or as
// one table, on a standing or a lying page.
export const printPrefs = (kind, prefs = sheetPrefs()) => ({ look: "cards", page: kind === "weekend" ? "landscape" : "portrait", ...((prefs.print || {})[kind] || {}) });

export function scheduleHtml(kind, records, { congName, month, ...layout } = {}) {
  const { look, page } = { ...printPrefs(kind), ...layout }, landscape = page !== "portrait";
  if (look === "cards") return cardsHtml(kind, records, { congName, month, landscape });
  if (kind === "weekend") return weekendBoardHtml(records, { congName, month, landscape });
  if (kind === "fsm") return fsmBoardHtml(records, { congName, month, landscape });
  return roleBoardHtml(kind, records, { congName, month, landscape });
}

// "{name}" and "{schedule}" in the wording; without a congregation name its joining
// words go too.
export const fillTitle = (line, { name, schedule = "" }) => (name ? line.replace(/\{name\}/g, name) : line.replace(/\{name\}(\s*சபையின்)?\s*[-–—]?\s*/g, "")).replace(/\{schedule\}/g, schedule).trim();

const dateKey = (kind) => (kind === "cleaning" ? "weekOf" : "date");
const sorted = (kind, records) => [...records].sort((a, b) => (a[dateKey(kind)] || "").localeCompare(b[dateKey(kind)] || ""));
const partText = (kind, rec, part, lng) => part.fields.map((f) => fieldValue(kind, rec, f, lng));

// The rows every card of a schedule has, and one record's values for them.
function cardRows(kind, prefs, clang) {
  const W = (id) => word(id, clang);
  if (kind === "weekend") return [{ label: W("weekend.chairman") },
    { band: W("weekend.talk"), glyph: "weekend" }, { wide: true }, { label: W("weekend.speaker") },
    { band: W("weekend.watchtower"), glyph: "clm" }, { label: W("weekend.conductor") }, { label: W("weekend.reader") }];
  return fieldParts(kindFields(kind, prefs, clang).filter((f) => f.type !== "check")).map((p) => ({ label: p.label, part: p }));
}
function cardCells(kind, rec, rows, clang) {
  const nm = (id) => displayName(id, undefined, clang);
  if (kind === "weekend") return [nm(rec.chairman), null, { no: rec.talk?.number ?? null, text: rec.talk?.theme || "" },
    { text: nm(rec.talk?.speaker), hint: rec.talk?.speakerCong || "" }, null, nm(rec.wt?.conductor), nm(rec.wt?.reader)];
  return rows.map(({ part }) => part.fields[0].key === "loc" ? { text: rec.loc || "", hint: rec.zoom ? "+ Zoom" : "" } : partText(kind, rec, part, clang));
}
function cardsHtml(kind, records, { congName, month, landscape, one = false }) {
  const prefs = sheetPrefs(), clang = contentLangFor(kind), recs = sorted(kind, records).filter((r) => !isOff(r));
  let rows = cardRows(kind, prefs, clang), cells = recs.map((r) => (isInfo(r) ? [] : cardCells(kind, r, rows, clang)));
  if (one && isInfo(recs[0])) rows = [{ label: "" }];
  else if (one) {
    // a single date to send leaves out what isn't filled in, and a heading with nothing under it
    const has = (v) => (Array.isArray(v) ? v.some(Boolean) : v && typeof v === "object" ? !!(v.text || v.hint) : !!v);
    const filled = rows.map((r, i) => !r.band && has(cells[0][i]));
    const keep = rows.map((r, i) => (r.band ? filled.slice(i + 1, rows.findIndex((x, k) => k > i && x.band) + 1 || undefined).some(Boolean) : filled[i]));
    rows = rows.filter((_, i) => keep[i]); cells = [cells[0].filter((_, i) => keep[i])];
  }
  // more than one month (weekend): a page for each, headed with its own month
  const cards = recs.map((r, i) => ({ date: one ? fullDate(r[dateKey(kind)], clang) : dateObj(r[dateKey(kind)], clang), info: isInfo(r) ? infoText(r, clang) : null, cells: cells[i] }));
  const months = [...new Set(cards.map((c) => c.date.iso.slice(0, 7)))];
  const pages = months.length > 1 ? months.map((m) => ({ month: monthName(new Date(`${m}-01T00:00:00`), clang), cards: cards.filter((c) => c.date.iso.startsWith(m)) })) : undefined;
  return renderCards({
    kind, theme: boardTheme(prefs), lang: clang, landscape, one, tints: prefs.tints,
    title: fillTitle(word("print.title", clang), { name: congName, schedule: kindMeta(kind, clang).title }), month, rows, cards, pages,
    notes: prefs.notes?.[kind], guideline: one ? undefined : guideline(prefs, kind),
  });
}

// As one table. A/V, cleaning, attendants: lying → roles left, dates on top;
// standing → dates left, roles on top.
export function roleBoardHtml(kind, records, { congName, month, landscape = true } = {}) {
  const prefs = sheetPrefs();
  const clang = contentLangFor(kind); // this schedule's content language
  const meta = kindMeta(kind, clang), field = dateKey(kind), recs = sorted(kind, records);
  const parts = fieldParts(kindFields(kind, prefs, clang).filter((f) => f.type !== "check"));
  const base = { kind, theme: boardTheme(prefs), lang: clang, title: meta.title, icon: meta.icon, congName, month, notes: prefs.notes?.[kind], guideline: guideline(prefs, kind) };
  if (!landscape) return renderDateBoard({ ...base, orientation: "portrait", dateWidth: 118, compact: parts.length > 5,
    columns: parts.map((p, i) => ({ key: `p${i}`, label: p.label })),
    rows: recs.map((r) => ({ date: dateObj(r[field], clang), cells: Object.fromEntries(parts.map((p, i) => [`p${i}`, partText(kind, r, p, clang)])) })) });
  return renderRoleBoard({ ...base,
    dates: recs.map((r) => dateObj(r[field], clang)),
    rows: parts.map((p) => ({ icon: p.icon, label: p.label, cells: recs.map((r) => partText(kind, r, p, clang)) })) });
}

// Field service → dates left, role columns top.
export function fsmBoardHtml(records, { congName, month, landscape = true } = {}) {
  const prefs = sheetPrefs();
  const clang = contentLangFor("fsm");
  const W = (id) => word(id, clang);
  const meta = kindMeta("fsm", clang);
  return renderDateBoard({
    kind: "fsm", theme: boardTheme(prefs), lang: clang, orientation: landscape ? "landscape" : "portrait",
    title: meta.title, icon: meta.icon, congName, month, dateWidth: landscape ? 112 : 118,
    columns: [
      { key: "time", icon: "clock", label: W("fsm.time"), width: landscape ? 140 : 106 },
      { key: "loc", icon: "pin", label: W("fsm.loc"), align: "left" },
      { key: "field", icon: "home", label: W("fsm.field"), align: "left" },
      { key: "conductor", icon: "chair", label: W("fsm.conductor"), width: landscape ? 180 : 140 },
    ],
    rows: sorted("fsm", records).map((r) => ({ date: dateObj(r.date, clang), cells: {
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
  const W = (id) => word(id, clang);
  const meta = kindMeta("weekend", clang);
  const recs = [...records].sort((a, b) => (a.date || "").localeCompare(b.date || ""));
  // a full quarter gives the talk titles more room so they take fewer lines
  const personW = landscape ? (recs.length > 9 ? 138 : 154) : 108;
  return renderDateBoard({
    kind: "weekend", theme: boardTheme(prefs), lang: clang,
    title: meta.title, icon: meta.icon, congName, month,
    orientation: landscape ? "landscape" : "portrait", compact: !landscape,
    // 126px fits the widest Tamil short date ("செப்டம்பர் 28" = 102px at 14px)
    // after the 22px .dl indent, so date labels never wrap either
    dateWidth: landscape ? (recs.length > 9 ? 118 : 126) : 98,
    columns: [
      { key: "chair", icon: "chair", label: W("weekend.chairman"), width: personW },
      { key: "talk", icon: "talk", label: W("weekend.talk"), align: "left" },
      { key: "speaker", icon: "mic", label: W("weekend.speaker"), width: landscape && recs.length > 9 ? 180 : personW, align: "left" },
      { key: "cond", icon: "book", label: W("weekend.watchtower"), width: personW },
      { key: "reader", icon: "reader", label: W("weekend.reader"), width: personW },
    ],
    rows: recs.filter((w) => !isOff(w)).map((w) => isInfo(w) ? { date: dateObj(w.date, clang), span: infoText(w, clang) } : ({ date: dateObj(w.date, clang), cells: {
      chair: displayName(w.chairman, undefined, clang),
      talk: { no: w.talk?.number ?? null, text: w.talk?.theme || "" },
      speaker: { text: displayName(w.talk?.speaker, undefined, clang), hint: w.talk?.speakerCong || "" },
      cond: displayName(w.wt?.conductor, undefined, clang), reader: displayName(w.wt?.reader, undefined, clang),
    } })),
    notes, guideline: guideline(prefs, "weekend"),
  });
}

// ---- one date, to send (WhatsApp) ----------------------------------------------
export const weeklyCardHtml = (kind, rec) => cardsHtml(kind, [rec], { congName: congLabel(contentLangFor(kind)), landscape: false, one: true });

// ---- weekend rows that are not an ordinary meeting ---------------------------
// { id, date, info: "Regional convention…" } → a week that only carries a text
// { id, date, off: true }                    → that date's meeting was deleted
// Names filled in before a week became an info week stay on the record, unused; a
// chairman for the special programme itself is `infoChair`, shown under the text.
export const infoText = (w, lng = getContentLang()) => (w.infoChair ? `${w.info}\n${word("weekend.chairman", lng)}: ${displayName(w.infoChair, undefined, lng)}` : w.info);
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
