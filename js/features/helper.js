// ============================================================================
// HELPER — who is next for each midweek part. Pure functions over the saved weeks;
// the Helper panel, the name lists on the sheet and a person's history all use them,
// so they always agree.
//
// Each part is looked at on its own: being reader last week says nothing about when
// someone last had the gems. What the congregation's own weeks show is built in:
// the chairman closes with prayer, students are paired brother/brother or
// sister/sister, pairs are rarely repeated, and nobody has two parts on one day.
// ============================================================================
import { isDiscussion } from "./ndPortions.js";

// In meeting order. `role` is the tick on the person's page that lets them do it.
export const PARTS = [
  { key: "chairman", role: "clm.chairman", name: "role.clm.chairman" },
  { key: "opening", role: "clm.prayer", name: "role.clm.opening" },
  { key: "talk", role: "clm.treasures", name: "role.clm.treasures" },
  { key: "gems", role: "clm.gems", name: "role.clm.gems" },
  { key: "reading", role: "clm.student", name: "sheet.bible", gender: "brother", student: true },
  { key: "student", role: "clm.student", name: "role.clm.student", student: true },
  { key: "assistant", role: "clm.student", name: "role.clm.assistant", student: true },
  { key: "speech", role: "clm.student", name: "role.clm.speech", gender: "brother", student: true },
  { key: "discussion", role: "clm.living", name: "part.D" },
  { key: "living", role: "clm.living", name: "role.clm.living" },
  { key: "cbs", role: "clm.cbs.conductor", name: "role.clm.cbs.conductor" },
  { key: "reader", role: "clm.cbs.reader", name: "role.clm.cbs.reader" },
  { key: "closing", role: "clm.prayer", name: "role.clm.closing" },
];
export const partOf = (key) => PARTS.find((p) => p.key === key);
const PRAYER = new Set(["opening", "closing"]);

const isCbs = (p) => !!p && (!!p.cbs || p.reader === true || typeof p.reader === "string" || p.role === "clm.cbs.conductor");
const isTopic = (p) => !p.assignee && /local needs|சபை(யின்)?த?்? ?தேவை/i.test(p.title || "");

// Every place of a week: { key, path, id, no?, code?, title?, partner?, optional? }.
// `optional` ones may stay empty (an assistant for a part that is often done alone).
export function weekSlots(w) {
  const s = w.sections || {}, out = [{ key: "chairman", path: "chairman", id: w.chairman }, { key: "opening", path: "openingPrayer", id: w.openingPrayer }];
  let no = 0;
  (s.treasures || []).forEach((p, i) => { no++; out.push({ key: ["talk", "gems", "reading"][i] || "talk", path: `sections.treasures.${i}.assignee`, id: p.assignee, no, title: p.title, code: i === 2 ? "BR" : undefined, part: p, slot: "assignee" }); });
  (s.apply || []).forEach((p, i) => {
    no++; const at = `sections.apply.${i}`, base = { no, title: p.title, code: p.type || undefined, part: p };
    if (isDiscussion(p)) return out.push({ ...base, key: "discussion", code: "D", path: `${at}.assignee`, id: p.assignee, slot: "assignee" });
    out.push({ ...base, key: p.type === "T" ? "speech" : "student", path: `${at}.assignee`, id: p.assignee, partner: p.assistant, slot: "assignee" });
    if (p.type !== "T" || p.assistant) out.push({ ...base, key: "assistant", path: `${at}.assistant`, id: p.assistant, partner: p.assignee, slot: "assistant", optional: !["SC", "FU", "MD"].includes(p.type) });
  });
  (s.living || []).forEach((p, i) => {
    no++; const at = `sections.living.${i}`, reader = typeof p.reader === "string" ? p.reader : null;
    if (!isCbs(p)) return out.push({ key: "living", path: `${at}.assignee`, id: p.assignee, no, title: p.title, optional: isTopic(p) });
    out.push({ key: "cbs", path: `${at}.assignee`, id: p.assignee, no, title: p.title }, { key: "reader", path: `${at}.reader`, id: reader, no });
  });
  out.push({ key: "closing", path: "closingPrayer", id: w.closingPrayer });
  return out.map((x) => ({ ...x, id: x.id || null, date: w.date, weekId: w.id }));
}

// Places still to fill in the given weeks, oldest first.
export const openSlots = (weeks, key = null) => weeks.flatMap(weekSlots).filter((s) => !s.id && !s.optional && (!key || s.key === key)).sort((a, b) => (a.date || "").localeCompare(b.date || ""));

// Everything people have done or are down for: pubId → [slot…], oldest first. Not
// done (ND) entries come along marked `nd`; they never count as a turn.
export function midweekRecords(clm) {
  const by = {}, add = (id, r) => (by[id] || (by[id] = [])).push(r);
  for (const w of [...clm].filter((x) => x.date).sort((a, b) => a.date.localeCompare(b.date))) for (const s of weekSlots(w)) {
    if (s.id) add(s.id, { ...s, vol: !!(s.part && s.part.vol && s.part.vol[s.slot]) });
    if (s.slot) for (const r of (s.part && s.part.nd) || []) if (r.slot === s.slot) add(r.id, { ...s, id: r.id, partner: null, nd: true });
  }
  return by;
}

const DAY = 864e5, days = (a, b) => Math.round((Date.parse(a) - Date.parse(b)) / DAY);

// Last time, next time and how often for one kind of part, seen from `date`.
export function turns(records, key, date) {
  const mine = records.filter((r) => !r.nd && (key === "all" || r.key === key));
  const last = mine.filter((r) => r.date < date).at(-1)?.date || null, next = mine.find((r) => r.date >= date)?.date || null;
  const gaps = [last && days(date, last), next && days(next, date)].filter((x) => x != null);
  return { last, next, gap: gaps.length ? Math.min(...gaps) : null, year: mine.filter((r) => Math.abs(days(date, r.date)) <= 365).length };
}

// Who to ask for a part, best first. Each: { p, last, next, gap, year, why, tier }.
//   tier 0  free          1  better not yet (why: recent | together | teaches)
//        2  has a part that day (why: busy)   3  exempt
// `slot` is the place being filled, when there is one.
export function rankFor(key, { clm, pubs, date, slot = null, gender = null, nearDays = 21 }) {
  const part = partOf(key) || { role: null }, by = midweekRecords(clm), week = slot && clm.find((w) => w.id === slot.weekId);
  const mate = slot && slot.partner ? pubs.find((p) => p.id === slot.partner) : null;
  const sex = part.gender || (mate ? mate.gender || "brother" : gender);
  const chair = key === "closing" && week ? week.chairman : null;
  const list = pubs.filter((p) => p.active !== false && p.id !== (mate && mate.id) && (!sex || (p.gender || "brother") === sex) && (!part.role || (p.roles || []).includes(part.role) || p.id === chair));
  return list.map((p) => {
    const mine = (by[p.id] || []).filter((r) => !slot || r.weekId !== slot.weekId || r.path !== slot.path), t = turns(mine, key, date), done = mine.filter((r) => !r.nd);
    // how long without anything of the sort settles ties
    const any = turns(part.student ? mine.filter((r) => partOf(r.key).student) : mine, "all", date).gap;
    const out = { p, ...t, any, tier: p.exempt ? 3 : 0, why: p.exempt ? { kind: "exempt" } : null };
    const nd = mine.filter((r) => r.nd && r.key === key).at(-1);
    if (nd && (!t.last || nd.date >= t.last)) out.nd = nd.date;
    if (p.id === chair) return { ...out, tier: -1, why: { kind: "chairman" } };
    if (p.exempt) return out;
    // a prayer besides another part is usual (though the chairman doesn't open); two parts aren't
    const clash = (r) => (PRAYER.has(key) ? PRAYER.has(r.key) || (key === "opening" && r.key === "chairman") : !PRAYER.has(r.key));
    const same = slot && done.find((r) => r.date === date && clash(r));
    if (same) return { ...out, tier: 2, why: { kind: "busy", slot: same } };
    const near = part.student ? done.filter((r) => partOf(r.key).student && Math.abs(days(date, r.date)) <= nearDays).sort((a, b) => Math.abs(days(date, a.date)) - Math.abs(days(date, b.date)))[0] : null;
    if (near) return { ...out, tier: 1, why: { kind: "recent", slot: near } };
    // those who give the talks seldom have a student part: after the students themselves
    if (part.student && (p.roles || []).some((r) => r === "clm.treasures" || r === "clm.chairman")) return { ...out, tier: 1, why: { kind: "teaches" } };
    const together = mate && done.filter((r) => r.partner === mate.id && Math.abs(days(date, r.date)) <= 365).at(-1);
    if (together) return { ...out, tier: 1, why: { kind: "together", slot: together } };
    return out;
  }).sort((a, b) => a.tier - b.tier || (b.gap ?? 1e9) - (a.gap ?? 1e9) || (b.any ?? 1e9) - (a.any ?? 1e9) || a.year - b.year);
}

// Twelve months around a date, for the little row of squares: 2 this part, 1 another, 0 nothing.
export function monthStrip(records, key, date) {
  const y = +date.slice(0, 4), m = +date.slice(5, 7) - 1;
  return Array.from({ length: 12 }, (_, i) => {
    const d = new Date(y, m - 10 + i, 1), ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const here = records.filter((r) => !r.nd && r.date.startsWith(ym));
    return { ym, mark: here.some((r) => key === "all" || r.key === key) ? 2 : here.length ? 1 : 0, n: here.length };
  });
}
