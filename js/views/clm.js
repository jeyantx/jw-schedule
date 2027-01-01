// ============================================================================
// CLM (midweek) — the pixel-matched month sheet, inline-editable, with conflict
// + qualification highlighting and one-click PDF export via the backend.
// ============================================================================
import { store, uid } from "../store.js";
import { api } from "../api.js";
import { CLM_SECTIONS, ROLES, PORTION_NAMES, roleLabel } from "../config.js";
import { getLang, t, tc } from "../i18n.js";
import { el, icon, toast, combo, drawer, modal, menu, toolbar } from "../ui.js";
import { statusText } from "./status.js";
import { S, inMonth, monthName, fmtDate, monthDates } from "../state.js";
import { kindMeetingDays, pubLabel, contentLangFor, congLabel, monthStatus } from "../features/boards.js";
import { missingSince, recentRepeats, statsFor, collectAssignments } from "../features/intelligence.js";
import { fetchWeekImages, matchWeekImage, fetchMonthPrograms, fetchWeekProgram, matchWeek, pendingWeekDates, workbookMonthPath } from "../features/wol.js";
import { buildClmHtml, buildClmWeekHtml, clmTitle } from "../features/clmSheet.js";
import { DAY_TINTS } from "../features/clmTemplate.js";
import { toPastel, spreadDistinct, sampleImageColor, hexToRgb, hslToHex } from "../features/weekTint.js";
import { exportMenu } from "../features/pdf.js";
import { assetDataUri } from "../features/assets.js";
import { clmIcon } from "../features/clmIcons.js";
import { isStudentPart, isVolunteer, ndList, reassign, removeNd } from "../features/ndPortions.js";

let editing = null; // { weekId, path, type }
// BUG 6: one auto-fill at a time. Module-level so the flag survives re-renders;
// the auto-fill buttons render disabled and the actions no-op while it is set.
let autofillRunning = false;
// BUG 9: the remote PDF/image renderer can't hotlink wol thumbnails, so at export
// each week's wol image is fetched through the proxy and embedded as a data: URI.
// Cached per session (keyed by the wol URL) so repeat exports don't re-fetch.
const _imgUriCache = new Map(); // wol image URL -> Promise<dataUri | "">
function wolImageDataUri(url) {
  if (!url) return Promise.resolve("");
  if (_imgUriCache.has(url)) return _imgUriCache.get(url);
  const p = api.wolImage(url)
    .then((blob) => new Promise((resolve) => {
      // A blocked lookup comes back empty or as a web page; printing that would
      // leave a broken-picture icon on the sheet.
      if (!blob.size || !/^image\//.test(blob.type)) return resolve("");
      const fr = new FileReader();
      fr.onload = () => resolve(String(fr.result || ""));
      fr.onerror = () => resolve("");
      fr.readAsDataURL(blob);
    }))
    .catch(() => "");   // fetch failed → "" → template renders no image cell content
  _imgUriCache.set(url, p);
  p.then((uri) => { if (!uri) _imgUriCache.delete(url); });   // try again next time
  return p;
}
// Same session cache as export (data URI) reused as a Blob for canvas colour
// sampling, so recommending a tint never triggers a second proxy round-trip for
// an image the export already fetched. Fetching a data: URI is local (no network).
async function wolImageBlobCached(url) {
  const uri = await wolImageDataUri(url);
  if (!uri) return null;
  return (await fetch(uri)).blob();
}
// Return clones of the weeks with each wol image URL swapped for an embedded data
// URI (or removed on failure — the frozen template renders nothing for a falsy image).
async function embedWeekImages(weeks) {
  return Promise.all((weeks || []).map(async (w) => {
    if (!w.image) return w;
    const uri = await wolImageDataUri(w.image);
    return { ...w, image: uri || undefined };
  }));
}
// Ministry-portion type codes (apply section) — feed the Student Portions matrix.
export const PORTION_TYPES = Object.keys(PORTION_NAMES);

// Eight evenly-spread pale pastels offered in the week-colour picker. Built via
// hslToHex (high L / modest S) so every preset is guaranteed light enough for
// black text — same colour band the auto/recommend paths produce.
const PRESET_TINTS = [0, 40, 90, 140, 190, 240, 290, 330].map((h) => hslToHex({ h, s: 0.4, l: 0.92 }));

const getPath = (obj, path) => path.split(".").reduce((o, k) => (o == null ? o : o[k]), obj);
function setPath(obj, path, val) {
  const keys = path.split("."); const last = keys.pop();
  const target = keys.reduce((o, k) => (o[k] = o[k] || {}), obj);
  target[last] = val;
}

export function renderClm() {
  const lang = getLang();               // app chrome (buttons, drawers, toasts, editor)
  const clang = contentLangFor("clm");  // schedule content — week cards + exported sheet (per-schedule override)
  const canEdit = store.canEditKind("clm");
  const weeks = store.get("clm").filter((w) => inMonth(w.date)).sort((a, b) => (a.date || "").localeCompare(b.date || ""));
  const pubs = store.get("publishers");
  // Names shown on the week cards / exported sheet → content language.
  // Names carry Br./Sr. exactly as they print; a deleted publisher never shows as a raw id.
  const pubName = (id) => {
    if (!id) return "";
    const p = pubs.find((x) => x.id === id);
    if (!p) return t("removedPerson");
    const raw = pubLabel(p, clang);
    return /^(Br|Sr)\./.test(raw) ? raw : `${p.gender === "sister" ? "Sr." : "Br."} ${raw}`;
  };

  const commit = (next) => {
    const all = store.get("clm").slice();
    const i = all.findIndex((w) => w.id === next.id);
    if (i >= 0) all[i] = next; else all.push(next);
    store.set("clm", all);
  };

  // Intelligence computed ONCE per render (not per cell): last-assigned date +
  // count-this-year per publisher, used to rank + annotate the combo options.
  const memoAll = collectAssignments();
  const thisYear = String(S.month.getFullYear());
  const lastOverall = {}, countYear = {};
  for (const a of memoAll) {
    if (a.date && (!lastOverall[a.pubId] || a.date > lastOverall[a.pubId])) lastOverall[a.pubId] = a.date;
    if ((a.date || "").startsWith(thisYear)) countYear[a.pubId] = (countYear[a.pubId] || 0) + 1;
  }
  const L = (ta, en) => (lang === "ta" ? ta : en);
  const shortIso = (iso) => fmtDate(iso, lang).replace(/,\s*\d{4}$/, "");
  const metaFor = (p) => {
    const parts = [];
    if (lastOverall[p.id]) parts.push(shortIso(lastOverall[p.id]));
    if (countYear[p.id]) parts.push(String(countYear[p.id]));
    return parts.join(" · ");
  };

  /* -- toolbar: the everyday actions as buttons, the rest under "More" -- */
  const addBtn = el("button", { class: "btn", onClick: () => chooseAdd(defaultDate()) }, icon("plus", 16), t("addWeek"));
  const helperBtn = el("button", { class: "btn", onClick: openHelper }, icon("userCheck", 16), t("helper"));
  const autoBtn = el("button", { class: "btn", disabled: autofillRunning, onClick: autoFillMonth }, icon("wand", 16), t("autoFillMonth"));
  const pdfBtn = el("button", { class: "btn btn-primary", onClick: doExport }, icon("share", 16), lang === "ta" ? "ஏற்றுமதி" : "Export");
  const moreBtn = el("button", { class: "btn btn-icon", title: t("more"), "aria-label": t("more"), onClick: () => menu(moreBtn, [
    { label: t("duplicate"), icon: "copy", onClick: duplicateLast },
    weeks.length && { label: L("வாரப் படங்களை ஏற்று", "Load week pictures"), icon: "image", onClick: loadImages },
    weeks.length && { label: L("மாதம் வண்ணமிடு", "Colour the month"), icon: "palette", disabled: autofillRunning, onClick: autoColorMonth },
    "-",
    { label: L("குறிப்புகளைத் திருத்து", "Edit notes"), icon: "pencil", onClick: openNotes },
  ]) }, icon("more", 18));

  /* -- grid: saved weeks + ghost placeholders for the month's midweek dates -- */
  // Skipped dates (memorial / convention) the congregation marked "no meeting".
  const skip = clmSkipDates();
  // Expected midweek dates that have no saved week AND no saved week already in
  // the SAME Mon–Sun calendar week. The second guard fixes Issue 2: after the
  // midweek default moved Wed→Thu, a saved Wed July 1 week would otherwise sprout
  // a duplicate Thu July 2 ghost that can't be deleted (ghosts aren't records).
  const expectedDates = canEdit
    ? [...new Set(kindMeetingDays("clm").flatMap((wd) => monthDates(wd)))]
        .filter((d) => !weeks.some((w) => w.date === d || sameIsoWeek(w.date, d)))
    : [];
  // A skipped date is a slim "no meeting" strip; the rest are full ghost cards.
  // A saved week always wins over a skip (skip only suppresses ghosts/auto-fill).
  const ghostDates = expectedDates.filter((d) => !skip.includes(d));
  const skipStrips = canEdit
    ? skip.filter((d) => inMonth(d) && !weeks.some((w) => w.date === d || sameIsoWeek(w.date, d)))
    : [];
  const items = [
    ...weeks.map((w) => ({ date: w.date || "", node: () => weekCard(w) })),
    ...ghostDates.map((d) => ({ date: d, node: () => ghostCard(d) })),
    ...skipStrips.map((d) => ({ date: d, node: () => skipStrip(d) })),
  ].sort((a, b) => a.date.localeCompare(b.date));

  // Tint by position, same fallback order as the exported sheet, so an uncoloured
  // week looks identical on screen and in print.
  const sheetTints = ((store.get("meta") || {}).sheet || {}).tints || [];
  const tintOf = (w) => w.tint || sheetTints[weeks.indexOf(w)] || DAY_TINTS[weeks.indexOf(w) % DAY_TINTS.length];

  const missing = ghostDates.length;
  const status = monthStatus("clm", ghostDates, weeks);
  const head = toolbar(statusText(status, lang),
    canEdit ? addBtn : el("span", { class: "tag" }, t("viewOnlyNote")),
    canEdit && missing ? autoBtn : null,
    canEdit ? helperBtn : null,
    canEdit ? moreBtn : null,
    weeks.length ? pdfBtn : null);

  const sheet = items.length
    ? el("div", { class: "clm-sheet" },
        el("div", { class: "clm-title" }, clmTitle(congLabel(clang), clang), el("span", {}, monthName(S.month, clang))),
        el("div", { class: "clm-scroll" }, el("div", { class: "clm-grid" }, items.map((it) => it.node()))),
        notesStrip())
    : el("div", { class: "empty" }, clmIcon("treasures", 40),
        el("p", {}, L("இந்த மாதத்திற்கு அட்டவணை இன்னும் இல்லை", "No schedule for this month yet")));
  return el("div", { class: "view clm-view" }, head, sheet);

  /* ---------- week card ---------- */
  function weekCard(w) {
    // conflict detection: a publisher in two teaching parts in one week. Prayers are excluded —
    // a chairman commonly gives the closing prayer, which is not a conflict.
    const used = {};
    conflictIds(w).forEach((id) => { if (id) used[id] = (used[id] || 0) + 1; });

    // `tint` colours the date block and the label column, as on the printed sheet.
    const card = el("article", { class: "clm-week" });
    card.style.setProperty("--tint", tintOf(w));

    const more = el("button", { class: "clm-wk-btn", type: "button", title: t("more"), "aria-label": t("more"), onClick: () => menu(more, [
      { label: L("இந்த வாரத்தைப் பகிர்", "Share this week"), icon: "share", onClick: () => doExportWeek(w) },
      { label: L("wol.jw.org பக்கம் திற", "Open wol.jw.org"), icon: "external", onClick: () => openWol(w.date) },
      canEdit && "-",
      canEdit && { label: L("தேதியை மாற்று", "Change date"), icon: "calendar", onClick: () => weekDateMenu(w) },
      canEdit && { label: L("வார வண்ணம்", "Week colour"), icon: "palette", onClick: () => openTintPicker(w) },
      canEdit && "-",
      canEdit && { label: L("வாரத்தை நீக்கு", "Delete week"), icon: "trash", danger: true, onClick: () => removeWeek(w) },
    ]) }, icon("more", 16));
    card.append(el("header", { class: "clm-week-head" },
      el("div", { class: "clm-photo" }, w.image ? el("img", { src: w.image, alt: "", loading: "lazy" }) : icon("calendar", 22)),
      el("div", { class: "clm-date" }, fmtDate(w.date, clang)),
      more));

    card.append(labelLine(tc("chairman"), personCell(w, "chairman", "clm.chairman", "brother", used), "first"));
    card.append(labelLine(tc("prayer"), personCell(w, "openingPrayer", "clm.prayer", "brother", {})));

    let n = 0;
    CLM_SECTIONS.forEach((sec) => {
      const parts = (w.sections && w.sections[sec.key]) || [];
      card.append(el("div", { class: `clm-sec ${sec.cls}` },
        el("span", { class: "clm-sec-icon" }, clmIcon(sec.key, 24)),
        el("span", { class: "clm-sec-name" }, sec[clang] || sec.en),
        canEdit ? el("button", { class: "clm-sec-add", type: "button",
          title: L("பகுதி சேர்", "Add a part"), "aria-label": `${L("பகுதி சேர்", "Add a part")} — ${sec[lang] || sec.en}`,
          onClick: () => p_add(w, sec.key) }, icon("plus", 14)) : null));

      // The Bible Study sits on its own row under the other living parts. In a
      // week without one (circuit overseer's visit) the last part takes its place,
      // so the bottom rows still line up across the month.
      const last = parts.length - 1;
      const tail = sec.key === "living" && last >= 0 && (isCbsPart(parts[last]) || last > 0) ? parts[last] : null;
      const band = el("div", { class: `clm-band ${sec.cls}` });
      parts.forEach((p, i) => { if (p !== tail) band.append(partRow(w, sec.key, i, p, ++n, used, i < last)); });
      card.append(band);
      if (sec.key === "living") {
        const cbs = tail && isCbsPart(tail);
        card.append(tail ? el("div", { class: `clm-band tail ${cbs ? "" : "no-reader"}` }, partRow(w, sec.key, last, tail, ++n, used, false))
          : el("div", { class: "clm-band tail no-reader" }));
        if (cbs) card.append(labelLine(tc("reading"), readerCell(w, `sections.living.${last}`, used), "reader"));
      }
    });

    card.append(labelLine(tc("prayer"), personCell(w, "closingPrayer", "clm.prayer", "brother", {}), "last"));
    return card;
  }

  // Delete straight away with an Undo, instead of a question every time.
  function removeWeek(w) {
    store.set("clm", store.get("clm").filter((x) => x.id !== w.id));
    toast(`${t("removed")} · ${fmtDate(w.date, lang)}`, "", { action: { label: t("undo"),
      onClick: () => { if (!store.get("clm").some((x) => x.id === w.id)) commit(w); } } });
  }

  // Placeholder for a midweek date with no saved week yet — UI-only (never
  // exported); one click creates the real blank week for that date. The ✕ marks
  // the date "no meeting" (memorial/convention) instead — Issue 3.
  function ghostCard(date) {
    return el("div", { class: "clm-week ghost", role: "button", tabIndex: 0,
      onClick: () => chooseAdd(date),
      onKeydown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); chooseAdd(date); } } },
      el("div", { class: "clm-week-head" },
        el("div", { class: "clm-photo" }, icon("calendar", 22)),
        el("div", { class: "clm-date" }, fmtDate(date, clang)),
        el("button", { class: "clm-wk-btn", type: "button",
          title: L("கூட்டம் இல்லை (நினைவு/மாநாடு)", "No meeting (memorial/convention)"),
          "aria-label": L("கூட்டம் இல்லை", "No meeting"),
          onClick: (e) => { e.stopPropagation(); addSkip(date); } }, icon("x", 14))),
      el("div", { class: "ghost-add" }, icon("plus", 20), el("span", {}, t("addWeek"))));
  }

  // A date marked "no meeting": same footprint as a week so the month still reads
  // left to right; one click brings the empty week back.
  function skipStrip(date) {
    return el("div", { class: "clm-week ghost skipped" },
      el("div", { class: "clm-week-head" }, el("div", { class: "clm-photo" }, icon("calendar", 22)), el("div", { class: "clm-date" }, fmtDate(date, clang))),
      el("div", { class: "ghost-add" }, el("span", {}, L("கூட்டம் இல்லை", "No meeting")),
        el("span", { class: "hint" }, L("நினைவு / மாநாடு", "Memorial / convention")),
        canEdit ? el("button", { class: "btn btn-sm", type: "button", onClick: () => removeSkip(date) }, L("மீட்டமை", "Restore")) : null));
  }

  // clmSkip is stored on meta.sheet (same per-congregation store as clmNotes /
  // clmIcons); store.set re-emits so the view re-renders without an explicit call.
  function clmSkipDates() { return ((store.get("meta") || {}).sheet || {}).clmSkip || []; }
  function writeSheet(patch) {
    const meta = { ...(store.get("meta") || {}) };
    meta.sheet = { ...(meta.sheet || {}), ...patch };
    store.set("meta", meta);
  }
  function addSkip(date) {
    const cur = clmSkipDates();
    if (!cur.includes(date)) writeSheet({ clmSkip: [...cur, date].sort() });
    toast(L("கூட்டம் இல்லை என குறிக்கப்பட்டது", "Marked: no meeting"), "ok");
  }
  function removeSkip(date) {
    writeSheet({ clmSkip: clmSkipDates().filter((d) => d !== date) });
    toast(t("saved"), "ok");
  }

  function labelLine(label, valueNode, mod = "") {
    return el("div", { class: `clm-line ${mod}` }, el("span", { class: "lbl" }, label), el("div", { class: "who" }, valueNode));
  }

  // Thin hover-reveal line on a part's lower edge → adds a blank part after idx.
  function insertLine(w, secKey, idx) {
    const label = L("இங்கே பகுதி சேர்", "Insert part here");
    return el("button", { class: "clm-insert", type: "button", title: label, "aria-label": label,
      onClick: () => p_insert(w, secKey, idx) }, el("span", { class: "clm-insert-btn" }, icon("plus", 12)));
  }

  // No per-week doc URL is stored, so this opens the workbook MONTH page.
  function openWol(date) {
    window.open(`https://wol.jw.org/${workbookMonthPath(new Date((date || firstOfMonthIso()) + "T00:00:00"), "en")}`, "_blank", "noopener");
  }

  function weekDateMenu(w) {
    const dateInp = el("input", { class: "input", type: "date", value: w.date || "" });
    modal({ title: L("தேதியை மாற்று", "Change date"), body: el("div", { class: "field" }, el("label", {}, t("date")), dateInp), actions: [
      { label: t("cancel"), onClick: (c) => c() },
      { label: t("save"), class: "btn-primary", onClick: (c) => {
        const d = dateInp.value;
        if (!d) return toast(t("date"), "danger");
        if (d !== w.date && store.get("clm").some((x) => x.date === d)) return toast(L("இந்த வாரம் ஏற்கெனவே உள்ளது", "Week exists"), "danger");
        const next = clone(w); next.date = d; editing = null; commit(next);
        // follow the week if it moved to another month, so it doesn't seem to vanish
        if (!inMonth(d)) { S.month = new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, 1); S.refresh(); }
        toast(t("saved"), "ok"); c();
      } },
    ] });
  }

  // Per-week theme colour picker. A row of light presets + a native colour input
  // (whatever the user picks is run through toPastel so it can never come out
  // dark), plus a "recommend from image" action enabled only when a thumbnail
  // exists. A manual pick is respected as-is — only the month pass spreads hues.
  function openTintPicker(w) {
    const body = el("div", { style: { display: "flex", flexDirection: "column", gap: "16px" } });
    let close = () => {};
    const apply = (hex) => {
      const next = clone(w);
      if (hex) next.tint = hex; else delete next.tint;
      editing = null; commit(next); toast(t("saved"), "ok"); close();
    };
    const isSel = (hex) => w.tint && w.tint.toLowerCase() === hex.toLowerCase();

    const presetRow = el("div", { class: "tint-presets" },
      ...PRESET_TINTS.map((hex) => el("button", {
        class: "tint-swatch" + (isSel(hex) ? " sel" : ""), type: "button", title: hex,
        style: { background: hex }, onClick: () => apply(hex),
      })));
    body.append(el("div", { class: "field" }, el("label", {}, L("வண்ணங்கள்", "Colors")), presetRow));

    const colorInp = el("input", { type: "color", class: "input",
      value: w.tint || "#eef3fb", style: { width: "56px", height: "34px", padding: "2px" } });
    body.append(el("div", { class: "field" }, el("label", {}, L("சொந்த வண்ணம்", "Custom color")),
      el("div", { class: "row", style: { gap: "8px" } }, colorInp,
        el("button", { class: "btn", onClick: () => apply(toPastel(hexToRgb(colorInp.value))) },
          L("இந்த வண்ணத்தைப் பயன்படுத்து", "Use this color")))));

    const recBtn = el("button", { class: "btn", disabled: !w.image,
      title: w.image ? "" : L("முதலில் படம் ஏற்றவும்", "Load an image first"),
      onClick: async () => {
        recBtn.disabled = true; const orig = recBtn.textContent;
        recBtn.textContent = L("மாதிரி எடுக்கிறது…", "Sampling…");
        const hex = await sampleImageColor(w.image, wolImageBlobCached);
        if (hex) apply(hex);
        else { toast(L("படத்திலிருந்து வண்ணம் எடுக்க முடியவில்லை", "Couldn't read a color from the image"), "danger");
          recBtn.disabled = false; recBtn.textContent = orig; }
      } }, icon("image", 15), L("படத்திலிருந்து பரிந்துரை", "Recommend from image"));

    const clearBtn = el("button", { class: "btn btn-ghost", disabled: !w.tint,
      onClick: () => apply(null) }, icon("x", 15), L("நீக்கு", "Clear"));

    body.append(el("div", { class: "row", style: { gap: "8px", flexWrap: "wrap" } }, recBtn, clearBtn));
    close = modal({ title: L("வார வண்ணம்", "Week color"), body }).close;
  }

  function partRow(w, secKey, idx, part, no, used, insertAfter) {
    const base = `sections.${secKey}.${idx}`;
    // Student portions (apply parts + the Bible Reading) carry ND / volunteer
    // bookkeeping; ctx lets the person cells open the reassign dialog.
    const student = isStudentPart(secKey, idx);
    const ctx = student ? { secKey, idx, part } : null;
    const who = el("div", { class: "who" });
    who.append(personCell(w, `${base}.assignee`, part.role || "clm.student", part.gender, used, secKey === "living",
      ctx && { ...ctx, slot: "assignee" }));
    if (secKey === "apply") who.append(assistantCell(w, `${base}.assistant`, part.role || "clm.student", part.gender, used,
      ctx && { ...ctx, slot: "assistant" }));
    if (student && ndList(part).length) who.append(ndMarks(w, secKey, idx, part));

    const unit = clang === "ta" ? "நிமி" : "min";
    const minPath = `${base}.min`;
    const minCell = editing && editing.weekId === w.id && editing.path === minPath
      ? el("span", { class: "min" }, minInput(w, minPath))
      : el("span", { class: "min cell", ...editProps(() => startEdit(w, minPath, "min")) }, part.min ? `${part.min} ${unit}` : "—");

    // Apply-section portion type (SC/FU/MD/EB/T) — feeds the portions matrix.
    const typeLabel = lang === "ta" ? "பகுதி வகை" : "Portion type";
    const typeSel = secKey !== "apply" ? null : canEdit
      ? el("select", { class: "type-chip", title: typeLabel, "aria-label": typeLabel,
          onChange: (e) => { const next = clone(w); setPath(next, `${base}.type`, e.target.value || null); editing = null; commit(next); } },
          el("option", { value: "" }, "—"),
          ...PORTION_TYPES.map((c) => el("option", { value: c, selected: part.type === c }, c)))
      : (part.type ? el("span", { class: "type-chip static" }, part.type) : null);

    const noBtn = el("button", { class: "no", type: "button", "aria-haspopup": "dialog",
      "aria-label": `${no}. ${part.title || partKind(secKey, idx, part) || L("விவரங்கள்", "Details")}` }, String(no));
    partDetails(noBtn, w, secKey, idx, part, no);
    return el("div", { class: "clm-part" },
      noBtn, minCell, who,
      el("span", { class: "tools" }, typeSel,
        canEdit ? el("button", { class: "rm", type: "button", title: L("பகுதியை நீக்கு", "Remove part"), "aria-label": L("பகுதியை நீக்கு", "Remove part"),
          onClick: () => p_remove(w, secKey, idx) }, icon("x", 13)) : null),
      canEdit && insertAfter ? insertLine(w, secKey, idx) : null);
  }

  /* ---------- ND (Not Done) + volunteer bookkeeping ---------- */
  // Small "ND · <name>" chips under a student part, each removable.
  function ndMarks(w, secKey, idx, part) {
    return el("span", { class: "nd-marks" }, ndList(part).map((r) =>
      el("span", { class: `nd-chip ${r.vol ? "vol" : ""}`,
        title: `${t("notDone")}${r.slot === "assistant" ? ` · ${t("assistant")}` : ""}${r.vol ? ` · ${t("volunteer")}` : ""}${canEdit ? ` — ${t("removeNd")}` : ""}`,
        onClick: canEdit ? (e) => {
          e.stopPropagation();
          const next = clone(w);
          removeNd(next.sections[secKey][idx], r.id, r.slot);
          editing = null; commit(next);
        } : null },
      "ND ", pubName(r.id))));
  }

  // Someone is already down for this portion: switch them, either leaving no
  // trace or recording that they did not do it. Both choices are always shown.
  function openSwitch(w, ctx, role, gender) {
    const { secKey, idx, slot } = ctx, part = w.sections[secKey][idx], prev = part[slot];
    let nextId = null, layer = null;
    const volChk = el("input", { type: "checkbox" });
    const volRow = el("label", { class: "check", hidden: true }, volChk, el("span", { class: "ta" }));
    const swap = el("button", { class: "choice", type: "button", disabled: true, onClick: () => save(false) },
      el("b", {}, L("மாற்று மட்டும்", "Just switch")), el("span", { class: "ta" }, L(`${pubName(prev)} பற்றி எந்தப் பதிவும் இருக்காது`, `Nothing is recorded for ${pubName(prev)}`)));
    const ndName = el("b", {});
    const nd = el("button", { class: "choice nd", type: "button", onClick: () => save(true) }, ndName,
      el("span", { class: "ta" }, L(`${pubName(prev)} மாணவர் பகுதிகளில் ND ஆக இருப்பார்; அடுத்த வாய்ப்புக்குக் காத்திருப்பார்`, `${pubName(prev)} shows as ND in Student portions and stays due for a turn`)));
    const refresh = () => {
      swap.disabled = !nextId; volRow.hidden = !nextId;
      volRow.lastChild.textContent = nextId ? `${pubName(nextId)} — ${t("isVolunteer")}` : "";
      ndName.textContent = nextId ? L("செய்யவில்லை எனக் குறித்து மாற்று", "Mark not done, and switch") : L("செய்யவில்லை எனக் குறி, இடத்தைக் காலியாக விடு", "Mark not done, leave it open");
    };
    const save = (markNd) => {
      const next = clone(w);
      reassign(next.sections[secKey][idx], slot, nextId, { markNd, volunteer: volChk.checked });
      layer.close(); change(w, next, nextId ? `${pubName(prev)} → ${pubName(nextId)}` : markNd ? `${pubName(prev)} — ${t("notDone")}` : `${t("removed")} · ${pubName(prev)}`);
    };
    const picker = combo({ options: optionsFor(role, gender).filter((o) => o.value !== prev), value: null, autofocus: true,
      placeholder: L("புதியவரின் பெயர்", "Name of the new person"), onSelect: (v) => { nextId = v; volChk.checked = false; refresh(); if (v) setTimeout(() => swap.focus(), 0); } });
    refresh();
    layer = modal({ title: t("changeAssignment"), body: el("div", { class: "form" },
      el("div", { class: "now" }, el("b", { class: "ta" }, pubName(prev)),
        el("span", { class: "ta" }, [partKind(secKey, idx, part), slot === "assistant" ? t("assistant") : "", shortIso(w.date)].filter(Boolean).join(" · "))),
      el("div", { class: "field" }, el("label", {}, L("யாருக்கு மாற்ற வேண்டும்?", "Switch to")), picker), volRow,
      el("div", { class: "choices" }, swap, nd)),
      actions: [{ label: L("பெயரை நீக்கு", "Remove the name"), class: "btn-danger-quiet", start: true, onClick: () => { nextId = null; save(false); } }, { label: t("cancel") }] });
  }

  // Commit with a way back, as long as the week hasn't changed again meanwhile.
  function change(before, next, message) {
    editing = null; commit(next);
    const after = JSON.stringify(next);
    toast(message, "", { action: { label: t("undo"), onClick: () => {
      const cur = store.get("clm").find((x) => x.id === before.id);
      if (cur && JSON.stringify(cur) === after) commit(before);
      else toast(L("அதன்பிறகு மாற்றங்கள் உள்ளன", "The week has changed since"), "danger");
    } } });
  }

  // An empty place being filled: the only question is whether they volunteered.
  function commitStudentSlot(w, ctx, nextId) {
    const prevId = getPath(w, `sections.${ctx.secKey}.${ctx.idx}.${ctx.slot}`) || null;
    if (prevId === nextId) { editing = null; return S.refresh(); }
    let answered = false;
    const finish = (close, volunteer) => {
      answered = true; close();
      const next = clone(w);
      reassign(next.sections[ctx.secKey][ctx.idx], ctx.slot, nextId, { volunteer });
      editing = null; commit(next);
    };
    modal({ title: pubName(nextId), body: el("p", { class: "ta" }, L("கடைசி நேரத்தில் தானாக முன்வந்தாரா?", "Did they volunteer at the last minute?")),
      actions: [{ label: L("ஆம், முன்வந்தார்", "Yes, a volunteer"), onClick: (c) => finish(c, true) },
        { label: L("இல்லை, வழக்கமான நியமனம்", "No, a normal assignment"), class: "btn-primary", onClick: (c) => finish(c, false) }],
      onClose: () => { if (!answered) { editing = null; S.refresh(); } } });
  }

  /* ---------- portion details (hover or tap the number) ---------- */
  function partKind(secKey, idx, part) {
    if (secKey === "treasures") return idx === 2 ? L("பைபிள் வாசிப்பு", "Bible reading") : roleLabel(part.role || ["clm.treasures", "clm.gems"][idx] || "clm.treasures", lang);
    if (secKey === "apply") return PORTION_NAMES[part.type] ? L(...PORTION_NAMES[part.type]) : L("மாணவர் பகுதி", "Student portion");
    return isCbsPart(part) ? L("சபை பைபிள் படிப்பு", "Congregation Bible study") : L("பகுதி", "Part");
  }

  function partDetails(btn, w, secKey, idx, part, no) {
    let pop = null, timer = null, pinned = false;
    const later = (fn, ms) => { clearTimeout(timer); timer = setTimeout(fn, ms); };
    const close = () => {
      clearTimeout(timer); if (!pop) return;
      pop.remove(); pop = null; pinned = false; btn.setAttribute("aria-expanded", "false");
      document.removeEventListener("pointerdown", away, true); document.removeEventListener("keydown", esc, true);
      window.removeEventListener("scroll", close, true); window.removeEventListener("resize", close);
    };
    const away = (e) => { if (pop && !pop.contains(e.target) && !btn.contains(e.target)) close(); };
    const esc = (e) => { if (e.key === "Escape") { e.stopPropagation(); close(); btn.focus({ preventScroll: true }); } };
    const place = () => {
      const r = btn.getBoundingClientRect(), b = pop.getBoundingClientRect(), gap = 8;
      const right = r.right + gap + b.width <= innerWidth - 8;
      pop.style.left = `${right ? r.right + gap : Math.max(8, Math.min(r.left, innerWidth - b.width - 8))}px`;
      const top = right ? r.top - 10 : r.bottom + gap + b.height <= innerHeight - 8 ? r.bottom + gap : r.top - gap - b.height;
      pop.style.top = `${Math.max(8, Math.min(top, innerHeight - b.height - 8))}px`;
    };
    const open = () => {
      if (pop) return;
      document.querySelectorAll(".part-pop").forEach((n) => n.remove());
      const sec = CLM_SECTIONS.find((x) => x.key === secKey);
      const last = (id, role) => memoAll.filter((a) => a.pubId === id && a.role === role && a.date && a.date < w.date).reduce((m, a) => (a.date > m ? a.date : m), "");
      const person = (label, id, role, vol) => id ? [el("dt", {}, label), el("dd", { class: "ta" }, pubName(id), vol ? ` (${t("volunteer")})` : "",
        el("small", {}, last(id, role) ? `${L("இதற்கு முன்", "Before this")}: ${shortIso(last(id, role))}` : L("முதல் முறை", "First time")))] : null;
      const role = part.role || (secKey === "apply" ? "clm.student" : secKey === "living" ? "clm.living" : "clm.treasures");
      const kind = partKind(secKey, idx, part);
      const title = el("div", { class: "pp-title" });
      // the heading already says what kind of part it is: don't print it twice
      const plain = part.title && part.title === (secKey === "apply" ? PORTION_NAMES[part.type]?.[0] : kind);
      const show = () => title.replaceChildren(plain ? "" : el("h4", { class: "ta" }, part.title || L("தலைப்பு இல்லை", "No title yet")),
        canEdit ? el("button", { class: "link", type: "button", onClick: edit }, part.title ? L("தலைப்பைத் திருத்து", "Edit title") : L("தலைப்பைச் சேர்", "Add a title")) : "");
      const edit = () => {
        pinned = true;
        const inp = el("textarea", { class: "input ta", rows: 3, "aria-label": L("தலைப்பு", "Title") }); inp.value = part.title || "";
        const save = () => { const v = inp.value.replace(/\s+/g, " ").trim(); close(); if (v === (part.title || "")) return;
          const next = clone(w), q = next.sections[secKey][idx]; if (v) q.title = v; else delete q.title; change(w, next, t("saved")); };
        inp.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); save(); } });
        title.replaceChildren(inp, el("div", { class: "row pp-act" }, el("button", { class: "btn btn-sm btn-primary", type: "button", onClick: save }, t("save")), el("button", { class: "btn btn-sm", type: "button", onClick: () => { show(); place(); } }, t("cancel"))));
        place(); inp.focus({ preventScroll: true });
      };
      show();
      pop = el("div", { class: `part-pop ${sec.cls}`, role: "dialog", "aria-label": `${no}. ${kind}` },
        el("header", {}, clmIcon(secKey, 20), el("span", {}, `${no}. ${kind}`), part.min ? el("span", { class: "pp-min" }, `${part.min} ${L("நிமி", "min")}`) : null),
        el("div", { class: "pp-body" }, title,
          el("dl", {}, person(secKey === "apply" ? L("மாணவர்", "Student") : isCbsPart(part) ? L("நடத்துபவர்", "Conductor") : L("நியமிக்கப்பட்டவர்", "Assigned to"), part.assignee, role, isVolunteer(part, "assignee")),
            person(t("assistant"), part.assistant, "clm.student", isVolunteer(part, "assistant")),
            person(t("reader"), typeof part.reader === "string" ? part.reader : null, "clm.cbs.reader"),
            ndList(part).length ? [el("dt", {}, t("notDone")), el("dd", { class: "ta" }, ndList(part).map((r) => pubName(r.id)).join(", "))] : null)));
      pop.addEventListener("mouseenter", () => clearTimeout(timer));
      pop.addEventListener("mouseleave", () => { if (!pinned) later(close, 180); });
      document.body.append(pop); place(); btn.setAttribute("aria-expanded", "true");
      document.addEventListener("pointerdown", away, true); document.addEventListener("keydown", esc, true);
      window.addEventListener("scroll", close, true); window.addEventListener("resize", close);
    };
    btn.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") later(open, 140); });
    btn.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse" && !pinned) later(close, 180); });
    btn.addEventListener("click", () => { if (pop && pinned) return close(); clearTimeout(timer); open(); pinned = true; });
  }

  /* ---------- editable cells ---------- */
  // Click / Enter / Space open the inline editor; nothing at all for viewers.
  function editProps(open) {
    return canEdit ? { role: "button", tabIndex: 0, onClick: open,
      onKeydown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); } } } : {};
  }
  function isEditingAt(w, path) { return canEdit && editing && editing.weekId === w.id && editing.path === path; }
  // Left without choosing → put the cell back as it was.
  function stopEdit(path) { if (editing && editing.path === path) { editing = null; S.refresh(); } }

  // One assignment slot as shown on the sheet, plus its flags: dup (also has
  // another part that week), warn (not marked as qualified), vol (volunteer).
  function slotCell(w, path, val, text, { role, used, vol, empty, cls = "", onOpen }) {
    const dup = val && used[val] > 1;
    const warn = val && role && !pubs.find((p) => p.id === val && (p.roles || []).includes(role));
    const tip = [vol && t("volunteer"),
      dup && L("இந்த வாரம் வேறு பகுதியும் உள்ளது", "Also has another part this week"),
      warn && L("இந்தப் பொறுப்புக்கு குறிக்கப்படவில்லை", "Not marked for this role")].filter(Boolean).join(" · ");
    return el("span", { class: `cell ta ${cls} ${text ? "" : "empty"} ${dup ? "dup" : ""} ${warn ? "warn" : ""} ${vol ? "vol" : ""}`,
      ...(tip ? { title: tip } : {}), ...editProps(onOpen || (() => startEdit(w, path, "person"))) },
      text || (canEdit ? `+ ${empty || t("assign")}` : "—"), vol ? el("sup", { class: "vol-mark" }, "V") : null);
  }

  function personCell(w, path, role, gender, used, allowFree = false, ctx = null) {
    const val = getPath(w, path);
    const titlePath = path.replace(".assignee", ".title");
    const title = allowFree ? getPath(w, titlePath) : null;
    if (isEditingAt(w, path)) {
      return combo({
        options: optionsFor(role, gender), value: val || title || null, placeholder: t("assign"),
        allowFree, freeOnBlur: false, autofocus: true, onCancel: () => stopEdit(path),
        onSelect: (v) => {
          const isPerson = pubs.some((p) => p.id === v);
          if (ctx) return commitStudentSlot(w, ctx, v);
          const next = clone(w);
          // Living parts hold a topic AND a person: choosing a person keeps the
          // topic; typed text replaces it; clearing removes the person first.
          if (!allowFree || isPerson) setPath(next, path, v);
          else if (v) { setPath(next, titlePath, v); setPath(next, path, null); }
          else if (val) setPath(next, path, null);
          else setPath(next, titlePath, null);
          editing = null; commit(next);
        },
      });
    }
    return slotCell(w, path, val, val ? pubName(val) : (title || ""), { role, used, vol: ctx && val && isVolunteer(ctx.part, ctx.slot), onOpen: ctx && val ? () => openSwitch(w, ctx, role, gender) : null });
  }

  function assistantCell(w, path, role, gender, used, ctx = null) {
    const val = getPath(w, path);
    if (isEditingAt(w, path)) {
      return combo({ options: optionsFor(role, gender), value: val || null, placeholder: t("assistant"), autofocus: true, onCancel: () => stopEdit(path),
        onSelect: (v) => {
          if (ctx) return commitStudentSlot(w, ctx, v);
          const next = clone(w); setPath(next, path, v); editing = null; commit(next);
        } });
    }
    if (!val && !canEdit) return el("span", {});
    // An empty assistant slot stays out of the way until the row is hovered:
    // talks have no assistant.
    return slotCell(w, path, val, pubName(val), { role, used, empty: t("assistant"), cls: "assistant", vol: ctx && val && isVolunteer(ctx.part, ctx.slot), onOpen: ctx && val ? () => openSwitch(w, ctx, role, gender) : null });
  }

  // Bible Study reader, on the வாசிப்பு row. Clearing it keeps the part a Bible
  // Study (reader -> `true` sentinel + cbs flag), which clmSheet.js relies on.
  function readerCell(w, base, used) {
    const path = `${base}.reader`;
    const raw = getPath(w, path);
    const val = typeof raw === "string" ? raw : null;
    if (isEditingAt(w, path)) {
      return combo({ options: optionsFor("clm.cbs.reader", "brother"), value: val, placeholder: t("reader"), autofocus: true, onCancel: () => stopEdit(path),
        onSelect: (v) => {
          const next = clone(w);
          setPath(next, `${base}.cbs`, true);
          setPath(next, path, v || true);
          editing = null; commit(next);
        } });
    }
    return slotCell(w, path, val, pubName(val), { role: "clm.cbs.reader", used });
  }

  function minInput(w, path) {
    const inp = el("input", { class: "input", type: "number", min: 1, max: 90, value: getPath(w, path) || "" });
    const done = () => {
      if ((parseInt(inp.value) || null) === (getPath(w, path) || null)) return stopEdit(path);   // unchanged → no save
      const next = clone(w); setPath(next, path, parseInt(inp.value) || null); editing = null; commit(next); };
    inp.addEventListener("blur", done);
    inp.addEventListener("keydown", (e) => { if (e.key === "Enter") inp.blur(); if (e.key === "Escape") { inp.value = getPath(w, path) || ""; inp.blur(); } });
    setTimeout(() => inp.focus({ preventScroll: true }), 0);
    return inp;
  }

  function startEdit(w, path, type) { editing = { weekId: w.id, path, type }; S.refresh(); }

  function optionsFor(role, gender) {
    // role-specific last-assigned, for least-recently-used ranking
    const roleLast = {};
    for (const a of memoAll) if (a.role === role && a.date && (!roleLast[a.pubId] || a.date > roleLast[a.pubId])) roleLast[a.pubId] = a.date;
    const eligible = pubs.filter((p) => p.active !== false && (!role || (p.roles || []).includes(role)) && (!gender || p.gender === gender));
    const active = eligible.filter((p) => !p.exempt)
      .sort((a, b) => (roleLast[a.id] || "").localeCompare(roleLast[b.id] || "") || pubLabel(a, lang).localeCompare(pubLabel(b, lang)))
      .map((p) => ({ value: p.id, label: pubLabel(p, lang), meta: metaFor(p) }));
    // exempt publishers stay pickable, but sink to the bottom flagged as such
    const exempt = eligible.filter((p) => p.exempt)
      .sort((a, b) => pubLabel(a, lang).localeCompare(pubLabel(b, lang)))
      .map((p) => ({ value: p.id, label: pubLabel(p, lang), meta: t("exempt") }));
    // anyone else can still be found by typing (the cell then shows the amber marker)
    const listed = new Set(eligible.map((p) => p.id));
    const others = pubs.filter((p) => p.active !== false && !listed.has(p.id) && (!gender || p.gender === gender))
      .sort((a, b) => pubLabel(a, lang).localeCompare(pubLabel(b, lang)))
      .map((p) => ({ value: p.id, label: pubLabel(p, lang), meta: t("notMarked"), extra: true }));
    return [...active, ...exempt, ...others].map((o) => { const p = pubs.find((x) => x.id === o.value); return { ...o, alt: `${p.name || ""} ${p.nameEn || ""}` }; });
  }

  /* ---------- part add/remove ---------- */
  function p_add(w, secKey) {
    const next = clone(w);
    next.sections[secKey] = next.sections[secKey] || [];
    next.sections[secKey].push(newPart(secKey));
    editing = null; commit(next);
  }
  // Insert a blank part BETWEEN existing parts, right after `idx` in the section.
  function p_insert(w, secKey, idx) {
    const next = clone(w);
    next.sections[secKey] = next.sections[secKey] || [];
    next.sections[secKey].splice(idx + 1, 0, newPart(secKey));
    editing = null; commit(next);
  }
  // Same shape as an appended part (min + role); a titled "Local Needs"-style
  // part is produced by the editor when the user types a free-text title.
  function newPart(secKey) {
    const role = secKey === "treasures" ? "clm.treasures" : secKey === "apply" ? "clm.student" : "clm.living";
    return { min: 4, role };
  }
  function p_remove(w, secKey, idx) {
    const next = clone(w); next.sections[secKey].splice(idx, 1);
    change(w, next, t("removed"));
  }

  function duplicateLast() {
    const prev = store.get("clm").filter((w) => (w.date || "") < firstOfMonthIso()).sort((a, b) => b.date.localeCompare(a.date))[0]
      || store.get("clm").slice(-1)[0];
    if (!prev) return toast(L("நகலெடுக்க எதுவும் இல்லை", "Nothing to copy"), "danger");
    const d = defaultDate();
    if (store.get("clm").some((w) => w.date === d)) return toast(L("இந்த வாரம் ஏற்கெனவே உள்ளது", "Week exists"), "danger");
    const copy = clone(prev); copy.id = uid("w"); copy.date = d;
    commit(copy); toast(t("saved"), "ok");
  }

  function doExport() {
    exportMenu({
      getHtml: async () => buildClmHtml(await embedWeekImages(weeks), { congName: congLabel(clang), month: S.month, lang: clang, name: pubName, pubs, ...(await clmPrefs()) }),
      filename: `clm-${monthName(S.month, "en").replace(" ", "-").toLowerCase()}`,
      landscape: true, contentWidth: clmSheetWidth, title: `${t("clm")} — ${monthName(S.month, lang)}`,
    });
  }
  function doExportWeek(w) {
    exportMenu({
      getHtml: async () => buildClmWeekHtml((await embedWeekImages([w]))[0], { lang: clang, name: pubName, pubs, ...(await clmPrefs()) }),
      filename: `clm-week-${w.date}`,
      landscape: false, contentWidth: clmSheetWidth, title: `${t("clm")} — ${fmtDate(w.date, lang)}`,
    });
  }
  // Section icons: per-congregation override (meta.sheet.clmIcons) else the
  // bundled defaults, embedded as data: URIs (the remote PDF backend can't
  // fetch relative asset URLs). Missing assets resolve to "" → export still works.
  async function clmPrefs() {
    const sheet = (store.get("meta") || {}).sheet || {};
    const icons = sheet.clmIcons || await loadDefaultIcons();
    return { tints: sheet.tints, notes: sheet.clmNotes, icons };
  }
  async function loadDefaultIcons() {
    const [treasures, ministry, living] = await Promise.all([
      assetDataUri("assets/clm/treasures.jpg"),
      assetDataUri("assets/clm/ministry.jpg"),
      assetDataUri("assets/clm/living.jpg"),
    ]);
    return { treasures, ministry, living };
  }

  /* ---------- notes (குறிப்பு) — Issue 4 ---------- */
  // The notes that will print on the exported sheet (0–3 lines). clmPrefs() reads
  // the same meta.sheet.clmNotes and feeds it to buildClmHtml, so what's edited
  // here is exactly what prints.
  function clmNotesList() { return (((store.get("meta") || {}).sheet || {}).clmNotes || []).slice(0, 3); }

  // Read-only preview shown on the page (everyone sees what will print).
  function notesStrip() {
    const notes = clmNotesList();
    if (!notes.length) return null;
    return el("div", { class: "clm-notes-view", ...editProps(openNotes) },
      el("b", {}, clang === "ta" ? "குறிப்பு:" : "Note:"),
      el("ol", {}, notes.map((n) => el("li", {}, n))));
  }

  // Compact editor (up to 3 lines) → writes meta.sheet.clmNotes. canEdit-gated
  // (the button is only rendered for editors).
  function openNotes() {
    const rows = el("div", { style: { display: "flex", flexDirection: "column", gap: "8px" } });
    const draft = () => [...rows.querySelectorAll("input")].map((i) => i.value.trim()).filter(Boolean).slice(0, 3);
    const addBtn = el("button", { class: "btn btn-sm", type: "button", onClick: () => addRow() }, icon("plus", 14), L("வரி சேர்", "Add line"));
    const syncAdd = () => { addBtn.disabled = rows.children.length >= 3; };
    const addRow = (val = "") => {
      if (rows.children.length >= 3) return;
      const inp = el("input", { class: "input", value: val, maxLength: 200, placeholder: L("குறிப்பு வரி", "Note line") });
      const row = el("div", { class: "row", style: { gap: "8px" } }, inp,
        el("button", { class: "btn btn-icon btn-ghost btn-sm", type: "button", title: t("delete"),
          onClick: () => { row.remove(); syncAdd(); } }, icon("x", 15)));
      rows.append(row); syncAdd(); inp.focus();
    };
    clmNotesList().forEach((n) => addRow(n));
    syncAdd();
    const body = el("div", { style: { display: "flex", flexDirection: "column", gap: "14px" } },
      el("p", { class: "hint", style: { fontSize: "var(--fs-md)" } },
        L("ஏற்றுமதி செய்யப்படும் அட்டவணையின் கீழே 3 குறிப்பு வரிகள் வரை அச்சிடப்படும்.",
          "Up to 3 note lines print at the bottom of the exported sheet.")),
      rows, el("div", { class: "row" }, addBtn));
    modal({ title: L("குறிப்பு", "Notes"), body, actions: [
      { label: L("ரத்து", "Cancel"), onClick: (c) => c() },
      { label: L("சேமி", "Save"), class: "btn-primary", onClick: (c) => { writeSheet({ clmNotes: draft() }); toast(t("saved"), "ok"); c(); } },
    ] });
  }

  /* ---------- assignment helper drawer ---------- */
  function openHelper() {
    // Helper drawer is app chrome → names follow the UI language.
    const nm = (id) => { const p = pubs.find((x) => x.id === id); return p ? pubLabel(p, lang) : (id || "—"); };
    const L = (ta, en) => (lang === "ta" ? ta : en);
    const rowLine = (main, meta) => el("div", { class: "spread", style: { padding: "7px 0", borderBottom: "1px solid var(--border)" } },
      el("span", { class: "ta" }, main), el("span", { class: "hint" }, meta || ""));
    const section = (title, nodes) => el("div", { style: { marginTop: "18px" } },
      el("h4", { class: "form-h" }, title), ...nodes);

    // a) Missing longest — top 10 active, non-exempt, sorted by days-since-last
    const missing = missingSince(null, memoAll).slice(0, 10).map((m) =>
      rowLine(nm(m.p.id), m.days == null ? t("never") : L(`${m.days} நாட்கள்`, `${m.days} days`)
        + (m.last ? ` · ${shortIso(m.last)}` : "")));
    // b) Frequent recently — recentRepeats(8)
    const frequent = recentRepeats(8, memoAll).map((r) => rowLine(nm(r.p.id), `×${r.count}`));
    // c) Pair history — pick a person, show their partners
    const pairBox = el("div", { style: { marginTop: "6px" } });
    const pairCombo = combo({
      options: pubs.filter((p) => p.active !== false).sort((a, b) => pubLabel(a, lang).localeCompare(pubLabel(b, lang)))
        .map((p) => ({ value: p.id, label: pubLabel(p, lang) })),
      placeholder: L("நபரைத் தேர்வுசெய்", "Choose a person"),
      onSelect: (v) => {
        pairBox.replaceChildren();
        if (!v) return;
        const s = statsFor(v, memoAll);
        if (!s.partners.length) { pairBox.append(el("p", { class: "muted" }, "—")); return; }
        s.partners.forEach(([id, n]) => {
          const last = s.history.find((h) => h.partnerId === id);
          pairBox.append(rowLine(nm(id), `×${n}${last ? " · " + shortIso(last.date) : ""}`));
        });
      },
    });

    drawer({ title: t("helper"), body: el("div", {},
      section(L("நீண்ட நாட்களாக இல்லாதவர்கள்", "Missing longest"), missing.length ? missing : [el("p", { class: "muted" }, "—")]),
      section(L("அடிக்கடி வருபவர்கள்", "Frequent recently"), frequent.length ? frequent : [el("p", { class: "muted" }, "—")]),
      section(L("ஜோடி வரலாறு", "Pair history"), [pairCombo, pairBox])) });
  }

  /* ---------- wol weekly thumbnails ---------- */
  async function loadImages() {
    try {
      toast(lang === "ta" ? "படங்கள் ஏற்றப்படுகிறது…" : "Loading images…");
      const wolWeeks = await fetchWeekImages(S.month, "en");
      let count = 0;
      // re-read saved weeks fresh each commit (commit mutates the store doc)
      for (const w of store.get("clm").filter((x) => inMonth(x.date))) {
        const img = matchWeekImage(wolWeeks, w.date);
        if (img) { const next = clone(w); next.image = img; commit(next); count++; }
      }
      toast(count
        ? (lang === "ta" ? `${count} படங்கள் சேர்க்கப்பட்டன` : `${count} images added`)
        : (lang === "ta" ? "பொருந்தும் படங்கள் இல்லை" : "No matching images"), count ? "ok" : "danger");
    } catch (e) {
      toast((lang === "ta" ? "படங்கள் ஏற்ற முடியவில்லை: " : "Could not load images: ") + (e.message || ""), "danger");
    }
  }

  /* ---------- intelligent pre-fill from wol.jw.org ---------- */
  // Chooser: every "add week" entry point (button, ghost card) offers Manual
  // (blank week, the old behaviour) or Auto-fill (parse the wol program).
  function chooseAdd(date) {
    const dateInp = el("input", { class: "input", type: "date", value: date });
    const go = (fn) => (c) => {
      const d = dateInp.value;
      if (!d) return toast(t("date"), "danger");
      if (store.get("clm").some((w) => w.date === d)) return toast(L("இந்த வாரம் ஏற்கெனவே உள்ளது", "Week exists"), "danger");
      c(); fn(d);
      if (!inMonth(d)) { S.month = new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, 1); S.refresh(); }
    };
    modal({
      title: t("addWeek"),
      body: el("div", { class: "col", style: { gap: "14px" } },
        el("div", { class: "field" }, el("label", {}, t("date")), dateInp),
        el("p", { class: "hint", style: { fontSize: "var(--fs-sm)" } },
          L("தானியங்கி: பகுதிகள், நேரம், படம் ஆகியவற்றை wol.jw.org இலிருந்து எடுக்கும். கைமுறை: காலி வாரம்.",
            "Auto-fill takes the parts, times and picture from wol.jw.org. Manual starts a blank week."))),
      actions: [
        { label: t("manual"), onClick: go((d) => { commit(blankWeek(d)); toast(t("saved"), "ok"); }) },
        { label: t("autoFill"), class: "btn-primary", onClick: go(autoFillWeek) },
      ],
    });
  }

  // Build the app's week record from a parsed wol program. Names/assignees stay
  // empty; durations, part types, titles, CBS flag + week image are prefilled.
  function weekFromProgram(date, program, image) {
    const treasures = program.treasures.map((p) => ({
      min: p.min || undefined, title: p.title || undefined, gender: "brother",
      role: p.kind === "gems" ? "clm.gems" : p.kind === "reading" ? "clm.student" : "clm.treasures",
    }));
    const apply = program.apply.map((p) => ({ min: p.min || undefined, role: "clm.student", type: p.type || null }));
    const living = program.living.map((p) => p.cbs
      // reader:true is the CBS sentinel (clm.js/clmSheet.js) → keeps the part CBS
      // and shows the "+ Reader" affordance even with no reader assigned yet.
      ? { min: p.min || 30, title: p.title || undefined, role: "clm.cbs.conductor", gender: "brother", cbs: true, reader: true }
      : { min: p.min || undefined, title: p.title || undefined, role: "clm.living", gender: "brother" });
    return { id: uid("w"), date, chairman: null, openingPrayer: null, closingPrayer: null,
      image: image || undefined, sections: { treasures, apply, living } };
  }

  // Resolve ONE date against pre-fetched month weeks → {status, week?, msg}.
  // status: "ok" (week built), "skip" (memorial / unpublished / unparseable).
  async function planWeek(date, weeks, hasMemorial) {
    const hit = matchWeek(weeks, date);
    if (!hit) return { status: "skip", msg: hasMemorial
      ? L("நினைவு ஆசரிப்பு வாரம் — நடு வார கூட்டம் இல்லை", "Memorial week — no midweek meeting")
      : L("இந்த வாரத்திற்கு நிரல் கிடைக்கவில்லை (இன்னும் வெளியிடப்படவில்லை)", "No program for this week (not published yet)") };
    // Titles prefill in the schedule-content language (mixed mode → Tamil);
    // fetchWeekProgram falls back to English when the ta edition is missing.
    const { program } = await fetchWeekProgram(hit.docPath, clang);
    // Guard against a partially-published / non-meeting page: never write a
    // malformed week — require all three sections to have parsed at least once.
    if (!program || !program.treasures.length || !program.apply.length || !program.living.length)
      return { status: "skip", msg: L("இந்த வாரத்தைப் பகுப்பாய்வு செய்ய முடியவில்லை — தவிர்க்கப்பட்டது", "Couldn't read this week's program — skipped") };
    return { status: "ok", week: weekFromProgram(date, program, hit.img) };
  }

  async function autoFillWeek(date) {
    if (autofillRunning) return toast(L("ஏற்கனவே இயங்குகிறது", "Already running"), "danger");
    if (store.get("clm").some((w) => w.date === date)) return toast(L("இந்த வாரம் ஏற்கெனவே உள்ளது", "Week exists"), "danger");
    autofillRunning = true; S.refresh();   // re-render → auto-fill buttons show disabled
    const tst = toast(L("wol.jw.org இலிருந்து ஏற்றுகிறது…", "Fetching from wol.jw.org…"), "", { persist: true });
    try {
      const { weeks, hasMemorial } = await fetchMonthPrograms(new Date(date + "T00:00:00"), "en");
      const r = await planWeek(date, weeks, hasMemorial);
      if (r.status === "ok") { commit(r.week); tst.update(L("வாரம் நிரப்பப்பட்டது", "Week pre-filled"), "ok"); }
      else tst.update(r.msg, "danger");
    } catch (e) {
      tst.update(L("தானாக நிரப்ப முடியவில்லை: ", "Auto-fill failed: ") + (e.message || ""), "danger");
    } finally {
      autofillRunning = false; S.refresh();
    }
  }

  // Month-level: pre-create every MISSING midweek week of the current month.
  // Existing weeks are never overwritten; skipped weeks (memorial/unpublished)
  // are counted and reported.
  async function autoFillMonth() {
    if (autofillRunning) return toast(L("ஏற்கனவே இயங்குகிறது", "Already running"), "danger");
    const existing = store.get("clm").map((w) => w.date).filter(Boolean);
    const skip = clmSkipDates();
    // Never create a week for a skipped (no-meeting) date, nor a second week in a
    // calendar week that already has one (same Wed→Thu default-shift guard as the
    // ghost list — Issues 2 & 3).
    const dates = pendingWeekDates(existing, kindMeetingDays("clm").flatMap((wd) => monthDates(wd)))
      .filter((d) => !skip.includes(d) && !existing.some((e) => sameIsoWeek(e, d)));
    if (!dates.length) return toast(L("சேர்க்க வேண்டிய வாரங்கள் இல்லை", "No missing weeks to add"), "danger");
    autofillRunning = true; S.refresh();   // re-render → auto-fill buttons show disabled
    const tst = toast(L("wol.jw.org இலிருந்து ஏற்றுகிறது…", "Fetching from wol.jw.org…"), "", { persist: true });
    try {
      // prefetchDocs batches every week's doc page through the background job
      // (survives Catalyst's ~60s request cap); onProgress drives the "3/9 …" toast.
      const { weeks, hasMemorial } = await fetchMonthPrograms(S.month, "en", {
        prefetchDocs: true,
        onProgress: (done, total) =>
          tst.update(L(`${done}/${total} ஏற்றுகிறது…`, `Loading ${done}/${total}…`), "", { persist: true }),
      });
      let created = 0, skipped = 0, memorial = 0;
      for (const d of dates) {
        if (store.get("clm").some((w) => w.date === d)) { skipped++; continue; } // never overwrite
        const r = await planWeek(d, weeks, hasMemorial);
        if (r.status === "ok") { commit(r.week); created++; }
        else { skipped++; if (/memorial|நினைவு/i.test(r.msg)) memorial++; }
      }
      // Colour the whole month (including the weeks just created) — distinct per
      // month. Best-effort: a colouring failure never fails the auto-fill.
      const monthWeeks = monthWeeksInOrder();
      if (monthWeeks.length) {
        tst.update(L("வண்ணம் தேர்ந்தெடுக்கிறது…", "Choosing colors…"), "", { persist: true });
        try { await applyMonthTints(monthWeeks); } catch { /* colour is a bonus */ }
      }
      const note = memorial ? L(` (${memorial} நினைவு வாரம்)`, ` (${memorial} memorial)`) : "";
      tst.update(L(`${created} வாரம் நிரப்பப்பட்டது · ${skipped} தவிர்க்கப்பட்டது${note}`,
        `${created} weeks pre-filled · ${skipped} skipped${note}`), created ? "ok" : "danger");
    } catch (e) {
      tst.update(L("தானாக நிரப்ப முடியவில்லை: ", "Auto-fill failed: ") + (e.message || ""), "danger");
    } finally {
      autofillRunning = false; S.refresh();
    }
  }

  /* ---------- per-month theme colours ---------- */
  // The month's saved weeks in date order (re-read fresh — commit mutates store).
  // A function declaration (not a const arrow): this sits AFTER renderClm's
  // return, so a const would stay uninitialized (TDZ) — the hoisted auto-fill/
  // auto-color handlers call it, so it must be reachable regardless of position.
  function monthWeeksInOrder() {
    return store.get("clm").filter((x) => inMonth(x.date)).sort((a, b) => (a.date || "").localeCompare(b.date || ""));
  }

  // Sample each week's thumbnail (date order); a week with no image / a failed
  // sample falls back to an evenly-spread pastel by position. spreadDistinct then
  // guarantees no two weeks in the month share a hue. Returns hexes aligned to `weeks`.
  async function sampleMonthTints(weeks) {
    const raw = [];
    for (let i = 0; i < weeks.length; i++) {
      let hex = weeks[i].image ? await sampleImageColor(weeks[i].image, wolImageBlobCached) : null;
      if (!hex) hex = hslToHex({ h: (i * 360) / weeks.length, s: 0.4, l: 0.92 });
      raw.push(hex);
    }
    return spreadDistinct(raw);
  }

  // Compute + commit a distinct pastel for every week of the month. Does NOT touch
  // autofillRunning (callers own the lock) so it can be reused inside autoFillMonth.
  async function applyMonthTints(weeks) {
    const hexes = await sampleMonthTints(weeks);
    weeks.forEach((w, i) => {
      const cur = store.get("clm").find((x) => x.id === w.id);
      if (cur) { const next = clone(cur); next.tint = hexes[i]; commit(next); }
    });
    return weeks.length;
  }

  // Toolbar action: colour the current month's weeks (distinct per month), reusing
  // the one-at-a-time lock so it can't overlap an auto-fill.
  async function autoColorMonth() {
    if (autofillRunning) return toast(L("ஏற்கனவே இயங்குகிறது", "Already running"), "danger");
    const weeks = monthWeeksInOrder();
    if (!weeks.length) return toast(L("வண்ணமிட வாரங்கள் இல்லை", "No weeks to color"), "danger");
    autofillRunning = true; S.refresh();
    const tst = toast(L("வண்ணம் தேர்ந்தெடுக்கிறது…", "Choosing colors…"), "", { persist: true });
    try {
      const n = await applyMonthTints(weeks);
      tst.update(L(`${n} வாரம் வண்ணமிடப்பட்டது`, `${n} weeks colored`), "ok");
    } catch (e) {
      tst.update(L("வண்ணமிட முடியவில்லை: ", "Auto-color failed: ") + (e.message || ""), "danger");
    } finally {
      autofillRunning = false; S.refresh();
    }
  }
}

/* ---- helpers ------------------------------------------------------------ */
const clone = (o) => JSON.parse(JSON.stringify(o));

// The CLM sheet table is fixed-geometry but its total width varies with the
// number of weeks; clmTemplate emits it as `table{…;width:NNNpx}`. Parse that
// out of the built html so image export can tight-crop + 2×-sharpen at the
// sheet's real width (a `function` declaration → hoisted, TDZ-safe when passed
// as exportMenu's contentWidth). Falls to undefined → legacy image width.
function clmSheetWidth(html) {
  const m = /table\{[^}]*?width:([\d.]+)px/.exec(html || "");
  return m ? parseFloat(m[1]) : undefined;
}

// Mon–Sun calendar-week key for an ISO date ("YYYY-MM-DD" of that week's Monday).
// Two dates in the same week share a key. Pure + exported → unit-tested; used to
// suppress a duplicate ghost when a saved week already exists in the same week
// (the Wed→Thu midweek-default shift, Issue 2).
export function isoWeekKey(iso) {
  const d = new Date(iso + "T00:00:00");
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); // back up to Monday
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export function sameIsoWeek(a, b) { return !!a && !!b && isoWeekKey(a) === isoWeekKey(b); }
function conflictIds(w) {
  const ids = [w.chairman]; // prayers intentionally excluded (chairman often prays)
  for (const sec of Object.values(w.sections || {})) for (const p of sec) { ids.push(p.assignee, p.assistant, p.reader); }
  return ids.filter(Boolean);
}
// First midweek date of the month that has no week yet (else the 1st).
function defaultDate() {
  const saved = store.get("clm").map((w) => w.date).filter(Boolean);
  const dates = kindMeetingDays("clm").flatMap((wd) => monthDates(wd)).sort();
  return dates.find((d) => !saved.some((s) => s === d || sameIsoWeek(s, d))) || dates[0] || firstOfMonthIso();
}
const isCbsPart = (p) => !!p && (!!p.cbs || p.reader === true || typeof p.reader === "string" || p.role === "clm.cbs.conductor");
function firstOfMonthIso() { return `${S.month.getFullYear()}-${String(S.month.getMonth() + 1).padStart(2, "0")}-01`; }
function blankWeek(date) {
  return {
    id: uid("w"), date, chairman: null, openingPrayer: null, closingPrayer: null,
    sections: {
      treasures: [
        { no: 1, min: 10, role: "clm.treasures", gender: "brother" },
        { no: 2, min: 10, role: "clm.gems", gender: "brother" },
        { no: 3, min: 4, role: "clm.student", gender: "brother" },
      ],
      apply: [
        { min: 3, role: "clm.student" }, { min: 4, role: "clm.student" }, { min: 4, role: "clm.student" },
      ],
      living: [
        { min: 15, role: "clm.living", gender: "brother" },
        { min: 30, role: "clm.cbs.conductor", gender: "brother", cbs: true },
      ],
    },
  };
}
