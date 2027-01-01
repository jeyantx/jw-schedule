// ============================================================================
// WORDING (owner and admins) — every heading, label and button, Tamil and English
// side by side. Typing over one changes it for the whole congregation, on screen and
// in print; clearing it brings the original back. Saved in meta.texts, which holds
// only what was changed.
// ============================================================================
import { store } from "../store.js";
import { getLang, t, screenWords } from "../i18n.js";
import { WORD_GROUPS } from "../words.js";
import { el, icon, toolbar, undoToast, confirmDialog } from "../ui.js";
import { tile } from "../features/kinds.js";
import { S } from "../state.js";

const MENU = ["dashboard", "clm", "weekend", "av", "cleaning", "fsm", "attendant", "publishers", "groups", "portions", "access", "texts", "settings", "schedules", "people", "admin", "tagline"];

// All groups: the schedules' own words, then the app's menu and buttons.
export function textGroups() {
  const all = screenWords(), pick = (keys) => Object.fromEntries(keys.map((k) => [`t.${k}`, all[k]]));
  return [...WORD_GROUPS,
    { id: "menu", area: "dashboard", title: ["மெனு", "Menu"], words: pick(MENU) },
    { id: "screens", area: "settings", title: ["பொத்தான்களும் செய்திகளும்", "Buttons and messages"], words: pick(Object.keys(all).filter((k) => !MENU.includes(k))) }];
}

// Pure: meta.texts after one edit. Blank, or the same as the original, removes it.
export function withText(texts, id, lang, value, original) {
  const next = { ...(texts || {}) }, entry = { ...(next[id] || {}) }, v = value.replace(/\s+/g, " ").trim();
  if (!v || v === original) delete entry[lang]; else entry[lang] = v;
  if (Object.keys(entry).length) next[id] = entry; else delete next[id];
  return next;
}

let query = "", group = "";     // kept while the screen re-renders after each save

export function renderTexts() {
  const ta = getLang() === "ta", L = (a, b) => (ta ? a : b), at = ta ? 0 : 1;
  const texts = (store.get("meta") || {}).texts || {}, groups = textGroups();
  const changed = groups.flatMap((g) => Object.keys(g.words)).filter((id) => texts[id]).length;
  const save = (next) => {
    const meta = { ...(store.get("meta") || {}) };
    if (Object.keys(next).length) meta.texts = next; else delete meta.texts;
    store.set("meta", meta);
  };

  const box = (id, lang, original) => {
    const mine = (texts[id] || {})[lang];
    const long = (mine || original).length > 24;      // long ones wrap, so nothing is cut off
    const i = el(long ? "textarea" : "input", { rows: long ? ((mine || original).length > 48 ? 2 : 1) : null, class: `input ${mine ? "mine" : ""} ${lang === "ta" ? "ta" : ""}`, value: mine || original, maxLength: 160, lang, dataset: { fk: `${id}:${lang}` }, "aria-label": `${original} — ${lang === "ta" ? "தமிழ்" : "English"}` });
    const done = () => {
      const next = withText(store.get("meta")?.texts, id, lang, i.value, original);
      if (JSON.stringify(next) === JSON.stringify(store.get("meta")?.texts || {})) { if (!i.value.trim()) i.value = original; return; }
      // moving straight to the next box: let it take the focus first, then keep it there
      setTimeout(() => { S.focusKey = document.activeElement?.dataset?.fk || null; document.activeElement?.blur?.(); save(next); }, 0);
    };
    i.addEventListener("blur", done);
    i.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); i.blur(); } if (e.key === "Escape") { i.value = mine || original; i.blur(); } });
    return i;
  };
  const row = (id, [origTa, origEn]) => {
    const mine = texts[id], was = mine && [mine.ta && origTa, mine.en && origEn].filter(Boolean).join(" · ");
    return el("tr", { dataset: { words: [origTa, origEn, mine?.ta, mine?.en].filter(Boolean).join(" ").toLowerCase() } },
      el("td", { dataset: { label: "தமிழ்" } }, box(id, "ta", origTa)), el("td", { dataset: { label: "English" } }, box(id, "en", origEn)),
      el("td", { class: "acol" }, mine ? el("button", { class: "btn btn-sm", type: "button", title: `${L("முதலில்", "Original")}: ${was}`, onClick: () => {
        const before = store.get("meta").texts, next = { ...before }; delete next[id]; save(next); undoToast(`${L("முதலில் இருந்தது", "Back to the original")} · ${was}`, () => save(before)); } }, L("மீட்டமை", "Reset")) : null));
  };

  const body = el("div", { class: "words" }, groups.map((g) => el("section", { class: "board", dataset: { group: g.id } },
    el("table", { class: "ruled plain wording" },
      el("colgroup", {}, el("col"), el("col"), el("col", { class: "wc" })),
      el("thead", {}, el("tr", {}, el("th", { colSpan: 3 }, el("span", { class: "wg" }, tile(g.area, 24), g.title[at])))),
      el("tbody", {}, Object.entries(g.words).map(([id, pair]) => row(id, pair)))))));
  const none = el("div", { class: "empty", hidden: true }, el("p", {}, t("noMatches")));

  const filter = () => {
    const q = query.trim().toLowerCase(); let shown = 0;
    body.querySelectorAll("section").forEach((s) => {
      let n = 0;
      s.querySelectorAll("tbody tr").forEach((r) => { r.hidden = !(!q || r.dataset.words.includes(q)) || (group === "changed" && !r.querySelector(".mine")); if (!r.hidden) n++; });
      s.hidden = !n || !(!group || group === "changed" || s.dataset.group === group); if (!s.hidden) shown++;
    });
    none.hidden = shown > 0;
  };
  const search = el("input", { class: "input search", type: "search", placeholder: t("search"), "aria-label": t("search"), value: query, onInput: (e) => { query = e.target.value; filter(); } });
  const which = el("select", { class: "select auto", "aria-label": L("பகுதி", "Section"), onChange: (e) => { group = e.target.value; filter(); } },
    [["", L("எல்லாம்", "Everything")], ["changed", L("மாற்றியவை மட்டும்", "Only what was changed")], ...groups.map((g) => [g.id, g.title[at]])].map(([v, x]) => el("option", { value: v, selected: v === group }, x)));
  const resetAll = changed ? el("button", { class: "btn", type: "button", onClick: async () => {
    const before = store.get("meta").texts;
    if (await confirmDialog(L(`நீங்கள் மாற்றிய ${changed} சொற்களும் முதலில் இருந்ததற்கே திரும்பும்.`, `All ${changed} texts you changed go back to the original.`), { confirm: L("எல்லாம் மீட்டமை", "Reset all") })) { save({}); undoToast(L("எல்லாம் மீட்டமைக்கப்பட்டது", "Everything is back to the original"), () => save(before)); }
  } }, L("எல்லாம் மீட்டமை", "Reset all")) : null;
  filter();

  return el("div", { class: "view" }, toolbar(el("div", { class: "filters" }, search, which), resetAll),
    el("p", { class: "hint" }, changed ? el("b", {}, L(`${changed} சொற்கள் மாற்றப்பட்டுள்ளன. `, `${changed} changed. `)) : null,
      el("span", {}, L("ஒரு சொல்லின் மேல் எழுதினால், சபையில் உள்ள எல்லோருக்கும் அது மாறும். காலியாக விட்டால் முதலில் இருந்தது திரும்பும். {name} என்பது சபையின் பெயர்.",
        "Type over a text to change it for everyone in the congregation. Leave it blank to get the original back. {name} stands for the congregation's name."))), body, none);
}
