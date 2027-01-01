// ============================================================================
// WORKBOOK — the week-by-week programme from the official Meeting Workbook file.
//
// jw.org offers each issue as an EPUB; our server downloads it and hands over the
// week pages plus each week's picture (see WorkbookService). This file reads those
// pages and turns them into the app's weeks. Names are never touched here.
// ============================================================================
import { api } from "../api.js";

const MONTHS = {
  en: ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"],
  ta: ["ஜனவரி", "பிப்ரவரி", "மார்ச்", "ஏப்ரல்", "மே", "ஜூன்", "ஜூலை", "ஆகஸ்ட்", "செப்டம்பர்", "அக்டோபர்", "நவம்பர்", "டிசம்பர்"],
};
const DAY = 86400000;
const iso = (t) => new Date(t).toISOString().slice(0, 10);
const utc = (s) => Date.parse(`${s}T00:00:00Z`);
export const mondayOf = (date) => iso(utc(date) - ((new Date(utc(date)).getUTCDay() + 6) % 7) * DAY);

const text = (s) => String(s).replace(/<[^>]+>/g, " ")
  .replace(/&nbsp;|&#160;/g, " ").replace(/&amp;/g, "&").replace(/&mdash;/g, "—").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"')
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&[a-z]+;/gi, " ")
  .replace(/[\u200b\u2060]/g, "").replace(/\s+/g, " ").trim();

/* ---- which issue ---------------------------------------------------------- */
// A week belongs to the issue of its Monday's month. Issues cover two months
// today (one in earlier years), so the month before is the second place to look.
export function issuesFor(date) {
  const m = mondayOf(date), y = +m.slice(0, 4), mo = +m.slice(5, 7);
  const id = (yy, mm) => `${yy}${String(mm).padStart(2, "0")}`;
  return [id(y, mo), mo === 1 ? id(y - 1, 12) : id(y, mo - 1)];
}

/* ---- reading a week page --------------------------------------------------- */
// "ஜனவரி 4-10" / "JANUARY 4-10" / "டிசம்பர் 28, 2026–ஜனவரி 3, 2027" → the Monday.
// The heading rarely says the year: take the one that lies nearest the issue.
export function weekStart(heading, issue) {
  const m = /^(\S+)\s+(\d{1,2})(?:,\s*(\d{4}))?\s*[-–—]/.exec(heading);
  if (!m) return null;
  const word = m[1].normalize("NFC"), mi = Math.max(MONTHS.ta.findIndex((x) => x.normalize("NFC") === word), MONTHS.en.indexOf(word.toLowerCase()));
  if (mi < 0) return null;
  const at = Date.UTC(+issue.slice(0, 4), +issue.slice(4) - 1, 1);
  const years = m[3] ? [+m[3]] : [-1, 0, 1].map((d) => +issue.slice(0, 4) + d);
  const day = years.map((y) => Date.UTC(y, mi, +m[2])).sort((a, b) => Math.abs(a - at) - Math.abs(b - at))[0];
  return new Date(day).getUTCDay() === 1 ? iso(day) : null;      // a workbook week always starts on Monday
}

const MINUTES = /\(\s*(\d+)\s*(?:min|நிமி)[^)]*\)/i;
function portionType(title) {
  const t = title.toLowerCase();
  if (/starting a conversation/.test(t) || /பேச ஆரம்பி/.test(title)) return "SC";
  if (/following up/.test(t) || /மறுபடியும் சந்திப்/.test(title)) return "FU";
  if (/making disciples/.test(t) || /சீஷர்களை உருவாக்/.test(title)) return "MD";
  if (/explaining your beliefs/.test(t) || /நம்பிக்கைகளை விளக்/.test(title)) return "EB";
  if (/^talk\b/.test(t) || /^பேச்சு/.test(title)) return "T";
  return null;                                                   // a discussion or video: no student code
}

// What the person with the part needs at a glance: the setting and the lesson for
// a student part ("House to house · lmd lesson 1 point 3"), the verses for the reading.
function shortInfo(after, reading) {
  const tidy = (x) => x.replace(/\(\s+/g, "(").replace(/\s+([).,])/g, "$1");
  const calm = (x) => (/[a-z]/.test(x) || !/[A-Z]{3}/.test(x) ? x : x[0] + x.slice(1).toLowerCase());   // HOUSE TO HOUSE
  const t = tidy(text(after).replace(MINUTES, "").trim());
  if (reading) return t.length <= 80 ? t : t.slice(0, 80).replace(/\s\S*$/, "") + "…";
  const first = /^([^.]{3,40})\./.exec(t), ref = /\(([^()]{3,60})\)\s*$/.exec(t);
  return [first && calm(first[1].trim()), ref && ref[1].trim()].filter(Boolean).join(" · ");
}

// → { start, treasures, apply, living } or null when the page is not a meeting week
// (cover, Memorial reading schedule…). Every part is a numbered heading.
export function readWeek(html, issue) {
  const h1 = /<h1\b[^>]*>([\s\S]*?)<\/h1>/i.exec(html);
  const wheat = html.search(/dc-icon--wheat/), sheep = html.search(/dc-icon--sheep/);
  const start = h1 && weekStart(text(h1[1]), issue);
  if (!start || wheat < 0 || sheep < 0) return null;
  const out = { start, treasures: [], apply: [], living: [] };
  const heads = [...html.matchAll(/<h[23]\b[^>]*>([\s\S]*?)<\/h[23]>/gi)];
  heads.forEach((h, i) => {
    const n = /^\d+\.\s*(.+)$/.exec(text(h[1])); if (!n) return;
    const title = n[1].trim(), after = html.slice(h.index + h[0].length, heads[i + 1] ? heads[i + 1].index : h.index + 6000);
    const mm = MINUTES.exec(text(after)), part = { title, min: mm ? +mm[1] : null };
    if (h.index < wheat) {
      part.kind = /spiritual gems/i.test(title) || /புதையல்களைத் தோண்டி/.test(title) ? "gems" : /bible reading/i.test(title) || /பைபிள் வாசிப்/.test(title) ? "reading" : "talk";
      if (part.kind === "reading") part.info = shortInfo(after, true);
      out.treasures.push(part);
    } else if (h.index < sheep) { part.type = portionType(title); part.info = shortInfo(after, false); out.apply.push(part); }
    else { part.cbs = /congregation bible study/i.test(title) || /சபை பைபிள் படிப்/.test(title); out.living.push(part); }
  });
  return out.treasures.length && out.apply.length && out.living.length ? out : null;
}

/* ---- turning it into the app's weeks --------------------------------------- */
const clean = (o) => { for (const k of Object.keys(o)) if (o[k] == null || o[k] === "") delete o[k]; return o; };
const ROLE = { gems: "clm.gems", reading: "clm.student", talk: "clm.treasures" };
export function toParts(program) {
  return {
    treasures: program.treasures.map((p) => clean({ min: p.min, title: p.title, info: p.info, gender: "brother", role: ROLE[p.kind] })),
    apply: program.apply.map((p) => ({ ...clean({ min: p.min, title: p.title, info: p.info, role: "clm.student" }), type: p.type || null })),
    // reader:true marks the Bible Study before a reader is chosen (see clmSheet.js)
    living: program.living.map((p) => clean(p.cbs ? { min: p.min || 30, title: p.title, role: "clm.cbs.conductor", gender: "brother", cbs: true, reader: true }
      : { min: p.min, title: p.title, role: "clm.living", gender: "brother" })),
  };
}
export const newWeek = (id, date, hit) => clean({ id, date, chairman: null, openingPrayer: null, closingPrayer: null, image: hit.image || undefined, sections: toParts(hit.program) });

// Complete a week that already exists: only what is missing is added. A section
// whose number of parts differs was changed on purpose, so it is left alone.
// Returns the completed week, or null when there was nothing to add.
export function completeWeek(week, hit) {
  const next = JSON.parse(JSON.stringify(week)), from = toParts(hit.program);
  // old weeks point at a picture on a site our exports can't fetch from
  if (hit.image && (!next.image || /^https?:/.test(next.image))) next.image = hit.image;
  for (const key of ["treasures", "apply", "living"]) {
    const mine = (next.sections || {})[key] || [];
    if (mine.length !== from[key].length) continue;
    mine.forEach((p, i) => { for (const k of ["title", "min", "type", "info"]) if ((p[k] == null || p[k] === "") && from[key][i][k] != null) p[k] = from[key][i][k]; });
  }
  return JSON.stringify(next) === JSON.stringify(week) ? null : next;
}

/* ---- fetching --------------------------------------------------------------- */
const issues = new Map();     // "202701:TL" → Promise<Map(start → { program, image })| null>
function loadIssue(issue, lang) {
  const key = `${issue}:${lang}`;
  if (!issues.has(key)) issues.set(key, api.workbook(issue, lang).then((r) => {
    const weeks = new Map();
    for (const w of r.weeks || []) { const program = readWeek(w.html, issue); if (program) weeks.set(program.start, { program, image: w.image || null }); }
    return weeks;
  }).catch((e) => { issues.delete(key); if (e.status === 404) return null; throw e; }));
  return issues.get(key);
}

// The programme for each date: Map(date → { program, image }). Dates whose issue
// isn't out yet, or that have no meeting that week (the Memorial), are left out;
// `missing` says which dates have no issue at all. Tamil falls back to English.
export async function programmesFor(dates, lang = "ta") {
  const found = new Map(), missing = [];
  for (const date of dates) {
    const start = mondayOf(date); let any = false;
    for (const code of lang === "ta" ? ["TL", "E"] : ["E"]) {
      for (const issue of issuesFor(date)) {
        const weeks = await loadIssue(issue, code);
        if (!weeks) continue;
        any = true;
        if (weeks.has(start)) { found.set(date, weeks.get(start)); break; }
        if (weeks.size) break;                                   // right issue, no meeting that week
      }
      if (any) break;
    }
    if (!any) missing.push(date);
  }
  return { found, missing };
}

// Saved weeks are never added twice.
export function pendingWeekDates(existing, candidates) {
  const have = new Set(existing || []);
  return [...new Set(candidates || [])].filter((d) => !have.has(d)).sort((a, b) => a.localeCompare(b));
}

// The workbook page people can open in their own browser.
export function workbookPageUrl(date) {
  const m = mondayOf(date), i = +m.slice(5, 7) - 1;
  return `https://wol.jw.org/en/wol/library/r1/lp-e/all-publications/meeting-workbooks/life-and-ministry-meeting-workbook-${m.slice(0, 4)}/${MONTHS.en[i - (i % 2)]}`;
}
