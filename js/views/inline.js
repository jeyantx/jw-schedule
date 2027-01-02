// ============================================================================
// INLINE TABLE EDITING — shared by every ruled schedule (weekend, A/V, cleaning,
// field service, attendants): click a cell, choose, done. Also the row pieces
// they have in common (date block, ⋯ menu, remove-with-undo).
// ============================================================================
import { store } from "../store.js";
import { getLang, t } from "../i18n.js";
import { el, icon, combo, undoToast } from "../ui.js";
import { S, shortDate, weekdayName, todayIso } from "../state.js";
import { pubLabel, groupLabel } from "../features/boards.js";
import { pickOptions } from "../features/intelligence.js";

// "Br. Name" never breaks after the "Br."
const keepTitle = (s) => String(s).replace(/^(Br|Sr)\. /, "$1.\u00a0");

// A table cell that turns into its editor when clicked. `key` lets the shell put
// keyboard focus back on the same cell after the screen re-renders.
// `clash` says, in words under the name, why a flagged name needs a second look.
// With `onOpen` the cell is only chosen (`on`); the name is picked somewhere else.
export function cell({ key, label, text, sub, clash, canEdit, flag, editor, on = false, onOpen = null }) {
  const show = [text ? el("span", { class: "ta" }, keepTitle(text)) : el("span", { class: "void" }, canEdit ? icon("plus", 14) : "—"),
    sub ? el("span", { class: "sub ta" }, sub) : null, clash ? el("span", { class: "sub ta clash" }, clash) : null];
  if (!canEdit) return el("div", { class: "ecell static" }, show);
  const host = el("div", { class: "ehost" });
  const btn = el("button", { class: `ecell ${flag ? "flag" : ""} ${on ? "on" : ""}`, type: "button", title: flag || null, "aria-current": on ? "true" : null, dataset: { fk: key },
    "aria-label": `${label}: ${text || t("unassigned")}${clash ? ` (${clash})` : ""}`, onClick: () => (onOpen ? onOpen() : open()) }, show);
  const restore = () => host.replaceChildren(btn);
  const open = () => { S.focusKey = key; host.replaceChildren(editor(() => { restore(); })); };
  restore();
  return host;
}

export function personPicker({ role, date, current, gender = null, taken = null, names = getLang(), allowFree = false, placeholder, onPick, onCancel, autofocus = true, freeOnBlur = false }) {
  const lang = getLang();
  return combo({
    options: pickOptions(role, { date, current, gender, taken, label: (p) => (taken ? pubLabel(p, names).replace(/^(Br|Sr)\.\s*/, "") : pubLabel(p, lang)), busyLabel: t, dateLabel: (d) => shortDate(d, lang),
      text: { unmarked: t("notMarked"), exempt: t("exempt"), never: t("neverYet") } }),
    heads: taken && { free: [lang === "ta" ? "நியமிக்கலாம்" : "Free", lang === "ta" ? "கடைசியாக" : "Last time"], busy: [lang === "ta" ? "இந்தக் கூட்டத்தில் பகுதி உள்ளவர்கள்" : "Busy at this meeting"] },
    value: current || null, placeholder: placeholder || t("assign"), allowFree, freeOnBlur, autofocus, onCancel,
    onSelect: (v) => { if (onCancel && v === current) return onCancel(); onPick(v); },
  });
}

export function groupPicker({ current, onPick, onCancel }) {
  const lang = getLang();
  return combo({ options: store.get("groups").map((g) => ({ value: g.id, label: groupLabel(g, lang), alt: `${g.name || ""} ${g.nameEn || ""}` })),
    value: current || null, placeholder: t("group"), autofocus: true, onCancel, onSelect: (v) => (v === current ? onCancel() : onPick(v)) });
}

// Plain text with the values used before as suggestions.
export function textEditor({ value = "", suggestions = [], placeholder = "", onSave, onCancel }) {
  const id = `dl${Math.random().toString(36).slice(2)}`;
  const inp = el("input", { class: "input ta", value, placeholder, autocomplete: "off" });
  if (suggestions.length) inp.setAttribute("list", id);
  let done = false;
  const finish = (save) => { if (done) return; done = true; const v = inp.value.trim(); if (save && v !== value) onSave(v); else onCancel(); };
  inp.addEventListener("blur", () => finish(true));
  inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); finish(true); } else if (e.key === "Escape") { e.stopPropagation(); finish(false); } });
  setTimeout(() => { inp.focus({ preventScroll: true }); inp.select(); }, 0);
  return el("div", {}, inp, suggestions.length ? el("datalist", { id }, suggestions.map((s) => el("option", { value: s }))) : null);
}

// Most-used values of a text field first.
export function pastValues(records, get) {
  const n = new Map();
  records.forEach((r) => { const v = get(r); if (v) n.set(v, (n.get(v) || 0) + 1); });
  return [...n].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([v]) => v);
}

// Tinted date block: big day number + weekday, as on the printed boards.
export function dateBlock(iso, lang, { withMonth = false } = {}) {
  const today = todayIso();
  return el("div", { class: "dblock" },
    el("b", {}, withMonth ? shortDate(iso, lang) : String(Number(iso.slice(8)))),
    el("span", {}, weekdayName(iso, lang)),
    iso === today ? el("em", {}, t("today")) : null);
}

// Insert or replace one record of a schedule.
export function saveRecord(kind, rec) {
  const arr = store.get(kind).slice(), i = arr.findIndex((x) => x.id === rec.id);
  if (i >= 0) arr[i] = rec; else arr.push(rec);
  store.set(kind, arr);
}
export function removeRecord(kind, rec, label) {
  store.set(kind, store.get(kind).filter((x) => x.id !== rec.id));
  undoToast(`${t("removed")} · ${label}`, () => { if (!store.get(kind).some((x) => x.id === rec.id)) saveRecord(kind, rec); });
}
