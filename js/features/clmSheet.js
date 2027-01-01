// ============================================================================
// CLM export — adapter from the app's week model to the sheet template library
// (clmTemplate.js renders the exact reference design; this file only maps data).
// ============================================================================
import { fmtDate, monthName } from "../state.js";
import { renderClmSheet } from "./clmTemplate.js";
import { CLM_SECTIONS } from "../config.js";
import { word } from "../i18n.js";

const readerId = (p) => (typeof p.reader === "string" ? p.reader : null);
const isCbs = (p) => p.cbs === true || p.reader === true || readerId(p) != null;

// Single week (WhatsApp reminder) — same design, no title row / notes.
export const buildClmWeekHtml = (week, opts = {}) =>
  buildClmHtml([week], { congName: "", month: new Date(week.date + "T00:00:00"), lang: opts.lang || "ta", ...opts, header: false, footer: false, orientation: "portrait" });

// Heading shared by the on-screen sheet and the export.
// "{name}" in the wording stands for the congregation; without one, it goes together
// with the word or dash that joins it to the rest.
export const clmTitle = (congName, lang) => {
  const line = word("sheet.title", lang);
  return (congName ? line.replace(/\{name\}/g, congName) : line.replace(/\{name\}(\s*சபையின்)?\s*[-–—]?\s*/g, "")).trim();
};

export function buildClmHtml(weeks, { congName, month, lang, name, pubs, notes, icons, tints, header, footer, orientation }) {
  // Display name with Br./Sr. prefix when we can resolve gender; else raw name.
  const disp = (id) => {
    if (!id) return "";
    const p = (pubs || []).find((x) => x.id === id);
    if (!p) return name ? name(id) : String(id);
    const raw = (lang === "en" ? (p.nameEn || p.name) : (p.name || p.nameEn)) || "";
    const prefix = p.gender === "sister" ? "Sr." : "Br.";
    return raw.startsWith("Br.") || raw.startsWith("Sr.") ? raw : `${prefix} ${raw}`;
  };
  const main = (p) => (p.assignee ? disp(p.assignee) : (p.title || ""));

  const sorted = [...weeks].sort((a, b) => (a.date || "").localeCompare(b.date || ""));
  const data = {
    title: clmTitle(congName, lang),
    month: monthName(month, lang),
    labels: Object.fromEntries(["min", "chairman", "prayer", "reading", "note"].map((k) => [k, word(`sheet.${k}`, lang)])),
    sectionTitles: Object.fromEntries(CLM_SECTIONS.map((x) => [x.key === "apply" ? "ministry" : x.key, word(`sheet.${x.key}`, lang)])),
    icons, tints, notes, header, footer, orientation,
    weeks: sorted.map((w) => {
      const secs = w.sections || {};
      const living = secs.living || [];
      // A week without a Bible Study (circuit overseer's visit) closes with its
      // last part in that row, rather than printing an extra, empty numbered part.
      const cbsPart = living.find(isCbs) || (living.length > 1 ? living[living.length - 1] : null);
      const livingParts = living.filter((p) => p !== cbsPart && !isCbs(p));
      return {
        date: fmtDate(w.date, lang),
        image: w.image,
        tint: w.tint,   // per-week theme colour → clmTemplate honours w.tint first
        chairman: disp(w.chairman),
        openingPrayer: disp(w.openingPrayer),
        closingPrayer: disp(w.closingPrayer),
        treasures: (secs.treasures || []).map((p) => ({ min: p.min, text: main(p) + (p.assistant ? ` (${disp(p.assistant)})` : "") })),
        ministry: (secs.apply || []).map((p) => (p.assistant
          ? { min: p.min, student: main(p), assistant: disp(p.assistant) }
          : { min: p.min, text: main(p) })),
        living: livingParts.map((p) => ({ min: p.min, text: main(p) })),
        cbs: cbsPart
          ? { min: cbsPart.min ?? 30, conductor: main(cbsPart), reader: disp(readerId(cbsPart)) }
          : { min: 30, conductor: "", reader: "" },
      };
    }),
  };
  return renderClmSheet(data);
}
