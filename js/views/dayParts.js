// ============================================================================
// WHO IS BUSY, SHOWN — for the Audio/Video and Attendants screens. On a wide screen a
// panel beside the table: the chosen date's parts, and who is free for the chosen
// place. On smaller ones the same list of parts folds out under each date.
// ============================================================================
import { store } from "../store.js";
import { getLang, t } from "../i18n.js";
import { el, icon } from "../ui.js";
import { S, shortDate, weekdayName } from "../state.js";
import { displayName } from "../features/boards.js";
import { tile } from "../features/kinds.js";
import { partLines, busyPeople } from "../features/dayParts.js";

// Everyone here is a brother with a duty: the "Br." would only repeat itself.
export const bare = (s) => String(s || "").replace(/^(Br|Sr)\.\s*/, "");
const say = () => { const ta = getLang() === "ta"; return (a, b) => (ta ? a : b); };

// Is there room for the panel? The screen is drawn again when that changes.
const wide = typeof matchMedia === "function" ? matchMedia("(min-width: 1181px)") : null;
export const hasRoom = () => !!(wide && wide.matches);
wide?.addEventListener?.("change", () => S.refresh());

const sisters = () => { const ids = new Set(store.get("publishers").filter((p) => p.gender === "sister").map((p) => p.id)); return (id) => ids.has(id); };   // their student parts don't matter here
const busyCount = (meetings) => { const sis = sisters(); return [...busyPeople(meetings).keys()].filter((id) => !sis(id)).length; };

// The parts of a date as ruled lines, name at the end. `picked` are the people chosen
// for that date, marked where they turn up.
export function partsList(meetings, { clang, picked = new Set(), links = true }) {
  const L = say(), lang = getLang(), sis = sisters(), busy = busyPeople(meetings), pubs = store.get("publishers");
  const name = (id) => (id ? el("b", { class: `ta ${!picked.has(id) ? "" : busy.get(id)?.main ? "hit" : "soft"}` }, bare(displayName(id, pubs, clang))) : "—");
  const line = ({ label, ids }) => el("div", { class: "bp-line" }, el("span", {}, label), el("span", {}, ids.map((id, i) => [i ? ", " : null, name(id)])));
  const note = (m) => el("p", { class: "bp-note" }, { empty: L(`${t(m.kind)}: இன்னும் பெயர்கள் இல்லை.`, `${t(m.kind)}: no names yet.`), hidden: L(`${t(m.kind)}: இதைப் பார்க்க உங்களுக்கு அனுமதி இல்லை.`, `${t(m.kind)}: you don't have access to see it.`),
    none: L(`${t(m.kind)}: அன்று கூட்டம் இல்லை.`, `${t(m.kind)}: no meeting that day.`), moved: `${t(m.kind)}: ${L("அந்த வாரம்", "that week it is on")} ${m.date ? shortDate(m.date, lang) : ""}`, info: m.text }[m.state],
    links && ["empty", "moved"].includes(m.state) ? [" ", el("button", { class: "link", type: "button", onClick: () => S.go(m.kind) }, L("அங்கே செல்", "Open it"))] : null);
  return meetings.map((m, i) => {
    const { main, short } = partLines(m, sis);
    if (m.state !== "ok") return [note(m), main.map(line)];
    return [i ? el("div", { class: "bp-sub" }, t(m.kind)) : null, [...main, ...short].map(line)];
  });
}

// Smaller screens: one line that opens the list.
export function partsFold(meetings, { clang, picked, open, onToggle }) {
  const n = busyCount(meetings), unknown = meetings.every((m) => m.state !== "ok" && !m.parts.length);
  return el("div", { class: "bp-fold" },
    el("button", { type: "button", "aria-expanded": String(open), onClick: onToggle }, el("span", {}, say()("இந்தக் கூட்டத்தில் பகுதி உள்ளவர்கள்", "Busy at this meeting")), el("b", {}, unknown ? "—" : n), icon("chevronDown", 16)),
    open ? el("div", {}, partsList(meetings, { clang, picked })) : null);
}

// What can't be checked: a whole month without names gets one message above the table,
// a few dates one line below it. `days` = [{ date, meetings }], from today on.
export function missing(days) {
  return ["clm", "weekend"].map((kind) => {
    const of = days.flatMap((d) => d.meetings.filter((m) => m.kind === kind && ["ok", "empty"].includes(m.state)).map((m) => ({ date: d.date, state: m.state })));
    const dates = of.filter((x) => x.state === "empty").map((x) => x.date);
    return { kind, dates, all: dates.length === of.length };
  }).filter((x) => x.dates.length);
}
export function missingNote({ kind, dates, all }) {
  const L = say(), lang = getLang(), go = () => S.go(kind), day = weekdayName(dates[0], lang);
  if (all) return el("div", { class: "bp-first" }, tile(kind, 28), el("p", {}, el("b", {}, L(`முதலில் ${t(kind)} பக்கத்தை நிரப்புங்கள்.`, `Fill the ${t(kind)} first.`)), " ",
    L(`இந்த மாதத்திற்கு இன்னும் பெயர்கள் இல்லை, அதனால் ${day} அன்று யாருக்குப் பகுதி உள்ளது என்று தெரியாது.`, `It has no names for this month yet, so the app can't tell who is busy on ${day}s.`)), el("button", { class: "btn", type: "button", onClick: go }, L("அங்கே செல்", `Open ${t(kind)}`)));
  const list = dates.map((d) => shortDate(d, lang)), said = list.length > 1 ? `${list.slice(0, -1).join(", ")} ${L("மற்றும்", "and")} ${list.at(-1)}` : list[0];
  return el("p", { class: "bp-foot" }, tile(kind, 20), el("span", {}, L(`${said}: ${t(kind)} பக்கத்தில் இன்னும் பெயர்கள் இல்லை, அதனால் சரிபார்க்க முடியாது. `, `${said} can't be checked: the ${t(kind)} has no names yet. `), el("button", { class: "link", type: "button", onClick: go }, L("நிரப்பு", "Fill them in"))));
}

// The panel. `options` come from pickOptions (free people first); `onPick(id|null)`.
export function partsPanel({ date, meetings, clang, picked, place, current, options, hint, onPick, onLeave }) {
  const L = say(), lang = getLang(), list = el("ul", { class: "bp-list" });
  const shown = (q) => {
    if (q) return options.filter((o) => `${o.label} ${o.alt || ""}`.toLowerCase().includes(q)).filter((o) => o.value !== current);
    const free = options.filter((o) => !o.warn && o.value !== current), main = free.filter((o) => !o.extra);
    return main.length ? main : free.filter((o) => !o.sister);      // nobody marked for it: the brothers
  };
  let now = [];
  const draw = (q = "") => {
    now = shown(q.trim().toLowerCase());
    list.replaceChildren(...now.map((o) => el("li", {}, el("span", { class: "ta" }, o.label), el("small", { class: o.warn ? "warn" : "" }, o.meta || ""),
      el("button", { class: "btn btn-sm", type: "button", "aria-label": `${L("நியமி", "Assign")} — ${o.label}`, onClick: () => onPick(o.value) }, L("நியமி", "Assign")))),
      ...(now.length ? [] : [el("li", { class: "none" }, t("noMatches"))]));
    list.scrollTop = 0;
  };
  const find = el("input", { class: "input", type: "text", placeholder: L("பெயரைத் தேடு", "Find a name"), "aria-label": `${place}: ${L("பெயரைத் தேடு", "Find a name")}`, autocomplete: "off", dataset: { fk: "bp-find" },
    onInput: (e) => draw(e.target.value), onKeydown: (e) => {
      if (e.isComposing) return;
      if (e.key === "Enter" && find.value.trim() && now.length) { e.preventDefault(); onPick(now[0].value); }
      if (e.key === "Escape") { e.preventDefault(); if (find.value) { find.value = ""; draw(); } else onLeave(); }
    } });
  draw();
  return el("aside", { class: "busy-panel", "aria-label": `${weekdayName(date, lang)}, ${shortDate(date, lang)}` },
    el("header", {}, tile(meetings[0]?.kind || "clm", 22), el("b", {}, `${weekdayName(date, lang)}, ${shortDate(date, lang)}`)),
    el("div", { class: "bp-parts" }, el("h4", {}, L("இந்தக் கூட்டத்தில் பகுதி உள்ளவர்கள்", "Busy at this meeting")), meetings.length ? partsList(meetings, { clang, picked }) : el("p", { class: "bp-note" }, L("அன்று வழக்கமான கூட்டம் இல்லை.", "No usual meeting that day."))),
    el("div", { class: "bp-pick" },
      el("h4", {}, el("span", {}, L(`${place}: யாரை நியமிக்கலாம்`, `Free for ${place}`)), el("small", {}, L("கடைசியாக", "Last time"))),
      current ? el("div", { class: "bp-now" }, el("span", {}, L("இப்போது", "Now"), " ", el("b", { class: "ta" }, bare(displayName(current, undefined, clang)))), el("button", { class: "btn btn-sm", type: "button", onClick: () => onPick(null) }, t("clear"))) : null,
      find, hint || null, list));
}
