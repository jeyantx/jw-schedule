// ============================================================================
// DAY PARTS — who already has something at the meeting of a date. The Audio/Video and
// Attendants screens show it under every date, put those people last in the name
// lists, and mark a name that is needed in two places.
//
// `main` parts keep someone on the platform or busy the whole time (chairman, talks,
// conductors, readers, and the other of these two schedules). Prayers and student
// parts are short: shown, but not marked as a clash.
// ============================================================================
import { store } from "../store.js";
import { word } from "../i18n.js";
import { kindFields, kindMeetingDays, sheetPrefs, isInfo, isOff } from "./boards.js";
import { weekSlots, partOf } from "./helper.js";

const SHORT = new Set(["opening", "closing", "reading", "student", "assistant", "speech"]);
const weekdayOf = (iso) => new Date(`${iso}T00:00:00`).getDay();
const weekStart = (iso) => { const d = new Date(`${iso}T00:00:00Z`); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); };

function midweekParts(w, lang) {
  return weekSlots(w).map((s) => ({ key: s.key, id: s.id, main: !SHORT.has(s.key), optional: !!s.optional, label: word(partOf(s.key).name, lang) }));
}
const weekendParts = (w, lang) => [["chairman", "weekend.chairman", w.chairman], ["speaker", "weekend.speaker", w.talk?.speaker],
  ["conductor", "role.weekend.wt.conductor", w.wt?.conductor], ["reader", "role.weekend.wt.reader", w.wt?.reader]].map(([key, name, id]) => ({ key, id: id || null, main: true, label: word(name, lang) }));

// The meetings of a date, as [{ kind, state, parts, text?, date? }]. state:
//   ok       parts = [{ key, id, main, label }], id null while nobody is chosen
//   empty    not one name for that date yet           hidden  not allowed to see it
//   moved    that week's midweek meeting is on `date`  none   no meeting that day
//   info     only a text that day (`text`), such as a convention, perhaps with a chairman
// `kind` is the schedule asking, which is left out itself.
export function dayMeetings(kind, date, lang) {
  if (!date) return [];
  const prefs = sheetPrefs(), day = weekdayOf(date), out = [];
  const clm = store.get("clm"), week = clm.find((w) => w.date === date), skip = (prefs.clmSkip || []).includes(date);
  if (week || kindMeetingDays("clm", prefs).includes(day)) {
    const moved = !week && !skip && clm.find((w) => w.date && weekStart(w.date) === weekStart(date));
    out.push(!store.canReadKind("clm") ? { kind: "clm", state: "hidden", parts: [] }
      : week ? { kind: "clm", state: "ok", parts: midweekParts(week, lang) }
      : skip ? { kind: "clm", state: "none", parts: [] }
      : moved ? { kind: "clm", state: "moved", date: moved.date, parts: [] } : { kind: "clm", state: "empty", parts: [] });
  }
  const end = store.get("weekend").filter((w) => w.date === date), rec = end.find((w) => !isOff(w)) || end[0];
  if (rec || kindMeetingDays("weekend", prefs).includes(day)) {
    out.push(!store.canReadKind("weekend") ? { kind: "weekend", state: "hidden", parts: [] }
      : !rec ? { kind: "weekend", state: "empty", parts: [] }
      : isOff(rec) ? { kind: "weekend", state: "none", parts: [] }
      : isInfo(rec) ? { kind: "weekend", state: "info", text: rec.info, parts: rec.infoChair ? weekendParts({ chairman: rec.infoChair }, lang).slice(0, 1) : [] } : { kind: "weekend", state: "ok", parts: weekendParts(rec, lang) });
  }
  for (const m of out) if (m.state === "ok" && !m.parts.some((p) => p.id)) Object.assign(m, { state: "empty", parts: [] });
  // the other duty of the same meeting
  const other = kind === "av" ? "attendant" : "av", duty = store.get(other).find((r) => r.date === date);
  if (duty && store.canReadKind(other)) {
    const parts = kindFields(other, prefs, lang).filter((f) => f.type === "person" && duty[f.key]).map((f) => ({ key: f.key, id: duty[f.key], main: true, label: f.label }));
    if (parts.length) out.push({ kind: other, state: "ok", parts });
  }
  return out;
}

// Who is busy: id → { main, labels, top } (`top`: the one to name when there is room
// for one), from those meetings and (for the name lists)
// from the other places of the same record: `rest` = [{ id, label }].
export function busyPeople(meetings, rest = []) {
  const by = new Map();
  const add = (id, label, main) => { const b = by.get(id) || { main: false, labels: [] }; if (!b.labels.includes(label)) b.labels.push(label); if (!b.top || (main && !b.main)) b.top = label; b.main = b.main || main; by.set(id, b); };
  for (const m of meetings) for (const p of m.parts) if (p.id) add(p.id, p.label, p.main);
  for (const r of rest) if (r.id) add(r.id, r.label, true);
  return by;
}

// The parts of one meeting for showing: same label together, the main ones first as
// they come, then the short ones that have a name. `skip(id)` leaves people out.
export function partLines(meeting, skip = () => false) {
  const lines = { main: [], short: [] };
  for (const p of meeting.parts) {
    if (!p.id && (!p.main || p.optional)) continue;
    if (p.id && !p.main && skip(p.id)) continue;
    const list = p.main ? lines.main : lines.short, line = list.find((l) => l.label === p.label) || list[list.push({ label: p.label, ids: [] }) - 1];
    if (!p.id || !line.ids.includes(p.id)) line.ids.push(p.id);
  }
  return lines;
}
