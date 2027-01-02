// ============================================================================
// ROSTER — one ruled month table for the simple schedules (Audio/Video,
// Cleaning, Field Service, Attendants). Every meeting date of the month is laid
// out; click any cell to fill it. Field definitions come from features/boards.js
// so the table, the details form and the printed boards always agree.
// ============================================================================
import { store, uid } from "../store.js";
import { getLang, t } from "../i18n.js";
import { el, icon, toast, modal, menu, toolbar, field } from "../ui.js";
import { S, inMonth, monthName, fmtDate, shortDate, monthDates, todayIso } from "../state.js";
import { pickOptions } from "../features/intelligence.js";
import { pubLabel, kindFields, fieldParts, kindMeetingDays, scheduleHtml, printPrefs, weeklyCardHtml, displayName, groupLabel, contentLangFor, congLabel, monthStatus } from "../features/boards.js";
import { exportMenu } from "../features/pdf.js";
import { cell, personPicker, groupPicker, textEditor, pastValues, dateBlock, saveRecord, removeRecord } from "./inline.js";
import { statusText } from "./status.js";
import { editAvParts } from "./avParts.js";
import { dayMeetings, busyPeople } from "../features/dayParts.js";
import { bare, hasRoom, partsList, partsFold, partsPanel, missing, missingNote } from "./dayParts.js";

// The place being filled on the Audio/Video and Attendants screens, and the dates whose
// parts are folded out on a small screen.
const chosen = {}, opened = new Set();

export function makeRoster(kind) {
  return function renderRoster() {
    const lang = getLang();               // app chrome
    const clang = contentLangFor(kind);   // schedule table + exports (per-schedule override → Tamil in mixed)
    const L = (ta, en) => (lang === "ta" ? ta : en);
    const canEdit = store.canEditKind(kind);
    const groups = store.get("groups");
    const dateField = kind === "cleaning" ? "weekOf" : "date";
    const fields = kindFields(kind, undefined, clang); // table columns → this schedule's content language
    const columns = fieldParts(fields);   // a part with several brothers is one column
    const all = store.get(kind);
    // these serve at a meeting where the same people may have a part
    const atMeeting = canEdit && (kind === "av" || kind === "attendant"), panel = atMeeting && hasRoom();
    const gender = kind === "av" ? "brother" : null;
    const people = (lng) => kindFields(kind, undefined, lng).filter((f) => f.type === "person");
    // who is taken on a date, for the list of the place `f`; `rec` is as it stands now
    const takenFor = (date, rec, f) => (atMeeting ? busyPeople(dayMeetings(kind, date, clang), people(clang).filter((o) => o.key !== f.key).map((o) => ({ id: rec[o.key], label: o.label }))) : null);

    const rows = all.filter((r) => inMonth(r[dateField])).sort((a, b) => a[dateField].localeCompare(b[dateField]));
    const expected = [...new Set(kindMeetingDays(kind).flatMap((wd) => monthDates(wd)))].sort();
    // every meeting date of the month is laid out, saved or not
    const lines = [
      ...rows.map((r) => ({ date: r[dateField], rec: r })),
      ...expected.filter((d) => !rows.some((r) => r[dateField] === d)).map((d) => ({ date: d, rec: null })),
    ].sort((a, b) => a.date.localeCompare(b.date));
    if (atMeeting) for (const l of lines) { l.meetings = dayMeetings(kind, l.date, clang); l.busy = busyPeople(l.meetings); }
    const today = todayIso(), next = lines.find((l) => l.date >= today)?.date;

    const write = (line, patch) => saveRecord(kind, { ...(line.rec || { id: uid(kind[0]), [dateField]: line.date }), ...patch });
    const serving = kind === "av" || kind === "attendant";
    const personText = (v) => (!v ? "" : serving ? bare(displayName(v, undefined, clang)) : displayName(v, undefined, clang));

    // the chosen place: what was clicked last, else the first open one from today on
    const firstOpen = (line) => (people(clang).find((f) => !line.rec?.[f.key]) || people(clang)[0]).key;
    let at = null;
    if (panel && lines.length) {
      const was = chosen[kind], line = (was && lines.find((l) => l.date === was.date)) || lines.find((l) => l.date >= today && people(clang).some((f) => !l.rec?.[f.key])) || lines.find((l) => l.date === next) || lines[0];
      at = { line, key: was && was.date === line.date && people(clang).some((f) => f.key === was.key) ? was.key : firstOpen(line) };
    }
    const keyboard = () => matchMedia("(pointer: fine)").matches;      // on a touch screen it would only cover the names
    const choose = (line, key) => { chosen[kind] = { date: line.date, key }; if (keyboard()) S.focusKey = "bp-find"; S.refresh(); };

    function fieldCell(line, f) {
      const r = line.rec || {}, v = r[f.key], key = `${lines.indexOf(line)}:${f.key}`;
      const base = { key, label: f.label, canEdit };
      if (f.type === "check") {
        return el("label", { class: "tick" }, el("input", { type: "checkbox", checked: !!v, disabled: !canEdit, dataset: { fk: key }, "aria-label": f.label,
          onChange: (e) => { S.focusKey = key; write(line, { [f.key]: e.target.checked }); } }));
      }
      if (f.type === "person") {
        // the same person twice on one date is nearly always a slip
        const twice = v && fields.some((o) => o.key !== f.key && o.type === "person" && r[o.key] === v), busy = v && line.busy?.get(v);
        const slip = twice && L("இதே தேதியில் இரண்டு முறை", "Twice on the same date"), part = busy && busy.labels.join(", ");
        return cell({ ...base, on: at?.line === line && at.key === f.key, onOpen: panel ? () => choose(line, f.key) : null, text: personText(v), clash: atMeeting && [twice && L("இரண்டு முறை", "Twice"), busy?.top].filter(Boolean).join(" · "),
          flag: [slip, busy?.main && `${L("அதே கூட்டத்தில்", "At the same meeting")}: ${part}`].filter(Boolean).join(" · "),
          editor: (back) => personPicker({ role: f.role, gender, taken: takenFor(line.date, r, f), names: clang, date: line.date, current: v || null, onPick: (id) => write(line, { [f.key]: id }), onCancel: back }) });
      }
      if (f.type === "group") {
        const g = groups.find((x) => x.id === v);
        return cell({ ...base, text: g ? groupLabel(g, clang) : "", editor: (back) => groupPicker({ current: v || null, onPick: (id) => write(line, { [f.key]: id }), onCancel: back }) });
      }
      return cell({ ...base, text: v || "", editor: (back) => textEditor({ value: v || "", suggestions: pastValues(all, (x) => x[f.key]), placeholder: f.label,
        onSave: (val) => write(line, { [f.key]: val }), onCancel: back }) });
    }

    function rowMenu(line) {
      const btn = el("button", { class: "btn btn-icon btn-ghost btn-sm", type: "button", title: t("more"), "aria-label": `${t("more")} — ${shortDate(line.date, lang)}`,
        onClick: () => menu(btn, [
          line.rec && { label: t("viewWeek"), icon: "share", onClick: () => shareCard(line.rec) },
          canEdit && { label: t("editAll"), icon: "pencil", onClick: () => openEditor(line.rec, line.date) },
          canEdit && { label: t("copyPrev"), icon: "copy", onClick: () => copyPrevious(line) },
          canEdit && line.rec && "-",
          canEdit && line.rec && { label: t("clearRow"), icon: "trash", danger: true, onClick: () => removeRecord(kind, line.rec, shortDate(line.date, lang)) },
        ]) }, icon("more", 18));
      return canEdit || line.rec ? btn : null;
    }

    const pickedOn = (line) => new Set(people(clang).map((f) => line.rec?.[f.key]).filter(Boolean));
    const folds = (line) => atMeeting && !panel && line.meetings.length > 0;
    const toggle = (line) => { const k = `${kind}:${line.date}`; if (!opened.delete(k)) opened.add(k); S.refresh(); };
    // on the two screens with a list of parts, the date itself opens it
    const dateCell = (line) => (atMeeting && (panel || folds(line)) ? el("button", { type: "button", class: "dpick", "aria-expanded": panel ? null : String(opened.has(`${kind}:${line.date}`)),
      onClick: () => (panel ? choose(line, firstOpen(line)) : toggle(line)) }, dateBlock(line.date, clang), panel ? null : icon("chevronDown", 14)) : dateBlock(line.date, clang));
    const table = el("div", { class: "board" }, el("table", { class: `ruled k-${kind} ${panel ? "picking" : ""}` },
      el("thead", {}, el("tr", {}, el("th", { class: "dcol" }, clang === "ta" ? "தேதி" : "Date"), columns.map((c) => el("th", serving ? { style: { width: `${100 / columns.length}%` } } : {}, c.label)), el("th", { class: "acol" }))),
      el("tbody", {}, lines.map((line) => { const open = opened.has(`${kind}:${line.date}`); return [
        el("tr", { class: `${line.date < today ? "past" : ""} ${line.date === next ? "next" : ""} ${at?.line === line ? "sel" : ""} ${folds(line) ? `folds ${open ? "open" : ""}` : ""}` },
          el("td", { class: "dcol" }, dateCell(line)),
          columns.map((c) => el("td", { dataset: { label: c.label } }, c.fields.length > 1 ? el("div", { class: "stack" }, c.fields.map((f) => fieldCell(line, f))) : fieldCell(line, c.fields[0]))),
          el("td", { class: "acol" }, rowMenu(line))),
        folds(line) ? el("tr", { class: `dprow ${open ? "open" : ""}` }, el("td", { colSpan: columns.length + 2 }, partsFold(line.meetings, { clang, picked: pickedOn(line), open, onToggle: () => toggle(line) }))) : null]; }))));

    const bar = toolbar(statusText(monthStatus(kind, expected, rows), lang),
      kind === "av" && store.canEditKind("meta") ? el("button", { class: "btn", type: "button", onClick: editAvParts }, icon("pencil", 16), L("வேலைகள்", "Parts")) : null,
      canEdit ? el("button", { class: "btn", type: "button", onClick: () => openEditor(null) }, icon("plus", 16), t("addDate")) : el("span", { class: "tag" }, t("viewOnlyNote")),
      rows.length ? el("button", { class: "btn btn-primary", type: "button", onClick: shareMonth }, icon("share", 16), L("ஏற்றுமதி", "Export")) : null);

    if (!atMeeting) return el("div", { class: "view" }, bar, table);
    const gaps = missing(lines.filter((l) => l.date >= today));
    return el("div", { class: "view" }, bar, gaps.filter((g) => g.all).map(missingNote),
      panel && at ? el("div", { class: "with-panel" }, el("div", {}, table, gaps.filter((g) => !g.all).map(missingNote)), sidePanel()) : [table, gaps.filter((g) => !g.all).map(missingNote)]);

    function sidePanel() {
      const { line, key } = at, f = people(clang).find((x) => x.key === key), r = line.rec || {}, current = r[key] || null;
      const options = pickOptions(f.role, { date: line.date, current, gender, taken: takenFor(line.date, r, f), label: (p) => bare(pubLabel(p, clang)), dateLabel: (d) => shortDate(d, lang), text: { unmarked: "", exempt: t("exempt"), never: t("neverYet") } });
      const nobody = kind === "attendant" && !options.some((o) => !o.extra && o.value !== current);
      return partsPanel({ date: line.date, meetings: line.meetings, clang, picked: pickedOn(line), place: f.label, current, options,
        hint: nobody ? el("p", { class: "bp-note" }, L("வரவேற்பாளர் என்று இன்னும் யாரையும் குறிக்கவில்லை, அதனால் எல்லாச் சகோதரர்களும் இங்கே உள்ளனர். ", "Nobody is marked as an attendant yet, so all brothers are listed. "), store.canEditKind("publishers") ? el("button", { class: "link", type: "button", onClick: () => S.go("publishers") }, L("குறிக்கவும்", "Mark them")) : null) : null,
        onLeave: () => document.querySelector(".ecell.on")?.focus(),
        onPick: (id) => {
          // on to the next open place of that date; a cleared one stays chosen
          const after = { ...r, [key]: id }, order = people(clang), i = order.findIndex((x) => x.key === key);
          const open = id && [...order.slice(i + 1), ...order.slice(0, i)].find((x) => !after[x.key]);
          chosen[kind] = { date: line.date, key: open ? open.key : key };
          if (keyboard()) S.focusKey = "bp-find";
          write(line, { [key]: id });
        } });
    }

    /* ---- actions ---- */
    function copyPrevious(line) {
      const prev = all.filter((r) => r[dateField] && r[dateField] < line.date).sort((a, b) => b[dateField].localeCompare(a[dateField]))[0];
      if (!prev) return toast(t("nothingBefore"), "danger");
      const { id, [dateField]: _d, ...rest } = prev;
      write(line, JSON.parse(JSON.stringify(rest)));
      toast(`${t("copied")} · ${shortDate(prev[dateField], lang)}`);
    }
    function shareMonth() {
      const opts = { congName: congLabel(clang), month: monthName(S.month, clang) };
      exportMenu({
        layout: printPrefs(kind), getHtml: (layout) => scheduleHtml(kind, rows, { ...opts, ...layout }),
        filename: `${kind}-${monthName(S.month, "en").replace(" ", "-").toLowerCase()}`,
        title: `${t(kind)} — ${monthName(S.month, lang)}`,
      });
    }
    function shareCard(r) {
      exportMenu({ getHtml: () => weeklyCardHtml(kind, r), filename: `${kind}-week-${r[dateField]}`,
        landscape: false, contentWidth: 420, title: `${t(kind)} — ${fmtDate(r[dateField], lang)}` });
    }

    /* ---- all details in one form (also how a date is added or moved) ---- */
    function openEditor(rec, presetDate) {
      const draft = rec ? JSON.parse(JSON.stringify(rec)) : { id: uid(kind[0]) };
      const open = lines.find((l) => !l.rec)?.date;
      const dateI = el("input", { class: "input", type: "date", value: draft[dateField] || presetDate || open || `${S.month.getFullYear()}-${String(S.month.getMonth() + 1).padStart(2, "0")}-01` });
      // the form is app chrome → its labels follow the app language
      const controls = el("div", { class: "form" });
      const drawControls = () => controls.replaceChildren(
        ...(atMeeting && dayMeetings(kind, dateI.value, lang).length ? [el("div", { class: "bp-box" }, el("h4", {}, L("இந்தக் கூட்டத்தில் பகுதி உள்ளவர்கள்", "Busy at this meeting")), partsList(dayMeetings(kind, dateI.value, lang), { clang: lang, links: false }))] : []),
        ...kindFields(kind, undefined, lang).map((f) => {
          let node;
          if (f.type === "text") node = el("input", { class: "input ta", value: draft[f.key] || "", onInput: (e) => { draft[f.key] = e.target.value.trim(); } });
          else if (f.type === "check") return el("label", { class: "check" }, el("input", { type: "checkbox", checked: !!draft[f.key], onChange: (e) => { draft[f.key] = e.target.checked; } }), f.label);
          else if (f.type === "group") node = el("select", { class: "select", onChange: (e) => { draft[f.key] = e.target.value || null; } },
            el("option", { value: "" }, "—"), groups.map((g) => el("option", { value: g.id, selected: draft[f.key] === g.id }, groupLabel(g, lang))));
          else node = personPicker({ role: f.role, gender, taken: takenFor(dateI.value, draft, f), names: clang, date: dateI.value, current: draft[f.key] || null, autofocus: false, onPick: (v) => { draft[f.key] = v; } });
          return field(f.label, node);
        }));
      drawControls();
      if (atMeeting) dateI.addEventListener("change", drawControls);   // another day, other people busy
      modal({
        title: rec ? `${t(kind)} · ${shortDate(rec[dateField], lang)}` : `${t(kind)} — ${t("add")}`,
        body: el("div", { class: "form" }, field(t("date"), dateI), controls),
        actions: [
          rec ? { label: t("delete"), class: "btn-danger-quiet", start: true, onClick: (close) => { close(); removeRecord(kind, rec, shortDate(rec[dateField], lang)); } } : null,
          { label: t("cancel") },
          { label: t("save"), class: "btn-primary", onClick: (close) => {
            const d = dateI.value;
            if (!d) { dateI.focus(); return toast(`${t("date")} — ${t("required")}`, "danger"); }
            // field service can meet more than once a day; the others cannot
            if (kind !== "fsm" && store.get(kind).some((x) => x.id !== draft.id && x[dateField] === d)) { dateI.focus(); return toast(t("dateTaken"), "danger"); }
            draft[dateField] = d; saveRecord(kind, draft); close(); followMonth(d);
          } },
        ].filter(Boolean),
      });
    }
  };
}
// Saved to another month → go there, so the entry doesn't seem to vanish.
export function followMonth(d) {
  if (!inMonth(d)) { S.month = new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, 1); S.refresh(); }
}
