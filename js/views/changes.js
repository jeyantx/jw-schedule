// ============================================================================
// UNDO — three buttons in the top bar for people who can edit: Undo, Redo, and the list
// of all changes, each with its own Undo. Pointing at a button says what it will change.
// ============================================================================
import { store } from "../store.js";
import { getLang, t } from "../i18n.js";
import { el, icon, drawer, toast, undoing } from "../ui.js";
import { S, shortDate, todayIso } from "../state.js";
import { tile } from "../features/kinds.js";
import { history, isBig } from "../features/history.js";
import { describe } from "../features/changeText.js";

const say = () => { const ta = getLang() === "ta"; return (a, b) => (ta ? a : b); };
const REASON = () => { const L = say(); return {
  changed: L("இது பின்னர் மீண்டும் மாற்றப்பட்டுள்ளது. முதலில் அந்தப் புதிய மாற்றத்தைச் செயல்தவிர்க்கவும்.", "This was changed again later. Undo the newer change first."),
  big: L("இந்த மாற்றம் மிகப் பெரியது, இங்கே செயல்தவிர்க்க முடியாது.", "This change is too large to undo here."),
  denied: L("இதை மாற்ற உங்களுக்கு அனுமதி இல்லை.", "You don't have access to change this.") }; };
const redoWord = () => say()("மீண்டும் செய்", "Redo");

// "Undone: ND removed: Sr. …" — also what a phone shows, where nothing can be pointed at.
const headline = (way) => { const L = say(); return { change: L("கடைசி மாற்றம்", "Last change"), undo: L("செயல்தவிர்த்தது", "Undone"), redo: L("மீண்டும் செய்தது", "Done again") }[way]; };
const brief = (d) => `${d.lines[0]}${d.lines.length > 1 ? ` (+${d.lines.length - 1})` : ""}`, place = (d) => [t(d.kind), d.where].filter(Boolean).join(" · ");

let busy = false;
// Undo or redo, then show the place where it happened.
export async function turn(way, entry, { show = true } = {}) {
  if (busy) return "busy"; busy = true; paint();
  let r = "none"; try { r = await history.turn(way, entry); } finally { busy = false; }
  paint();
  if (REASON()[r]) { toast(REASON()[r], "danger"); return r; }
  if (r === "ok" && show) {
    const d = describe(history.last.entry), here = S.route();
    if (d.date && !(here === d.route && here === "weekend")) S.month = new Date(+d.date.slice(0, 4), +d.date.slice(5, 7) - 1, 1);
    if (d.route !== here) S.go(d.route); else S.refresh();
    toast(`${headline(way)}: ${brief(d)} · ${place(d)}`);
  }
  return r;
}

/* ---- the three buttons in the top bar -------------------------------------- */
let tools = null, tip = null;
const hideTip = () => { tip?.remove(); tip = null; };
// What the button will change, as soon as it is pointed at or reached with the keyboard.
function withTip(btn, head, d) {
  const show = () => {
    hideTip(); if (!btn.isConnected) return;
    tip = el("div", { class: "tip", role: "tooltip" }, el("b", {}, head), d ? [d.lines.slice(0, 3).map((x) => el("span", {}, x)), el("small", {}, place(d))] : null);
    document.body.append(tip);
    const r = btn.getBoundingClientRect(), w = tip.offsetWidth;
    tip.style.top = `${r.bottom + 7}px`; tip.style.left = `${Math.max(8, Math.min(r.left + r.width / 2 - w / 2, innerWidth - w - 8))}px`;
  };
  btn.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") show(); });
  btn.addEventListener("focus", () => { if (btn.matches(":focus-visible")) show(); });
  ["pointerleave", "blur", "click"].forEach((k) => btn.addEventListener(k, hideTip));
  return btn;
}
export function undoTools() {
  tools = el("div", { class: "undotools", role: "group", "aria-label": say()("செயல்தவிர், மீண்டும் செய்", "Undo and redo") });
  paint();
  return tools;
}
function paint() {
  if (!tools) return;
  hideTip();
  const L = say(), top = history.top(), next = history.next();
  const button = (way, label, ic, e) => { const d = e && describe(e);
    return withTip(el("button", { class: "btn btn-icon btn-ghost", type: "button", "aria-disabled": String(!e || busy), "aria-label": d ? `${label}: ${brief(d)} · ${place(d)}` : label, onClick: () => { if (e) turn(way); } }, icon(ic, 19)),
      e ? label : way === "undo" ? L("செயல்தவிர்க்க எதுவும் இல்லை", "Nothing to undo") : L("மீண்டும் செய்ய எதுவும் இல்லை", "Nothing to redo"), d); };
  const all = L("எல்லா மாற்றங்களும்", "All changes");
  tools.replaceChildren(button("undo", t("undo"), "undo", top), button("redo", redoWord(), "redo", next),
    withTip(el("button", { class: "btn btn-icon btn-ghost", type: "button", "aria-label": all, onClick: openChanges }, icon("clock", 19)), all, history.last && { ...describe(history.last.entry), lines: [`${headline(history.last.way)}: ${describe(history.last.entry).lines[0]}`] }));
}
// Something taken away always says so, with a way back; where the screen has its own
// message, that one is enough.
const isGone = (v) => v === undefined || v === null || v === "";
const removes = (e) => e.sets.some((s) => s.changes.some((c) => !isGone(c.b) && (isGone(c.a) || (c.p.at(-1) === "nd" && (c.a || []).length < c.b.length))));
history.subscribe(() => {
  paint();
  const { way, entry } = history.last || {};
  if (way !== "change" || entry === said || Date.now() - undoing.at < 100) return;
  said = entry;
  if (removes(entry)) { const d = describe(entry); toast(`${brief(d)} · ${place(d)}`, "", { action: { label: t("undo"), onClick: () => turn("undo", entry) } }); }
});
let said = null;

// Ctrl/Cmd+Z and Shift+Z (or Ctrl+Y); inside a text box they belong to the text.
document.addEventListener?.("keydown", (e) => {
  if (!tools?.isConnected || !(e.ctrlKey || e.metaKey) || e.altKey || document.querySelector(".modal")) return;
  if (e.target.matches?.("input:not([type=checkbox]), textarea, select, [contenteditable]") && !(e.target.matches("input") && !e.target.value)) return;
  const k = e.key.toLowerCase(), way = k === "z" ? (e.shiftKey ? "redo" : "undo") : k === "y" && e.ctrlKey ? "redo" : null;
  if (way) { e.preventDefault(); turn(way); }
});

/* ---- the list ------------------------------------------------------------- */
export function openChanges() {
  const L = say(), lang = getLang(), body = el("div", { class: "changes" }, el("p", { class: "hint pad" }, el("span", { class: "spinner" }), " ", L("பட்டியலைப் பெறுகிறது…", "Getting the list…")));
  const day = (at) => { const iso = todayIso(new Date(at)), y = new Date(); y.setDate(y.getDate() - 1); return iso === todayIso() ? t("today") : iso === todayIso(y) ? L("நேற்று", "Yesterday") : shortDate(iso, lang); };
  const time = (at) => { const d = new Date(at); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
  const person = (e) => (e.me ? L("நீங்கள்", "You") : e.who || (e.owner ? t("owner") : L("வேறொருவர்", "Someone else")));
  async function draw() {
    const { entries, partial } = await history.all();
    if (!body.isConnected) return;
    const out = []; let was = "";
    for (const e of entries) {
      const d = describe(e), when = day(e.at); if (when !== was) { was = when; out.push(el("h4", {}, when)); }
      const way = e.undone ? "redo" : "undo", can = history.mayEdit(e) && !isBig(e), label = e.undone ? redoWord() : t("undo");
      out.push(el("div", { class: `change ${e.undone ? "undone" : ""}` }, tile(d.kind, 26),
        el("div", {}, d.lines.slice(0, 3).map((x) => el("b", {}, x)), d.lines.length > 3 ? el("small", {}, L(`மேலும் ${d.lines.length - 3}`, `and ${d.lines.length - 3} more`)) : null,
          el("small", {}, [t(d.kind), d.where].filter(Boolean).join(" · ")), el("small", {}, [time(e.at), person(e), e.undone && L("செயல்தவிர்க்கப்பட்டது", "undone")].filter(Boolean).join(" · "))),
        can ? el("button", { class: "btn btn-sm", type: "button", "aria-label": `${label}: ${d.lines[0]}`, onClick: async (ev) => { ev.currentTarget.disabled = true; await turn(way, e, { show: false }); draw(); } }, label) : null));
    }
    body.replaceChildren(partial ? el("p", { class: "hint pad" }, L("சேவையகத்தை அணுக முடியவில்லை: இந்தச் சாதனத்தில் செய்தவை மட்டும்.", "The server can't be reached: only changes made on this device.")) : "",
      ...(out.length ? out : [el("p", { class: "hint pad" }, L("இன்னும் மாற்றங்கள் இல்லை. இனிமேல் செய்யும் ஒவ்வொரு மாற்றமும் இங்கே 90 நாட்கள் இருக்கும்.", "No changes yet. From now on every change stays here for 90 days."))]));
  }
  drawer({ title: L("மாற்றங்கள்", "Changes"), body }); draw();
}
