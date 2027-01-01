// ============================================================================
// BOARD TEMPLATES — minimalist printable boards for the department schedules
// (Audio/Video, Cleaning, Attendants, Field Service Meeting, Weekend meeting).
//
// Design (v4 — the same look as the midweek sheet and the app's own screens):
//   • solid icon tile + title, congregation · month on the right
//   • header row in the schedule's colour, white text; ruled lines both ways
//   • the left column (dates or roles) is tinted, as on the midweek sheet
//   • no rounded frame, no stripes; letters are never spaced out (Tamil)
//   • few rows → taller rows, many rows → tighter, so a month or a quarter
//     fills one A4 page without spilling over
//
// Layouts:
//   renderRoleBoard(cfg)  — roles at LEFT, dates on TOP   (AV, Cleaning, Attendants)
//   renderDateBoard(cfg)  — dates at LEFT, roles on TOP   (Weekend, FSM)
//   renderCards(cfg)      — a card per date, like the midweek sheet; also the one-date
//                           card for the WhatsApp reminder
//
// theme: a THEMES key or a full theme object. Unlike the CLM sheet (a
// quirks-mode replica of the reference), boards are standard documents.
// ============================================================================
import { esc, imgSrc, DAY_TINTS } from "./sheetKit.js";
import { GLYPHS } from "./glyphs.js";

// ---- theme presets (Settings shows these names; every colour overridable) --
export const THEMES = {
  "light-1": { name: "Light · Classic", frame: "#25303c", text: "#1f2937", muted: "#6b7280",
    grid: "#e5e7eb", zebra: "#f8fafb", bg: "#ffffff",
    accents: { av: "#1d4ed8", cleaning: "#15803d", attendant: "#0f766e", fsm: "#b45309", weekend: "#9d2146", clm: "#3c7f8b" } },
  "light-2": { name: "Light · Ocean", frame: "#0f3554", text: "#123047", muted: "#5b7285",
    grid: "#dbe6ee", zebra: "#f6fafd", bg: "#ffffff",
    accents: { av: "#0369a1", cleaning: "#0d9488", attendant: "#2563eb", fsm: "#a16207", weekend: "#7c3aed", clm: "#3c7f8b" } },
  "light-3": { name: "Light · Garden", frame: "#233c2c", text: "#1e3328", muted: "#5f7568",
    grid: "#e0e8e2", zebra: "#f7faf7", bg: "#ffffff",
    accents: { av: "#166534", cleaning: "#3f6212", attendant: "#0f766e", fsm: "#92400e", weekend: "#9f1239", clm: "#3c7f8b" } },
  "light-4": { name: "Light · Berry", frame: "#3b1f33", text: "#331b2c", muted: "#7a6273",
    grid: "#ecdfe8", zebra: "#fbf7fa", bg: "#ffffff",
    accents: { av: "#9d174d", cleaning: "#15803d", attendant: "#6d28d9", fsm: "#b45309", weekend: "#be123c", clm: "#3c7f8b" } },
};
export const resolveTheme = (t) => (typeof t === "string" ? THEMES[t] : t && t.name ? t : null) || THEMES["light-1"];

// ---- light stroke icons (24×24, stroke = currentColor) ----------------------
const P = (d) => d.map((x) => x.startsWith("<") ? x : `<path d="${x}"/>`).join("");
export const ICONS = {
  mixer:   P(['<line x1="21" y1="5" x2="14" y2="5"/>', '<line x1="10" y1="5" x2="3" y2="5"/>', '<line x1="21" y1="12" x2="12" y2="12"/>', '<line x1="8" y1="12" x2="3" y2="12"/>', '<line x1="21" y1="19" x2="16" y2="19"/>', '<line x1="12" y1="19" x2="3" y2="19"/>', '<line x1="14" y1="3" x2="14" y2="7"/>', '<line x1="8" y1="10" x2="8" y2="14"/>', '<line x1="16" y1="17" x2="16" y2="21"/>']),
  media:   P(['<rect x="3" y="4" width="18" height="13" rx="2"/>', "M10 8l4 2.5-4 2.5Z", "M8 21h8", "M12 17v4"]),
  mic:     P(["M12 2a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V5a3 3 0 0 1 3-3Z", "M19 10v1a7 7 0 0 1-14 0v-1", '<line x1="12" y1="18" x2="12" y2="22"/>']),
  speaker: P(["M11 5 6 9H3v6h3l5 4V5Z", "M15.5 8.5a5 5 0 0 1 0 7", "M18.4 5.6a9 9 0 0 1 0 12.8"]),
  sparkle: P(["M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9Z", "M19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9Z"]),
  broom:   P(["M13.5 10.5 19 5", "M9.5 14.5c-2 2-5.5 2-7.5 1.5.5-2 1.5-5.5 3.5-7.5l4 4Z", "M9.5 14.5l-4-4c1.5-1.5 4-2 6-1l3 3c1 2 .5 4.5-1 6l-4-4Z"]),
  droplet: P(["M12 3s6 6.2 6 10a6 6 0 0 1-12 0c0-3.8 6-10 6-10Z"]),
  chair:   P(['<circle cx="12" cy="12" r="9"/>', '<circle cx="12" cy="10" r="3"/>', "M6.5 19a6 6 0 0 1 11 0"]),
  talk:    P(['<rect x="3" y="3" width="18" height="12" rx="1.5"/>', "M12 15v3", "M8 21l4-3 4 3"]),
  tower:   P(["M6 21V8l2 1.5L10 8l2 1.5L14 8l2 1.5L18 8v13", "M4 21h16", '<rect x="10.5" y="15" width="3" height="6"/>', "M6 8V5h2v2h2V5h4v2h2V5h2v3"]),
  book:    P(["M2 4.5h6a4 4 0 0 1 4 4v12a3 3 0 0 0-3-3H2Z", "M22 4.5h-6a4 4 0 0 0-4 4v12a3 3 0 0 1 3-3h7Z"]),
  reader:  P(["M4 19.5A2.5 2.5 0 0 1 6.5 17H20V2H6.5A2.5 2.5 0 0 0 4 4.5v15Z", "M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"]),
  clock:   P(['<circle cx="12" cy="12" r="9"/>', "M12 7v5l3 2"]),
  pin:     P(["M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0Z", '<circle cx="12" cy="10" r="3"/>']),
  users:   P(['<circle cx="9" cy="8" r="3.5"/>', "M2.5 20a6.5 6.5 0 0 1 13 0", "M16 4.6a3.5 3.5 0 0 1 0 6.8", "M17.5 14.4a6.5 6.5 0 0 1 4 5.6"]),
  door:    P(["M13 4h6v17h-6", "M13 21H3", "M13 4 5 6v13l8 2Z", '<circle cx="10.5" cy="12.5" r=".9"/>']),
  video:   P(['<rect x="2" y="6" width="13" height="12" rx="2"/>', "M15 10.5l7-4.5v12l-7-4.5Z"]),
  cal:     P(['<rect x="3" y="5" width="18" height="16" rx="2"/>', "M3 10h18", "M8 3v4", "M16 3v4"]),
  group:   P(['<circle cx="12" cy="7" r="3"/>', "M5 21a7 7 0 0 1 14 0", '<circle cx="4.5" cy="10" r="2"/>', '<circle cx="19.5" cy="10" r="2"/>']),
  home:    P(["M3 11 12 3l9 8", "M5 9.5V21h14V9.5", "M10 21v-6h4v6"]),
};
export const iconSvg = (name, size = 18, cls = "") =>
  ICONS[name] ? `<svg class="${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</svg>` : "";
const iconHtml = (ic, size, cls) => !ic ? "" :
  (ICONS[ic] ? iconSvg(ic, size, cls) : `<img class="${cls}" src="${esc(imgSrc(ic))}" width="${size}" height="${size}" alt="">`);

// ---- shared css -------------------------------------------------------------
// A4 printable widths (CSS px @96dpi, backend default 6mm margins; PdfService
// converts px = mm·96/25.4, so 6mm → 23px per side): landscape 297mm ≈ 1122.5px
// − 46px ≈ 1076px, portrait 210mm ≈ 793.7px − 46px ≈ 747px. Board widths stay
// a couple px inside so the PDF is centred with even margins (never clipped).
export const PRINTABLE = { landscape: 1072, portrait: 744 };
const baseCss = (T, width, orient = "landscape") => `
*{margin:0;padding:0;box-sizing:border-box}
@page{size:A4 ${orient};margin:6mm}
body{background:#fff;font-family:"Noto Sans Tamil",Arial,sans-serif;color:${T.text};-webkit-print-color-adjust:exact;print-color-adjust:exact}
.board{width:${width}px;max-width:100%;margin:0 auto;background:${T.bg};--line:color-mix(in srgb,var(--accent) 34%,#cfd4d8)}
.band{display:flex;align-items:center;gap:13px;padding:2px 0 13px}
.band .tile{flex:none;display:grid;place-items:center;width:44px;height:44px;background:var(--accent);color:#fff}
.band .bt{flex:1;color:${T.text};font-size:22px;font-weight:700;line-height:1.3}
.band .bm{color:${T.text};font-size:15px;font-weight:700;text-align:right;line-height:1.45}
table{border-collapse:collapse;width:100%;table-layout:fixed;border:1.5px solid var(--accent);--cfs:13px;--cpx:10px}
th{font-weight:700}
.ch{padding:10px 8px;color:#fff;background:var(--accent);font-size:13px;font-weight:700;line-height:1.35;text-align:center;vertical-align:middle}
.ch+.ch{border-left:1px solid color-mix(in srgb,#fff 38%,var(--accent))}
.ch .wd{display:block;font-size:11.5px;font-weight:600}
.ch .dt{display:block;font-size:14.5px}
tr.r td{border-bottom:1px solid var(--line);border-left:1px solid var(--line);padding:var(--cpy,12px) var(--cpx);vertical-align:middle}
tr.r td.lab{border-left:0;padding-left:0;padding-right:0;background:color-mix(in srgb,var(--accent) 9%,#fff)}
tr.r{break-inside:avoid}
tr.r.month td{border-top:2px solid var(--accent)}
tr.r:last-child td{border-bottom:none}
.rl{font-size:14px;font-weight:700;line-height:1.35;color:${T.text};padding:0 10px 0 14px;overflow-wrap:break-word;word-break:normal}
.dl{font-size:14px;font-weight:700;line-height:1.35;color:${T.text};padding:0 6px 0 14px;overflow-wrap:break-word;word-break:normal}
.dl .wd{display:block;font-size:11.5px;font-weight:600;color:${T.muted}}
.cell{font-size:var(--cfs);font-weight:600;line-height:1.4;text-align:center;overflow-wrap:break-word;word-break:normal}
.cell .no{margin-right:6px;color:var(--accent);font-weight:700}
.cell .no::after{content:"."}
.cell .hint{display:block;font-size:.86em;color:${T.muted};font-weight:600}
.cell.info{padding:calc(var(--cpy,12px) + 1px) 22px!important;white-space:pre-line;font-size:15px;font-weight:700;line-height:1.5;color:var(--accent);background:color-mix(in srgb,var(--accent) 9%,#fff)}
.foot{padding:11px 2px 0;font-size:12.5px;line-height:1.5;color:${T.text}}
.guide{color:${T.muted}}
.note-hi{color:#b91c1c}
.dense .ch{padding:9px 2px}
.dense .ch .dt{font-size:13px;white-space:nowrap}
.dense .rl{font-size:13px;padding-left:10px;padding-right:6px}
/* compact: portrait boards with many columns (e.g. weekend) — smaller cells,
   tighter padding, wrapping headers so nothing overflows on the narrow page */
.board.compact table{--cfs:11.5px;--cpx:4px}
.board.compact .ch{font-size:11px;padding:8px 4px}
.board.compact .ch .in{flex-wrap:wrap;justify-content:center;gap:3px}
.board.compact .dl{padding-left:8px;font-size:12.5px}
.board.compact .dl .wd{font-size:10px}
`;
const WEEKDAYS = {
  ta: ["ஞாயிறு", "திங்கள்", "செவ்வாய்", "புதன்", "வியாழன்", "வெள்ளி", "சனி"],
  en: ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"],
};
const dayOf = (iso) => (iso ? new Date(iso + "T00:00:00").getDay() : null);
const weekdayOf = (iso, lang = "ta") => (iso ? WEEKDAYS[lang === "en" ? "en" : "ta"][dayOf(iso)] : "");
// show weekdays only when the dates span more than one weekday
const mixedDays = (isos) => new Set(isos.filter((x) => x != null).map(dayOf)).size > 1;

const doc = (css, body) => `<!DOCTYPE html>
<html><head><meta charset="UTF-8"><title>Schedule</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+Tamil:wght@400;600;700&display=swap" rel="stylesheet">
<style>${css}</style></head><body>${body}</body></html>`;

// A schedule's own solid glyph on a tile of its colour; custom icons (an image
// or one of the small line icons) still work for boards without a kind.
const tileHtml = (cfg, size) => `<span class="tile">${GLYPHS[cfg.kind]
  ? `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="currentColor" fill-rule="evenodd"><path d="${GLYPHS[cfg.kind]}"/></svg>`
  : iconHtml(cfg.icon, size)}</span>`;
const bandHtml = (cfg) => {
  const meta = bandMeta(cfg);
  return `<div class="band">${tileHtml(cfg, 29)}<span class="bt">${esc(cfg.title)}</span>${meta ? `<span class="bm">${esc(meta)}</span>` : ""}</div>`;
};
// Row padding that lets a handful of rows breathe and a full quarter still fit A4.
const sameMonth = (a, b) => !a || !b || !a.iso || !b.iso || a.iso.slice(0, 7) === b.iso.slice(0, 7);
const rowPad = (n) => (n <= 5 ? 19 : n <= 7 ? 15 : n <= 9 ? 11 : n <= 11 ? 8 : 5);
const bandMeta = (cfg) => cfg.meta ?? [cfg.congName, cfg.month].filter(Boolean).join(" · ");

const footHtml = (notes, guideline, labels = {}) => {
  let h = "";
  if (notes && notes.length)
    h += `<div class="foot"><b>${esc(labels.note || "குறிப்பு:")}</b> ${notes.slice(0, 3).map((n, i) => `${notes.length > 1 ? (i + 1) + ". " : ""}${n}`).join(" &nbsp;·&nbsp; ")}</div>`;
  if (guideline) h += `<div class="foot guide"><span>${guideline}</span></div>`;
  return h;
};

const cellHtml = (c) => Array.isArray(c) ? c.filter(Boolean).map(esc).join("<br>") : c && typeof c === "object"
  ? `${c.no != null ? `<span class="no">${esc(c.no)}</span>` : ""}${esc(c.text)}${c.hint ? `<span class="hint">${esc(c.hint)}</span>` : ""}`
  : esc(c);

// ---- layout 1: roles at left, dates on top (AV / Cleaning / Attendants) ----
// cfg = { title, icon, accent, theme, kind?, congName?, month?, meta?, lang?,
//         width?, leftWidth?,
//         dates: [{ label, iso? }],
//         rows:  [{ icon?, label, cells: [string|{text,hint,no}] }],
//         notes?, guideline?, labels? }
export function renderRoleBoard(cfg) {
  const T = resolveTheme(cfg.theme);
  const accent = cfg.accent || T.accents[cfg.kind] || T.frame;
  const width = cfg.width || PRINTABLE.landscape;
  const dates = cfg.dates || [];
  const dense = dates.length > 6;
  // dense boards (e.g. AV: midweek+weekend across a month → ~8-9 date columns)
  // get a narrower role-label column so each date cell keeps enough width for a
  // long single-word Tamil name: at 8 columns each cell is (1072−140)/8 − 2·4px
  // ≈ 108px content, fitting "Br. ஜெயக்குமார்" (108px at 12px Noto Sans Tamil,
  // measured) on one line.
  const packed = dates.length > 8;   // nine dates: a month with both meetings on the board
  const leftW = cfg.leftWidth || (packed ? 122 : dense ? 140 : 190);
  const cfs = packed ? "11.5px" : dense ? "12px" : dates.length > 5 ? "13px" : "15px";
  const cpx = packed ? "2px" : dense ? "4px" : "10px";
  const showWd = cfg.showWeekday ?? mixedDays(dates.map((d) => d.iso));
  const colgroup = `<colgroup><col style="width:${leftW}px">${dates.map(() => `<col>`).join("")}</colgroup>`;
  const head = `<tr><th class="ch"></th>${dates.map((d) =>
    `<th class="ch">${showWd ? `<span class="wd">${esc(d.weekday ?? weekdayOf(d.iso, cfg.lang))}</span>` : ""}<span class="dt">${esc(d.label)}</span></th>`).join("")}</tr>`;
  const body = (cfg.rows || []).map((r, ri) =>
    `<tr class="r${ri % 2 ? " alt" : ""}"><td class="lab"><div class="rl">${esc(r.label)}</div></td>` +
    dates.map((_, i) => `<td class="cell">${cellHtml((r.cells || [])[i])}</td>`).join("") + `</tr>`).join("");
  const table = `<table style="--accent:${accent};--cfs:${cfs};--cpx:${cpx};--cpy:${rowPad((cfg.rows || []).length)}px">${colgroup}<thead>${head}</thead><tbody>${body}</tbody></table>`;
  return doc(baseCss(T, width, "landscape"),
    `<div class="board${dense ? " dense" : ""}" style="--accent:${accent}">${bandHtml(cfg)}${table}${footHtml(cfg.notes, cfg.guideline, cfg.labels)}</div>`);
}

// ---- layout 2: dates at left, roles on top (Weekend / FSM) ------------------
// cfg = { title, icon, accent, theme, kind?, congName?, month?, meta?, lang?,
//         width?, dateWidth?,
//         columns: [{ key, icon?, label, width?, align? }],
//         rows: [{ date: {label, iso?}, cells: { key: string|{text,hint,no} } }],
//         notes?, guideline?, labels? }
export function renderDateBoard(cfg) {
  const T = resolveTheme(cfg.theme);
  const accent = cfg.accent || T.accents[cfg.kind] || T.frame;
  const orient = cfg.orientation === "portrait" ? "portrait" : "landscape";
  const width = cfg.width || PRINTABLE[orient];
  const dateW = cfg.dateWidth || 120;
  const columns = cfg.columns || [];
  const showWd = cfg.showWeekday ?? mixedDays((cfg.rows || []).map((r) => r.date && r.date.iso));
  const colgroup = `<colgroup><col style="width:${dateW}px">${columns.map((c) => c.width ? `<col style="width:${c.width}px">` : `<col>`).join("")}</colgroup>`;
  // header alignment/padding mirrors the column's cells so labels sit over content
  const head = `<tr><th class="ch"></th>${columns.map((c) =>
    `<th class="ch" style="text-align:${c.align || "center"};padding-left:10px;padding-right:10px"><span class="in">${esc(c.label)}</span></th>`).join("")}</tr>`;
  const body = (cfg.rows || []).map((r, ri) =>
    `<tr class="r${ri % 2 ? " alt" : ""}${ri && !sameMonth(cfg.rows[ri - 1].date, r.date) ? " month" : ""}"><td class="lab"><div class="dl">${showWd ? `<span class="wd">${esc(r.date.weekday ?? weekdayOf(r.date.iso, cfg.lang))}</span>` : ""}${esc(r.date.label)}</div></td>` +
    (r.span != null ? `<td class="cell info" colspan="${columns.length}">${esc(r.span)}</td>` : columns.map((c) => `<td class="cell"${c.align ? ` style="text-align:${c.align}"` : ""}>${cellHtml((r.cells || {})[c.key])}</td>`).join("")) + `</tr>`).join("");
  const cfs = cfg.compact ? "" : `;--cfs:${columns.length > 4 || orient === "portrait" ? 13 : 15}px`;
  const table = `<table style="--accent:${accent}${cfs};--cpy:${rowPad((cfg.rows || []).length)}px">${colgroup}<thead>${head}</thead><tbody>${body}</tbody></table>`;
  return doc(baseCss(T, width, orient),
    `<div class="board${cfg.compact ? " compact" : ""}" style="--accent:${accent}">${bandHtml(cfg)}${table}${footHtml(cfg.notes, cfg.guideline, cfg.labels)}</div>`);
}

// ---- layout 3: a card for every date, like the midweek sheet -------------------
// cfg = { kind, theme, lang, title, month?, landscape, one?, tints?, notes?, guideline?,
//         rows:  [{ label } | { band, glyph } | { wide: true }],      // the same in every card
//         cards: [{ date: {label, iso}, info?, cells: [string | [string…] | {text,hint,no}] }] }
// Every line of cards is one table, so their rows stay level whatever wraps.
// `one` is a single date to send: a narrow card.
export function cardColumns(n, landscape, rows = 9) {
  if (landscape && rows <= 4 && (n === 4 || n === 5)) return n - 2;      // short cards: two lines of bigger ones
  if (landscape) return n <= 3 ? 3 : n <= 5 ? n : n === 6 ? 3 : n <= 8 ? 4 : n <= 10 ? 5 : n <= 12 ? 4 : n <= 15 ? 5 : 6;
  return n <= 6 ? 2 : n <= 15 ? 3 : 4;
}
const CARD_CSS = (T) => `
.hd{padding:4px 0 2px;text-align:center;font-size:18px;font-weight:700;line-height:1.5;color:${T.text}}
.hd span{display:block}
table.cards{margin-top:16px;border:0;border-collapse:separate;border-spacing:0;break-inside:avoid;--edge:#999;--soft:#ccc}
.cards td{vertical-align:middle;padding:0}
.cards .ic{background:var(--sec);border:1.5px solid var(--sec);color:#fff;text-align:center;line-height:0}
.cards .dt{padding:8px 6px;text-align:center;background:var(--day);border:1.5px solid var(--edge);border-left:0}
.cards .dt .dl{padding:0;font-size:16px}
.cards .gap{height:8px;border-bottom:1.5px solid var(--edge)}
.cards .lb{background:var(--day);border:solid var(--edge);border-width:0 1.5px;border-bottom:1px solid var(--soft)}
.cards .rl{padding:var(--cpy) 7px var(--cpy) 5px;text-align:right;font-size:13.5px;font-weight:400}
.cards .cell{padding:var(--cpy) 8px;background:#fff;border-right:1.5px solid var(--edge);border-bottom:1px solid var(--soft);font-size:15px;font-weight:400;text-align:left}
.cards .cell i{display:block;font-style:normal}
.cards .cell i+i{margin-top:3px}
.cards .bd{padding:5px 6px;border:1.5px solid var(--sec);color:var(--sec);font-size:14px;font-weight:700;text-align:center}
.cards .cell.wide{border-left:1.5px solid var(--edge);font-weight:600;text-align:center}
.cards .cell.info{text-align:center;font-weight:600;border:1.5px solid var(--edge);border-top:0;background:var(--day);font-size:17px;color:${T.text}}
.cards tr.end>.lb,.cards tr.end>.cell{border-bottom:1.5px solid var(--edge)}
.cards .sp{border:0;background:none}
.slim .rl{font-size:12.5px;padding-right:5px}
.slim .cell{font-size:14px;padding-left:6px;padding-right:4px}
.slim .dt .dl{font-size:15px}
.board+.board{break-before:page}
.card .hd{font-size:16px}
.card .cards{margin-top:9px}
`;
const glyphSvg = (kind, size) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="currentColor" fill-rule="evenodd"><path d="${GLYPHS[kind]}"/></svg>`;
// cfg.pages = [{ month, cards }] instead of `cards` prints a page for each.
export function renderCards(cfg) {
  const pages = (cfg.pages || [cfg]).map((p) => cardPage({ ...cfg, ...p })), landscape = !!cfg.landscape && !cfg.one;
  const T = resolveTheme(cfg.theme), width = cfg.one ? 420 : PRINTABLE[landscape ? "landscape" : "portrait"];
  return doc(baseCss(T, width, landscape ? "landscape" : "portrait") + CARD_CSS(T), pages.join(""));
}
function cardPage(cfg) {
  const T = resolveTheme(cfg.theme), accent = T.accents[cfg.kind] || T.frame, tints = cfg.tints?.length ? cfg.tints : DAY_TINTS;
  const cards = cfg.cards || [], rows = cfg.rows || [], landscape = !!cfg.landscape && !cfg.one;
  const cols = cfg.one ? 1 : cardColumns(cards.length, landscape, rows.length), lines = [];
  for (let i = 0; i < cards.length; i += cols) lines.push(cards.slice(i, i + cols));
  const width = cfg.one ? 420 : PRINTABLE[landscape ? "landscape" : "portrait"];
  // A few cards get taller rows, so the page looks filled; many stay tight.
  const free = (landscape ? 740 : 1060) - 70 - lines.length * (80 + rows.length * 23);
  const pad = cfg.one ? 9 : Math.round(Math.min(16, Math.max(4, (free * 0.55) / (lines.length * rows.length * 2 || 1))));
  const showWd = cfg.one || mixedDays(cards.map((c) => c.date.iso));
  // fixed columns: icon, label, name, and a gap between cards
  // (as shares of the width: the page may be laid out narrower and printed larger)
  const long = Math.max(0, ...rows.flatMap((r) => String(r.label || "").split(/\s+/)).map((w) => w.length)) > 10;
  const slim = landscape && cols > 4, GAP = slim ? 13 : 18, cw = (width - GAP * (cols - 1)) / cols, ic = slim ? 32 : 36, lab = cw * (slim && !long ? 0.37 : 0.43) - ic;
  const col = (px) => `<col style="width:${((px / width) * 100).toFixed(3)}%">`;
  const colgroup = `<colgroup>${Array.from({ length: cols }, (_, i) => (i ? col(GAP) : "") + col(ic) + col(lab) + col(cw - ic - lab)).join("")}</colgroup>`;
  const sec = (g) => (g === cfg.kind ? accent : T.accents[g] || accent);
  const value = (v) => (Array.isArray(v) ? v.filter(Boolean).map((x) => `<i>${esc(x)}</i>`).join("") : cellHtml(v));

  const table = (line, li) => {
    // one printed row: each card's cells, with the gaps between and blanks after the last
    const tr = (cell, cls = "") => `<tr${cls ? ` class="${cls}"` : ""}>${Array.from({ length: cols }, (_, i) => (i ? `<td class="sp"></td>` : "") + (line[i] ? cell(line[i], `--day:${tints[(li * cols + i) % tints.length]}`) : `<td class="sp" colspan="3"></td>`)).join("")}</tr>`;
    return `<table class="cards" style="--accent:${accent};--cpy:${pad}px">${colgroup}<tbody>` +
      tr((c, day) => `<td class="ic" style="--sec:${accent}">${glyphSvg(cfg.kind, 24)}</td><td class="dt" colspan="2" style="${day}"><div class="dl">${showWd ? `<span class="wd">${esc(weekdayOf(c.date.iso, cfg.lang))}</span>` : ""}${esc(c.date.label)}</div></td>`) +
      tr(() => `<td class="gap" colspan="3"></td>`) +
      rows.map((r, ri) => tr((c, day) => {
        if (c.info != null) return ri ? "" : `<td class="cell info" colspan="3" rowspan="${rows.length}" style="${day}">${esc(c.info)}</td>`;
        if (r.band) return `<td class="ic" style="--sec:${sec(r.glyph)}">${glyphSvg(r.glyph, 19)}</td><td class="bd" colspan="2" style="--sec:${sec(r.glyph)}">${esc(r.band)}</td>`;
        if (r.wide) return `<td class="cell wide" colspan="3">${cellHtml(c.cells[ri])}</td>`;
        return `<td class="lb" colspan="2" style="${day}"><div class="rl">${esc(r.label)}</div></td><td class="cell">${value(c.cells[ri])}</td>`;
      }, ri === rows.length - 1 ? "end" : "")).join("") + `</tbody></table>`;
  };
  return (
    `<div class="board${cfg.one ? " card" : slim ? " slim" : ""}" style="--accent:${accent}"><div class="hd"><span>${esc(cfg.title)}</span>${cfg.month ? `<span>${esc(cfg.month)}</span>` : ""}</div>${lines.map(table).join("")}${footHtml(cfg.notes, cfg.guideline, cfg.labels)}</div>`);
}
