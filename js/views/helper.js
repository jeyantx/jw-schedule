// ============================================================================
// HELPER PANEL — pick a part, see its open places this month and who is next for
// it. A name opens that person's history; "Assign" puts them in the chosen place.
// Everything is read fresh from the store, so it stays right while you assign.
// ============================================================================
import { store } from "../store.js";
import { getLang, t, word } from "../i18n.js";
import { el, icon, drawer, seg, toast, undoToast } from "../ui.js";
import { S, inMonth, monthName, shortDate, todayIso } from "../state.js";
import { pubLabel } from "../features/boards.js";
import { reassign } from "../features/ndPortions.js";
import { PARTS, partOf, openSlots, rankFor, turns, midweekRecords, monthStrip } from "../features/helper.js";
import { openProfile } from "./publishers.js";

const LL = () => { const ta = getLang() === "ta"; return (a, b) => (ta ? a : b); };
export const midweekPart = (slot, lang = getLang()) => {
  const name = word(partOf(slot.key).name, lang);
  return slot.key === "student" && slot.code ? word(`part.${slot.code}`, lang) : name;
};
// The little row of squares: a year at a glance.
export function yearStrip(records, key, date, lang = getLang()) {
  const L = LL();
  return el("span", { class: "strip", "aria-hidden": "true" }, monthStrip(records, key, date).map(({ ym, mark, n }) =>
    el("i", { class: `m${mark}`, title: `${monthName(new Date(`${ym}-01T00:00:00`), lang)}: ${n ? L(`${n} பகுதி`, `${n} part${n > 1 ? "s" : ""}`) : "—"}` })));
}
export const agoText = (gap) => { const L = LL(), w = Math.round(gap / 7); return gap < 14 ? L(`${gap} நாட்கள்`, `${gap} days`) : w < 9 ? L(`${w} வாரங்கள்`, `${w} weeks`) : L(`${Math.round(gap / 30.4)} மாதங்கள்`, `${Math.round(gap / 30.4)} months`); };

let chosen = "chairman", gender = "", order = "long";      // kept while the month is being filled

// `at` ({ weekId, path, key }) opens it on that place.
export function openHelper(at = null) {
  const lang = getLang(), L = LL(), canEdit = store.canEditKind("clm");
  if (at) chosen = at.key;
  let place = at, body = el("div", { class: "helper" });
  const nm = (id) => { const p = store.get("publishers").find((x) => x.id === id); return p ? pubLabel(p, lang) : t("removedPerson"); };
  // which of several alike it is: the student part's kind, or the title
  const placeText = (s) => (["student", "assistant"].includes(s.key) && s.code ? word(`part.${s.code}`, lang) : ["living", "discussion"].includes(s.key) ? s.title : "");
  const monthWeeks = () => store.get("clm").filter((w) => inMonth(w.date));

  function draw() {
    const clm = store.get("clm"), pubs = store.get("publishers"), today = todayIso(), records = midweekRecords(clm);
    const open = openSlots(monthWeeks()), count = (k) => open.filter((s) => s.key === k).length, mine = open.filter((s) => s.key === chosen);
    const slot = chosen === "all" ? null : mine.find((s) => place && s.weekId === place.weekId && s.path === place.path) || mine.find((s) => s.date >= today) || mine[0] || null;
    place = slot;
    const first = `${S.month.getFullYear()}-${String(S.month.getMonth() + 1).padStart(2, "0")}-01`, date = slot ? slot.date : first > today ? first : today;
    const part = partOf(chosen), mixed = !(part && part.gender) && (chosen === "all" || (part && part.student)) && !(slot && slot.partner);

    const chip = (key, label, n) => el("button", { type: "button", class: "hchip", "aria-pressed": String(key === chosen), onClick: () => { chosen = key; place = null; draw(); } }, el("span", {}, label), n ? el("b", { title: L(`${n} காலி இடங்கள்`, `${n} open`) }, n) : null);
    const list = chosen === "all" ? everyone(pubs, records, date) : rankFor(chosen, { clm, pubs, date, slot, gender: mixed ? gender || null : null });

    body.replaceChildren(
      el("div", { class: "hchips", role: "group", "aria-label": L("பகுதி", "Part") }, PARTS.map((p) => chip(p.key, word(p.name, lang), count(p.key))), chip("all", L("எல்லோரும்", "Everyone"))),
      el("div", { class: "hplace" },
        chosen === "all" ? el("p", { class: "hint" }, L("வார நடு கூட்டத்தின் எல்லாப் பகுதிகளையும் சேர்த்து.", "All midweek parts taken together."))
          : mine.length ? [el("h4", {}, L("காலி இடங்கள்", "Open places")), el("div", { class: "hslots" }, mine.map((s) => el("button", { type: "button", class: "hslot", "aria-pressed": String(s === slot), onClick: () => { place = s; draw(); } },
              el("b", {}, shortDate(s.date, lang)), placeText(s) ? el("span", {}, `${s.no}. ${placeText(s)}`) : null,
              s.key === "assistant" && s.partner ? el("span", { class: "ta" }, L(`${nm(s.partner)} உடன்`, `with ${nm(s.partner)}`)) : null)))]
          : el("p", { class: "hint" }, monthWeeks().length ? L(`${monthName(S.month, lang)}: இந்தப் பகுதிக்கு காலி இடம் இல்லை`, `${monthName(S.month, lang)}: nothing open for this part`) : L("இந்த மாதத்திற்கு வாரங்கள் இன்னும் இல்லை", "No weeks in this month yet"))),
      el("div", { class: "hhead" }, el("h4", {}, chosen === "all" ? L("யாருக்கு எப்போது", "Who had what, when") : L("அடுத்து யார்", "Who is next")),
        mixed ? seg([["", t("all")], ["brother", L("சகோதரர்கள்", "Brothers")], ["sister", L("சகோதரிகள்", "Sisters")]], gender, (v) => { gender = v; draw(); }, { label: t("gender") }) : null,
        chosen === "all" ? seg([["long", L("நீண்ட இடைவெளி", "Longest without")], ["often", L("அடிக்கடி", "Most often")]], order, (v) => { order = v; draw(); }, { label: L("வரிசை", "Order") }) : null),
      list.length ? el("ol", { class: "hlist" }, list.map((r) => row(r, records[r.p.id] || [], slot, date)))
        : el("p", { class: "hint" }, L("இந்தப் பொறுப்புக்கு யாரும் குறிக்கப்படவில்லை. பிரஸ்தாபிகள் பக்கத்தில் குறிக்கலாம்.", "Nobody is marked for this yet. You can mark people on the Publishers screen.")),
      el("p", { class: "key hkey" }, el("span", {}, el("i", { class: "strip-k m2" }), chosen === "all" ? L("பகுதி இருந்த மாதம்", "Had a part") : L("இந்தப் பகுதி", "This part")), chosen === "all" ? null : el("span", {}, el("i", { class: "strip-k m1" }), L("வேறு பகுதி", "Another part"))));
  }

  // Everybody, whatever the part: the longest without one, or the most often lately.
  function everyone(pubs, records, date) {
    const list = pubs.filter((p) => p.active !== false && !p.exempt && (!gender || (p.gender || "brother") === gender)).map((p) => ({ p, tier: 0, ...turns(records[p.id] || [], "all", date) }));
    return order === "often" ? list.filter((r) => r.year).sort((a, b) => b.year - a.year) : list.sort((a, b) => (b.gap ?? 1e9) - (a.gap ?? 1e9) || a.year - b.year);
  }

  function row(r, records, slot, date) {
    const why = r.why && { exempt: () => t("exempt"), chairman: () => L("அன்றைய சேர்மன்", "Chairman that day"),
      busy: () => `${L("அதே நாளில்", "Same day")}: ${midweekPart(r.why.slot, lang)}`,
      recent: () => `${shortDate(r.why.slot.date, lang)}: ${midweekPart(r.why.slot, lang)}`,
      teaches: () => L("மற்றப் பகுதிகளை நடத்துபவர்", "Usually has other parts"),
      together: () => `${L("இருவரும் சேர்ந்து", "Together")}: ${shortDate(r.why.slot.date, lang)}` }[r.why.kind]();
    const when = [r.last ? `${L("கடைசியாக", "Last")} ${dated(r.last)}` : null, r.next ? `${L("அடுத்து", "Next")} ${dated(r.next)}` : null].filter(Boolean).join(" · ") || L("இதுவரை இல்லை", "Never yet");
    const go = () => openProfile(r.p, { popup: true, part: chosen, date, assign: slot && canEdit ? { label: `${L("நியமி", "Assign")}: ${shortDate(slot.date, lang)} · ${midweekPart(slot, lang)}`, onClick: () => assign(slot, r.p) } : null });
    return el("li", { class: `t${r.tier}` },
      el("button", { type: "button", class: "hname", onClick: go }, el("b", { class: "ta" }, pubLabel(r.p, lang)),
        el("small", {}, when), why ? el("small", { class: r.tier < 0 ? "good" : "why" }, why) : null, r.nd ? el("small", { class: "why" }, `${t("notDone")}: ${dated(r.nd)}`) : null),
      el("span", { class: "hyear" }, yearStrip(records, chosen, date, lang), el("small", {}, L(`ஆண்டில் ${r.year}`, `${r.year} in a year`))),
      slot && canEdit ? el("button", { type: "button", class: "btn btn-sm", "aria-label": `${L("நியமி", "Assign")} — ${pubLabel(r.p, lang)}`, onClick: () => assign(slot, r.p) }, L("நியமி", "Assign")) : null);
  }
  const dated = (iso) => (iso.slice(0, 4) === String(S.month.getFullYear()) ? shortDate(iso, lang) : `${shortDate(iso, lang)}, ${iso.slice(0, 4)}`);

  function assign(slot, p) {
    const all = store.get("clm"), i = all.findIndex((w) => w.id === slot.weekId); if (i < 0) return draw();
    const before = all[i], next = JSON.parse(JSON.stringify(before)), keys = slot.path.split("."), last = keys.pop(), target = keys.reduce((o, k) => o && o[k], next);
    // someone else may have filled it, or the parts may have moved, since this was drawn
    if (!target || typeof target[last] === "string") { toast(L("இந்த இடம் இப்போது காலியாக இல்லை", "That place is no longer open"), "danger"); return draw(); }
    if (slot.slot) reassign(target, last, p.id); else target[last] = p.id;
    if (slot.key === "reader") target.cbs = true;
    const put = (w) => store.set("clm", store.get("clm").map((x) => (x.id === w.id ? w : x)));
    put(next); const after = JSON.stringify(next); draw();
    undoToast(`${pubLabel(p, lang)} · ${shortDate(slot.date, lang)} · ${midweekPart(slot, lang)}`, () => {
      if (JSON.stringify(store.get("clm").find((x) => x.id === before.id)) !== after) return toast(L("அதன்பிறகு மாற்றங்கள் உள்ளன", "The week has changed since"), "danger");
      put(before); place = slot; chosen = slot.key; draw();
    });
  }

  draw();
  drawer({ title: `${t("helper")} · ${monthName(S.month, lang)}`, body, wide: true });
}
