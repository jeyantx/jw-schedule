// ============================================================================
// DAY PARTS, SHOWN — the strip under a date on the Audio/Video and Attendants
// screens: who has which part at that day's meeting. `picked` are the people chosen
// for the date, marked wherever they turn up (`soft` when it is only a short part).
// ============================================================================
import { store } from "../store.js";
import { getLang, t } from "../i18n.js";
import { el } from "../ui.js";
import { S, shortDate } from "../state.js";
import { displayName } from "../features/boards.js";
import { tile } from "../features/kinds.js";
import { partLines, busyPeople } from "../features/dayParts.js";

const KEY = "jw_dayparts";
export const showsDayParts = () => localStorage.getItem(KEY) !== "off";
export const setDayParts = (on) => localStorage.setItem(KEY, on ? "on" : "off");

export function dayStrip(meetings, { clang, picked = new Set(), links = true }) {
  const lang = getLang(), L = (ta, en) => (lang === "ta" ? ta : en), pubs = store.get("publishers"), busy = busyPeople(meetings);
  const sister = (id) => pubs.find((p) => p.id === id)?.gender === "sister";   // their student parts don't matter here
  const name = (id) => (id ? el("b", { class: `ta ${!picked.has(id) ? "" : busy.get(id)?.main ? "hit" : "soft"}` }, displayName(id, pubs, clang).replace(/^(Br|Sr)\. /, "$1.\u00a0")) : el("b", { class: "void" }, "—"));
  const line = ({ label, ids }) => el("span", { class: "dp" }, el("span", {}, label), " ", ids.map((id, i) => [i ? ", " : null, name(id)]));
  const note = (m) => ({
    empty: L(`${t(m.kind)}: இன்னும் நிரப்பவில்லை, அதனால் யாருக்குப் பகுதி உள்ளது என்று தெரியாது`, `${t(m.kind)}: not filled in yet, so nobody's part is known`),
    hidden: L(`${t(m.kind)}: இதைப் பார்க்க உங்களுக்கு அனுமதி இல்லை`, `${t(m.kind)}: you don't have access to see it`),
    none: L(`${t(m.kind)}: அன்று கூட்டம் இல்லை`, `${t(m.kind)}: no meeting that day`),
    moved: `${t(m.kind)}: ${L("அந்த வாரம்", "that week it is on")} ${m.date ? shortDate(m.date, lang) : ""}`,
    info: m.text,
  })[m.state];
  return el("div", { class: "dayparts" }, meetings.map((m) => {
    const { main, short } = partLines(m, sister);
    return el("div", { class: "dp-m" }, el("span", { class: "dp-k", title: t(m.kind) }, tile(m.kind, 20)),
      el("div", { class: "dp-l" }, m.state === "ok" ? [el("div", {}, main.map(line)), short.length ? el("div", { class: "short" }, short.map(line)) : null]
        : el("div", { class: "dp-n" }, note(m), " ", links && ["empty", "moved"].includes(m.state) ? el("button", { class: "link", type: "button", onClick: () => S.go(m.kind) }, L("அங்கே செல்", "Open it")) : null)));
  }));
}
