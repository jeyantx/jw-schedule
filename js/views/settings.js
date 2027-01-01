// ============================================================================
// SETTINGS — congregation names, meeting days, schedule formats, sheet colours,
// language / theme, and full backup export / import. Every change saves at once.
// ============================================================================
import { store } from "../store.js";
import { KINDS } from "../config.js";
import { getLang, getStoredLang, setLang, t } from "../i18n.js";
import { el, icon, toast, confirmDialog, seg } from "../ui.js";
import { THEMES } from "../features/boardTemplate.js";
import { sheetPrefs, printPrefs, avParts } from "../features/boards.js";
import { LOOKS, PAGES } from "../features/pdf.js";
import { editAvParts } from "./avParts.js";
import { SCHEDULES, tile } from "../features/kinds.js";
import { S, weekdayName, todayIso } from "../state.js";

export function renderSettings() {
  const lang = getLang(), ta = lang === "ta", L = (a, b) => (ta ? a : b);
  const c = store.congregation || {}, off = !store.canEditKind("meta");
  const prefs = sheetPrefs();
  const savePrefs = (patch) => {
    const meta = { ...(store.get("meta") || {}) };
    meta.sheet = { ...(meta.sheet || {}), ...patch };
    store.set("meta", meta);   // re-renders the screen and the nav colours
  };

  const row = (label, control, hint) => el("div", { class: "srow" }, el("div", { class: "srow-l" }, el("span", {}, label), hint ? el("small", {}, hint) : null), el("div", { class: "srow-c" }, control));
  const section = (title, ...rows) => el("section", { class: "panel sset" }, el("header", { class: "panel-h" }, el("h3", {}, title)), rows);
  const select = (value, opts, onChange, label) => el("select", { class: "select", disabled: off, "aria-label": label, onChange: (e) => onChange(e.target.value) },
    opts.map(([v, text]) => el("option", { value: v, selected: value === v }, text)));
  // Saves on leaving the field or Enter; an unchanged value saves nothing.
  const text = (value, placeholder, onSave, label) => {
    const i = el("input", { class: "input ta", value: value || "", placeholder, disabled: off, "aria-label": label });
    i.addEventListener("blur", () => { const v = i.value.trim(); if (v !== (value || "")) onSave(v); });
    i.addEventListener("keydown", (e) => { if (e.key === "Enter") i.blur(); });
    return i;
  };
  const days = (list) => list.map((d) => [String(d), weekdayName(dayIso(d), lang)]);

  /* ---- congregation ---- */
  // Per-language name (meta.congNames); a blank one falls back to the other
  // language, then to the name on the server (see congLabel in boards.js).
  const names = (store.get("meta") || {}).congNames || {};
  const nameInput = (which) => text(names[which], c.name || "", (v) => {
    const next = { ...names }; if (v) next[which] = v; else delete next[which];
    store.set("meta", { ...(store.get("meta") || {}), congNames: next });
  }, `${t("congName")} — ${which}`);
  const cong = section(L("சபை", "Congregation"),
    row(L("பெயர், தமிழில்", "Name in Tamil"), nameInput("ta")),
    row(L("பெயர், ஆங்கிலத்தில்", "Name in English"), nameInput("en"), L("ஒன்று காலியாக இருந்தால் மற்றது காட்டப்படும்", "If one is blank the other is shown")),
    row(t("owner"), el("span", { class: "sval" }, c.ownerEmail || "—")),
    row(L("குறியீடு", "Code"), el("span", { class: "sval" }, c.code || "—")));

  /* ---- this device ---- */
  const themeMode = localStorage.getItem("jw_theme") || "auto";
  const setTheme = (mode) => {
    localStorage.setItem("jw_theme", mode);
    document.documentElement.dataset.theme = mode === "dark" || (mode === "auto" && matchMedia("(prefers-color-scheme: dark)").matches) ? "dark" : "light";
    S.refresh();
  };
  const device = section(L("இந்தச் சாதனம்", "This device"),
    row(t("language"), seg([["ta", "தமிழ்"], ["en", "English"], ["mixed", "Mixed"]], getStoredLang(), (v) => { setLang(v); location.reload(); }, { label: t("language") }),
      L("Mixed: ஆங்கில ஆப், தமிழ் அட்டவணைகள்", "Mixed is an English app with Tamil schedules")),
    row(L("தோற்றம்", "Appearance"), seg([["light", L("வெளிச்சம்", "Light")], ["dark", L("இருள்", "Dark")], ["auto", L("சாதனம் போல", "Match device")]], themeMode, setTheme, { label: t("theme") })));

  /* ---- wording ---- */
  const wording = off ? null : section(t("texts"), row(L("தலைப்புகள், பெயர்கள், பொத்தான்கள்", "Headings, labels and buttons"),
    el("button", { class: "btn", type: "button", onClick: () => S.go("texts") }, icon("pencil", 16), t("change")), L("தமிழிலும் ஆங்கிலத்திலும் நீங்களே மாற்றலாம்", "Change them yourself, in Tamil and English")));

  /* ---- meetings ---- */
  const meetings = section(L("கூட்ட நாட்கள்", "Meeting days"),
    row(t("clm"), select(String(prefs.midweekDay), days([1, 2, 3, 4, 5]), (v) => savePrefs({ midweekDay: Number(v) }), t("clm"))),
    row(t("weekend"), select(String(prefs.weekendDay), days([6, 0]), (v) => savePrefs({ weekendDay: Number(v) }), t("weekend"))),
    row(t("fsm"), select(String(prefs.fsmDay), days([1, 2, 3, 4, 5, 6, 0]), (v) => savePrefs({ fsmDay: Number(v) }), t("fsm"))));

  /* ---- schedule formats ---- */
  const parts = avParts(prefs), brothers = parts.reduce((n, p) => n + p.n, 0);
  const formats = section(L("அட்டவணை வடிவம்", "Schedule layout"),
    row(t("av"), el("button", { class: "btn", type: "button", disabled: off, onClick: editAvParts }, icon("pencil", 16), t("change")),
      L(`${parts.length} வேலைகள், ${brothers} சகோதரர்கள்`, `${parts.length} ${parts.length === 1 ? "part" : "parts"}, ${brothers} ${brothers === 1 ? "brother" : "brothers"}`)),
    row(t("cleaning"), select(prefs.cleaningFormat, [
      ["group", L("ஒரு குழு", "One group")], ["group-incharge", L("ஒரு குழு, பொறுப்பாளர்", "One group and in-charge")],
      ["parts", L("இரண்டு வேலைகள்", "Two jobs")], ["parts-incharge", L("இரண்டு வேலைகள், பொறுப்பாளர்", "Two jobs and in-charge")]], (v) => savePrefs({ cleaningFormat: v }), t("cleaning"))),
    row(t("attendant"), select(prefs.attendantFormat, [["2", L("மண்டபம், நுழைவாயில்", "Hall and entrance")], ["3", L("மண்டபம், நுழைவாயில், வீடியோ", "Hall, entrance and video")]], (v) => savePrefs({ attendantFormat: v }), t("attendant"))),
    row(t("weekend"), select(String(prefs.weekendExportMonths), [["1", L("1 மாதம்", "1 month")], ["2", L("2 மாதங்கள்", "2 months")], ["3", L("3 மாதங்கள்", "3 months")]], (v) => savePrefs({ weekendExportMonths: Number(v) }), t("weekend")),
      L("ஒரே பட்டியலில் காட்டப்படும் மாதங்கள்", "Months shown in one list")));

  /* ---- printed sheets ---- */
  const setPrint = (kind, patch) => savePrefs({ print: { ...(prefs.print || {}), [kind]: { ...printPrefs(kind, prefs), ...patch } } });
  const prints = section(L("அச்சிடும் வடிவம்", "Printed sheets"),
    SCHEDULES.filter((k) => k !== "clm").map((k) => { const p = printPrefs(k, prefs); return row(t(k), el("div", { class: "two" },
      select(p.look, LOOKS(ta).map(([v, x]) => [v, x]), (v) => setPrint(k, { look: v }), `${t(k)} — ${L("வடிவம்", "Form")}`),
      select(p.page, PAGES(ta), (v) => setPrint(k, { page: v }), `${t(k)} — ${L("தாள்", "Page")}`))); }),
    el("p", { class: "hint pad" }, L("அட்டைகள்: வார நடு அட்டவணை போல, ஒரு மாதத்திற்கு ஒரு பக்கம். பட்டியல்: எல்லாம் ஒரே பட்டியலில். ஏற்றுமதி செய்யும்போதும் மாற்றலாம்.", "Cards look like the midweek sheet, one page a month. A table puts everything in one list. You can also choose each time you export.")));

  /* ---- colours ---- */
  const NAMES = { "light-1": L("கிளாசிக்", "Classic"), "light-2": L("கடல்", "Ocean"), "light-3": L("தோட்டம்", "Garden"), "light-4": L("பெர்ரி", "Berry") };
  const colours = section(L("அட்டவணை வண்ணங்கள்", "Schedule colours"),
    el("p", { class: "hint pad" }, L("ஆப்பிலும் அச்சிடப்படும் அட்டவணைகளிலும் பயன்படுத்தப்படும்.", "Used in the app and on every printed schedule.")),
    el("div", { class: "swatches", role: "group", "aria-label": L("வண்ணங்கள்", "Colours") }, Object.entries(THEMES).map(([key, th]) => el("button", {
      type: "button", disabled: off, "aria-pressed": String(prefs.theme === key), onClick: () => { if (prefs.theme !== key) savePrefs({ theme: key }); } },
      el("span", { class: "sw" }, SCHEDULES.map((k) => { const n = tile(k, 24); n.style.setProperty("--k", th.accents[k]); return n; })), el("span", {}, NAMES[key] || th.name)))));

  /* ---- language per schedule ---- */
  const override = (kind, v) => { const next = { ...(prefs.langOverrides || {}) }; if (v) next[kind] = v; else delete next[kind]; savePrefs({ langOverrides: next }); };
  const langs = section(L("ஒவ்வொரு அட்டவணையின் மொழி", "Language of each schedule"),
    SCHEDULES.map((k) => row(t(k), seg([["", L("ஆப் போல", "Same as app")], ["ta", "தமிழ்"], ["en", "English"]], (prefs.langOverrides || {})[k] || "", (v) => override(k, v), { label: t(k), disabled: off }))));

  /* ---- backup ---- */
  const file = el("input", { type: "file", accept: "application/json,.json", style: { display: "none" }, onChange: doImport });
  const backup = section(L("காப்பு நகல்", "Backup"),
    row(L("எல்லாவற்றையும் பதிவிறக்கு", "Download everything"), el("button", { class: "btn", type: "button", onClick: doExport }, icon("download", 16), L("பதிவிறக்கு", "Download")), L("அட்டவணைகளும் பெயர்களும் ஒரே கோப்பில்", "All schedules and names in one file")),
    store.isOwner() ? row(L("கோப்பிலிருந்து மீட்டெடு", "Restore from a file"), el("span", {}, el("button", { class: "btn", type: "button", onClick: () => file.click() }, L("கோப்பைத் தேர்ந்தெடு", "Choose file")), file), L("இப்போதுள்ள அட்டவணைகளை மாற்றிவிடும்", "Replaces the schedules you have now")) : null);

  return el("div", { class: "view settings" }, off ? el("p", { class: "status" }, L("இவற்றை உரிமையாளரும் நிர்வாகிகளும் மட்டுமே மாற்ற முடியும். மொழியும் தோற்றமும் உங்கள் விருப்பம்.", "Only the owner and admins can change these. Language and appearance are yours to set.")) : null,
    el("div", { class: "set-cols" }, el("div", {}, cong, wording, meetings, formats, prints), el("div", {}, device, colours, langs, backup)));

  function doExport() {
    const data = {}; KINDS.forEach((k) => (data[k] = store.get(k)));
    const blob = new Blob([JSON.stringify({ congregation: store.congregation, data }, null, 2)], { type: "application/json" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob);
    a.download = `${(c.name || "congregation").replace(/\s+/g, "-").toLowerCase()}-backup-${todayIso()}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 3000); toast(t("downloaded"), "ok");
  }
  async function doImport(e) {
    const f = e.target.files[0]; e.target.value = ""; if (!f) return;
    let data;
    // Read and check the file before asking: a wrong file must not touch anything.
    try { const parsed = JSON.parse(await f.text()); data = parsed && (parsed.data || parsed); } catch { data = null; }
    const found = data && typeof data === "object" ? KINDS.filter((k) => k in data && (k === "meta" ? data[k] && typeof data[k] === "object" && !Array.isArray(data[k]) : Array.isArray(data[k]))) : [];
    if (!found.length) return toast(L("இது இந்த ஆப்பின் காப்பு நகல் அல்ல", "That isn't a backup from this app"), "danger");
    const n = (k) => (data[k] || []).length || 0;
    if (!(await confirmDialog(L(`இந்தக் கோப்பில் ${n("publishers")} பேரும் ${n("clm")} வாரங்களும் உள்ளன. இப்போதுள்ள அட்டவணைகளை இது மாற்றிவிடும்.`,
      `This file has ${n("publishers")} people and ${n("clm")} midweek weeks. It replaces the schedules you have now.`), { confirm: L("மீட்டெடு", "Restore") }))) return;
    const before = Object.fromEntries(found.map((k) => [k, store.get(k)]));
    found.forEach((k) => store.set(k, data[k]));
    toast(L("மீட்டெடுக்கப்பட்டது", "Restored"), "", { action: { label: t("undo"), onClick: () => found.forEach((k) => store.set(k, before[k])) } });
  }
}
// Any date falling on weekday `d` (0 = Sunday), for its name.
const dayIso = (d) => `2023-01-0${d + 1}`;
