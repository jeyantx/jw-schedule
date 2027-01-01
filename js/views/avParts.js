// ============================================================================
// AUDIO / VIDEO PARTS — each congregation has its own list: what the parts are
// called, how many brothers each one needs, and their order. Saved in
// meta.sheet.avParts; any brother can be given any part.
// ============================================================================
import { store, uid } from "../store.js";
import { getLang, t } from "../i18n.js";
import { WORDS } from "../words.js";
import { el, icon, toast, modal, undoToast } from "../ui.js";
import { avParts, avPartName, AV_MAX } from "../features/boards.js";

// Pure: the list to store. A part that was taken off but has names on past dates is
// kept, switched off, so those assignments still show by name in people's history.
export function partsToSave(before, draft, used) {
  const clean = draft.map(({ key, n, ta, en }) => {
    const p = { key, n: Math.min(AV_MAX, Math.max(1, Number(n) || 1)) }, std = WORDS[`av.${key}`];
    if (ta.trim() && ta.trim() !== std?.[0]) p.ta = ta.trim();
    if (en.trim() && en.trim() !== std?.[1]) p.en = en.trim();
    return p;
  });
  const gone = before.filter((p) => !clean.some((c) => c.key === p.key) && used(p.key)).map((p) => ({ ...p, off: true }));
  return [...clean, ...gone];
}
const isUsed = (key) => store.get("av").some((r) => Object.keys(r).some((k) => r[k] && (k === key || k.startsWith(`${key}_`))));

export function editAvParts() {
  const ta = getLang() === "ta", L = (a, b) => (ta ? a : b);
  const before = avParts(undefined, { all: true });
  let draft = before.filter((p) => !p.off).map((p) => ({ key: p.key, n: p.n, ta: avPartName(p, "ta", true), en: avPartName(p, "en", true) }));
  const list = el("ol", { class: "parts" });

  const draw = (focus = -1) => {
    list.replaceChildren(...draft.map((p, i) => el("li", {},
      el("div", { class: "parts-n" },
        el("input", { class: "input ta", value: p.ta, placeholder: "தமிழ்", "aria-label": `${i + 1}. ${L("பெயர், தமிழில்", "Name in Tamil")}`, onInput: (e) => { p.ta = e.target.value; } }),
        el("input", { class: "input", value: p.en, placeholder: "English", "aria-label": `${i + 1}. ${L("பெயர், ஆங்கிலத்தில்", "Name in English")}`, onInput: (e) => { p.en = e.target.value; } })),
      el("select", { class: "select", "aria-label": L("எத்தனை சகோதரர்கள்", "How many brothers"), onChange: (e) => { p.n = Number(e.target.value); } },
        Array.from({ length: AV_MAX }, (_, k) => el("option", { value: k + 1, selected: p.n === k + 1 }, L(`${k + 1} பேர்`, `${k + 1} brother${k ? "s" : ""}`)))),
      el("button", { class: "btn btn-icon btn-ghost btn-sm", type: "button", disabled: !i, title: L("மேலே நகர்த்து", "Move up"), "aria-label": L("மேலே நகர்த்து", "Move up"),
        onClick: () => { draft.splice(i - 1, 0, draft.splice(i, 1)[0]); draw(); } }, el("span", { class: "up" }, icon("chevronRight", 16))),
      el("button", { class: "btn btn-icon btn-ghost btn-sm", type: "button", disabled: draft.length < 2, title: t("delete"), "aria-label": t("delete"),
        onClick: () => { draft.splice(i, 1); draw(); } }, icon("trash", 16)))));
    if (focus >= 0) list.children[focus]?.querySelector("input")?.focus();
  };
  draw();

  modal({
    title: L("ஒலி / ஒளி வேலைகள்", "Audio / video parts"), size: "lg",
    body: el("div", { class: "form" }, el("p", { class: "hint" }, L("உங்கள் சபையில் உள்ள வேலைகளும், ஒவ்வொன்றுக்கும் எத்தனை சகோதரர்கள் என்பதும். எந்தச் சகோதரரையும் எந்த வேலைக்கும் நியமிக்கலாம்.",
      "The parts your congregation has, and how many brothers each one needs. Any brother can be given any part.")), list,
      el("div", {}, el("button", { class: "btn", type: "button", onClick: () => { draft.push({ key: uid("q"), n: 1, ta: "", en: "" }); draw(draft.length - 1); } }, icon("plus", 16), L("வேலையைச் சேர்", "Add a part")))),
    actions: [{ label: t("cancel") }, { label: t("save"), class: "btn-primary", onClick: (close) => {
      const blank = draft.findIndex((p) => !p.ta.trim() && !p.en.trim());
      if (blank >= 0) { list.children[blank].querySelector("input").focus(); return toast(`${t("name")} — ${t("required")}`, "danger"); }
      const meta = store.get("meta") || {}, next = partsToSave(before, draft, isUsed);
      const put = (m) => store.set("meta", m);
      close(); put({ ...meta, sheet: { ...(meta.sheet || {}), avParts: next } });
      undoToast(t("saved"), () => put(meta));
    } }],
  });
}
