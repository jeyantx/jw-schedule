// ============================================================================
// CHANGE TEXT — a change (see changes.js) in words: on which screen, where, and what,
// such as "Midweek Meeting · December 2 · part 5" and "ND removed: Sr. …".
// ============================================================================
import { store } from "../store.js";
import { getLang, getContentLang, t, word, roleLabel } from "../i18n.js";
import { shortDate, monthName } from "../state.js";
import { displayName, pubLabel, groupLabel, kindFields, avParts, avPartName } from "./boards.js";
import { weekSlots, partOf } from "./helper.js";
import { diffDoc, same } from "./changes.js";

const DATE = { cleaning: "weekOf" };
const LISTS = ["clm", "weekend", "av", "cleaning", "fsm", "attendant", "publishers", "groups"];

// → { kind, where, lines: [text], date, route }. `kind` names the screen.
export function describe(entry) {
  const d = words(entry);
  return d.lines.length ? d : { ...d, lines: [getLang() === "ta" ? "மாற்றப்பட்டது" : "Changed"] };
}
function words(entry) {
  const L = (ta, en) => (getLang() === "ta" ? ta : en), lang = getLang(), clang = getContentLang();
  const empty = L("காலி", "empty"), who = (id) => (id ? displayName(id, undefined, clang) : empty), txt = (v) => (v == null || v === "" ? empty : String(v));
  const step = (label, b, a, show = txt) => `${label}: ${show(b)} → ${show(a)}`;
  const set = entry.sets.find((s) => LISTS.includes(s.kind) && s.changes.length) || entry.sets.find((s) => s.changes.length) || entry.sets[0];
  const { kind, changes } = set;
  if (!changes.length) return { kind, route: kind, where: "", lines: [L("பெரிய மாற்றம் (காப்பு நகலை மீட்டது போன்றது)", "A large change, such as restoring a backup")], date: null };
  const ids = [...new Set(changes.map((c) => c.p[0]).filter((k) => k?.startsWith("#")))];
  const nd = (label, b = [], a = []) => [...b.filter((x) => !a.some((y) => same(x, y))).map((x) => `${L("ND நீக்கப்பட்டது", "ND removed")}: ${who(x.id)}${label(x)}`), ...a.filter((x) => !b.some((y) => same(x, y))).map((x) => `${L("ND சேர்க்கப்பட்டது", "ND added")}: ${who(x.id)}${label(x)}`)];

  /* ---- settings, wording, entries with only a month ---- */
  if (kind === "meta") {
    const at = (k) => changes.filter((c) => c.p[0] === k), notes = at("portionNotes");
    if (notes.length) return { kind: "portions", route: "portions", where: "", date: null, lines: notes.flatMap((c) => (Array.isArray(c.b || c.a) ? nd((x) => ` · ${monthName(new Date(`${x.ym}-01T00:00:00`), lang)}`, c.b, c.a) : [L("ND மாற்றப்பட்டது", "ND changed")])) };
    if (at("texts").length) return { kind: "texts", route: "texts", where: "", date: null, lines: at("texts").map((c) => { const say = (v) => (v && typeof v === "object" ? [v.ta, v.en].filter(Boolean).join(" / ") : v); return c.p.length > 1 ? `${say(c.b) || L("முதலில் இருந்தது", "as it was")} → ${say(c.a) || L("முதலில் இருந்தது", "as it was")}` : L("சொற்கள் மாற்றப்பட்டன", "Wording changed"); }) };
    const key = (c) => (c.p[0] === "sheet" ? c.p[1] : c.p[0]);
    const NAME = { avParts: [L("ஒலி / ஒளி வேலைகள்", "Audio / video parts"), "av"], clmNotes: [L("தாளின் குறிப்புகள்", "Notes on the sheet"), "clm"], clmSkip: [L("கூட்டம் இல்லாத தேதிகள்", "Dates without a meeting"), "clm"], congNames: [L("சபையின் பெயர்", "Congregation's name"), "settings"], guidelines: [L("அட்டவணைக் குறிப்புகள்", "Guidelines"), "settings"] };
    const first = NAME[key(changes[0])];
    const lines = [...new Set(changes.map((c) => { const n = (NAME[key(c)] || [t("settings")])[0]; if (key(c) !== "clmSkip") return n;
      const b = c.b || [], a = c.a || []; return `${n}: ${[...b.filter((d) => !a.includes(d)).map((d) => `− ${shortDate(d, lang)}`), ...a.filter((d) => !b.includes(d)).map((d) => `+ ${shortDate(d, lang)}`)].join(", ")}`; }))];
    return { kind: first ? first[1] : "settings", route: first ? first[1] : "settings", where: first && first[1] !== "settings" ? t("settings") : "", lines, date: null };
  }

  const now = store.get(kind), rec = (id) => { const whole = changes.find((c) => c.p.length === 1 && c.p[0] === id); return now.find((r) => `#${r.id}` === id) || (whole && (whole.a || whole.b)) || {}; };
  const added = changes.filter((c) => c.p.length === 1 && c.b === undefined), removed = changes.filter((c) => c.p.length === 1 && c.a === undefined);
  const title = (r) => (kind === "publishers" ? pubLabel(r, clang) : kind === "groups" ? groupLabel(r, clang) : shortDate(r[DATE[kind] || "date"], lang));
  const date = ids.map((id) => rec(id)[DATE[kind] || "date"]).filter(Boolean).sort()[0] || null;

  /* ---- several records at once ---- */
  if (ids.length > 1 && !(kind === "weekend" && new Set(ids.map((id) => rec(id).date)).size === 1)) {
    const n = (k, ta, en) => (k ? L(`${k} ${ta}`, `${k} ${en}`) : null), other = ids.length - added.length - removed.length;
    return { kind, route: kind, where: ids.slice(0, 3).map((id) => title(rec(id))).join(", ") + (ids.length > 3 ? "…" : ""), date, lines: [[n(added.length, "சேர்க்கப்பட்டன", "added"), n(removed.length, "நீக்கப்பட்டன", "deleted"), n(other, "மாற்றப்பட்டன", "changed")].filter(Boolean).join(", ")] };
  }

  const r = rec(ids[0]), out = { kind, route: kind, where: title(r), date, lines: [] }, gone = removed.length && !added.length;
  /* ---- people and groups ---- */
  if (kind === "publishers" || kind === "groups") {
    if (added.length) return { ...out, lines: [L("சேர்க்கப்பட்டது", "Added")] };
    if (gone) return { ...out, lines: [L("நீக்கப்பட்டது", "Deleted")] };
    const group = (id) => groupLabel(store.get("groups").find((g) => g.id === id), clang) || L("குழு இல்லை", "no group"), yes = (v) => (v ? L("ஆம்", "yes") : L("இல்லை", "no"));
    const FIELD = { name: t("name"), nameEn: t("nameEn"), gender: t("gender"), baptized: t("baptized"), exempt: t("exempt"), overseerId: t("overseer"), assistantId: t("assistant") };
    out.lines = changes.flatMap((c) => { const k = c.p[1];
      if (k === "roles") return [...(c.a || []).filter((x) => !(c.b || []).includes(x)).map((x) => `${L("பொறுப்பு சேர்க்கப்பட்டது", "Role added")}: ${roleLabel(x, lang)}`), ...(c.b || []).filter((x) => !(c.a || []).includes(x)).map((x) => `${L("பொறுப்பு நீக்கப்பட்டது", "Role removed")}: ${roleLabel(x, lang)}`)];
      if (k === "active") return [c.a === false ? t("inactive") : L("மீண்டும் சபையில் சேர்க்கப்பட்டார்", "Back in the congregation")];
      if (k === "groupId") return [step(t("group"), c.b, c.a, group)];
      return [step(FIELD[k] || k, c.b, c.a, ["baptized", "exempt"].includes(k) ? yes : k === "gender" ? (v) => (v ? t(v) : empty) : ["overseerId", "assistantId"].includes(k) ? who : txt)]; });
    return out;
  }

  /* ---- a midweek week ---- */
  if (kind === "clm") {
    if (added.length) return { ...out, lines: [L("வாரம் சேர்க்கப்பட்டது", "Week added")] };
    if (gone) return { ...out, lines: [L("வாரம் நீக்கப்பட்டது", "Week deleted")] };
    const s = r.sections || {}, no = (c) => (c.p[1] !== "sections" || c.p.length < 4 ? 0 : Number(c.p[3]) + 1 + (c.p[2] === "treasures" ? 0 : (s.treasures || []).length) + (c.p[2] === "living" ? (s.apply || []).length : 0));
    const slots = r.sections ? weekSlots(r) : [], numbers = [...new Set(changes.map(no).filter(Boolean))];
    if (numbers.length === 1) out.where += ` · ${L(`பகுதி ${numbers[0]}`, `part ${numbers[0]}`)}`;
    const TOP = { chairman: word("sheet.chairman", clang), openingPrayer: word("role.clm.opening", clang), closingPrayer: word("role.clm.closing", clang) };
    const rank = { assignee: 0, assistant: 1, reader: 1, nd: 2, title: 3 }, last = (c) => c.p.at(-1);
    out.lines = [...changes].sort((a, b) => (rank[last(a)] ?? (a.p.length === 2 ? 0 : 5)) - (rank[last(b)] ?? (b.p.length === 2 ? 0 : 5))).flatMap((c) => { const k = last(c), pre = numbers.length > 1 && no(c) ? `${no(c)}. ` : "";
      if (TOP[k]) return [step(TOP[k], c.b, c.a, who)];
      if (["assignee", "assistant", "reader"].includes(k)) { const slot = slots.find((x) => x.path === c.p.slice(1).join(".")); return [pre + step(slot ? word(partOf(slot.key).name, clang) : t(k), c.b === true ? null : c.b, c.a === true ? null : c.a, who)]; }
      if (k === "nd") return nd((x) => (x.slot === "assistant" ? ` (${t("assistant")})` : ""), c.b, c.a).map((x) => pre + x);
      if (k === "title") return [pre + step(L("தலைப்பு", "Title"), c.b, c.a)];
      if (k === "type") return [pre + step(L("வகை", "Type"), c.b, c.a)];
      if (k === "min") return [pre + step(word("sheet.min", clang), c.b, c.a)];
      if (k === "date") return [step(t("date"), c.b, c.a, (d) => (d ? shortDate(d, lang) : empty))];
      if (k === "image") return [L("படம் மாற்றப்பட்டது", "Picture changed")];
      if (k === "tint") return [L("நிறம் மாற்றப்பட்டது", "Colour changed")];
      if (c.p.includes("vol")) return [pre + (c.a ? t("isVolunteer") : L("“தானாக முன்வந்தவர்” நீக்கப்பட்டது", "No longer marked as a volunteer"))];
      if (["treasures", "apply", "living"].includes(k)) return [(c.a || []).length > (c.b || []).length ? L("பகுதி சேர்க்கப்பட்டது", "Part added") : (c.a || []).length < (c.b || []).length ? L("பகுதி நீக்கப்பட்டது", "Part removed") : L("பகுதிகள் மாற்றப்பட்டன", "Parts changed")];
      return []; });
  } else {
    /* ---- a date of the other schedules ---- */
    if (gone) return { ...out, lines: [L("இந்தத் தேதியின் விவரங்கள் நீக்கப்பட்டன", "Entry deleted")] };
    const W = { chairman: "weekend.chairman", "talk.speaker": "weekend.speaker", "talk.theme": "weekend.talk", "wt.conductor": "weekend.conductor", "wt.reader": "weekend.reader", infoChair: "weekend.chairman" };
    const fields = kind === "weekend" ? [] : kindFields(kind, undefined, clang);
    const old = kind === "av" ? avParts(undefined, { all: true }) : [];
    // the first thing filled in also makes the date's record
    const fine = added.length ? added.flatMap((c) => diffDoc([removed.find((x) => x.b.date === c.a.date)?.b || { id: c.a.id, [DATE[kind] || "date"]: c.a[DATE[kind] || "date"] }].map((b) => ({ ...b, id: c.a.id })), [c.a])) : changes;
    out.lines = fine.flatMap((c) => { const key = c.p.slice(1).join("."), f = fields.find((x) => x.key === key);
      if (key === "off") return [c.a ? L("கூட்டம் நீக்கப்பட்டது", "Meeting deleted") : L("கூட்டம் மீட்கப்பட்டது", "Meeting brought back")];
      if (key === "info") return [c.a == null ? L("வழக்கமான கூட்டமாக மாற்றப்பட்டது", "Back to a normal meeting") : `${L("தகவல் வாரம்", "Information week")}: ${c.a}`];
      if (["talk", "wt"].includes(key)) return diffDoc([{ id: 1, ...(c.b || {}) }], [{ id: 1, ...(c.a || {}) }]).filter((x) => W[`${key}.${x.p[1]}`]).map((x) => step(word(W[`${key}.${x.p[1]}`], clang), x.b, x.a, x.p[1] === "theme" ? txt : who));
      if (W[key]) return [step(word(W[key], clang), c.b, c.a, key === "talk.theme" ? txt : who)];
      if (key === "talk.number") return [step(L("பேச்சு எண்", "Talk number"), c.b, c.a)];
      if (key === "talk.speakerCong") return c.a ? [step(L("பேச்சாளரின் சபை", "Speaker's congregation"), c.b, c.a)] : [];
      if (key === "date" || key === "weekOf") return [step(t("date"), c.b, c.a, (d) => (d ? shortDate(d, lang) : empty))];
      if (f) return [f.type === "check" ? `${f.label}: ${c.a ? L("ஆம்", "yes") : L("இல்லை", "no")}` : step(f.label, c.b, c.a, f.type === "person" ? who : f.type === "group" ? (v) => groupLabel(store.get("groups").find((g) => g.id === v), clang) || empty : txt)];
      const part = old.find((p) => key === p.key || key.startsWith(`${p.key}_`)); return part ? [step(avPartName(part, clang), c.b, c.a, who)] : []; });
  }
  return out;
}
