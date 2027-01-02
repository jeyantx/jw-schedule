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
import { kindFields, fieldParts, kindMeetingDays, scheduleHtml, printPrefs, weeklyCardHtml, displayName, groupLabel, contentLangFor, congLabel, monthStatus } from "../features/boards.js";
import { exportMenu } from "../features/pdf.js";
import { cell, personPicker, groupPicker, textEditor, pastValues, dateBlock, saveRecord, removeRecord } from "./inline.js";
import { statusText } from "./status.js";
import { editAvParts } from "./avParts.js";
import { dayMeetings, busyPeople } from "../features/dayParts.js";
import { dayStrip, showsDayParts, setDayParts } from "./dayParts.js";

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
    const atMeeting = canEdit && (kind === "av" || kind === "attendant"), strip = atMeeting && showsDayParts();
    const gender = kind === "av" ? "brother" : null;
    const people = (lng) => kindFields(kind, undefined, lng).filter((f) => f.type === "person");
    // who is taken on a date, for the list of the place `f`; `rec` is as it stands now
    const takenFor = (date, rec, f) => (atMeeting ? busyPeople(dayMeetings(kind, date, lang), people(lang).filter((o) => o.key !== f.key).map((o) => ({ id: rec[o.key], label: o.label }))) : null);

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
    const personText = (v) => (v ? displayName(v, undefined, clang) : "");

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
        return cell({ ...base, text: personText(v), clash: atMeeting && [slip, part].filter(Boolean).join(" · "),
          flag: [slip, busy?.main && `${L("அதே கூட்டத்தில்", "At the same meeting")}: ${part}`].filter(Boolean).join(" · "),
          editor: (back) => personPicker({ role: f.role, gender, taken: takenFor(line.date, r, f), date: line.date, current: v || null, onPick: (id) => write(line, { [f.key]: id }), onCancel: back }) });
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

    const hasStrip = (line) => strip && line.meetings.length > 0;
    const table = el("div", { class: "board" }, el("table", { class: `ruled k-${kind}` },
      el("thead", {}, el("tr", {}, el("th", { class: "dcol" }, clang === "ta" ? "தேதி" : "Date"), columns.map((c) => el("th", atMeeting ? { style: { width: `${100 / columns.length}%` } } : {}, c.label)), el("th", { class: "acol" }))),
      el("tbody", {}, lines.map((line) => [el("tr", { class: `${line.date < today ? "past" : ""} ${line.date === next ? "next" : ""} ${hasStrip(line) ? "with-dp" : ""}` },
        el("td", { class: "dcol", rowSpan: hasStrip(line) ? 2 : 1 }, dateBlock(line.date, clang)),
        columns.map((c) => el("td", { dataset: { label: c.label } }, c.fields.length > 1 ? el("div", { class: "stack" }, c.fields.map((f) => fieldCell(line, f))) : fieldCell(line, c.fields[0]))),
        el("td", { class: "acol" }, rowMenu(line))),
        hasStrip(line) ? el("tr", { class: `dprow ${line.date < today ? "past" : ""}` }, el("td", { colSpan: columns.length + 1 }, dayStrip(line.meetings, { clang, picked: new Set(people(clang).map((f) => line.rec?.[f.key]).filter(Boolean)) }))) : null]))));

    const bar = toolbar(statusText(monthStatus(kind, expected, rows), lang),
      atMeeting ? el("button", { class: "btn toggle", type: "button", "aria-pressed": String(strip), title: L("ஒவ்வொரு கூட்டத்திலும் யாருக்கு எந்தப் பகுதி என்று காட்டு", "Show who has which part at each meeting"),
        onClick: () => { setDayParts(!strip); S.refresh(); } }, icon("users", 16), L("யாருக்கு என்ன பகுதி", "Who has a part")) : null,
      kind === "av" && store.canEditKind("meta") ? el("button", { class: "btn", type: "button", onClick: editAvParts }, icon("pencil", 16), L("வேலைகள்", "Parts")) : null,
      canEdit ? el("button", { class: "btn", type: "button", onClick: () => openEditor(null) }, icon("plus", 16), t("addDate")) : el("span", { class: "tag" }, t("viewOnlyNote")),
      rows.length ? el("button", { class: "btn btn-primary", type: "button", onClick: shareMonth }, icon("share", 16), L("ஏற்றுமதி", "Export")) : null);

    return el("div", { class: "view" }, bar, table);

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
        ...(atMeeting ? [dayStrip(dayMeetings(kind, dateI.value, lang), { clang: lang, links: false })] : []),
        ...kindFields(kind, undefined, lang).map((f) => {
          let node;
          if (f.type === "text") node = el("input", { class: "input ta", value: draft[f.key] || "", onInput: (e) => { draft[f.key] = e.target.value.trim(); } });
          else if (f.type === "check") return el("label", { class: "check" }, el("input", { type: "checkbox", checked: !!draft[f.key], onChange: (e) => { draft[f.key] = e.target.checked; } }), f.label);
          else if (f.type === "group") node = el("select", { class: "select", onChange: (e) => { draft[f.key] = e.target.value || null; } },
            el("option", { value: "" }, "—"), groups.map((g) => el("option", { value: g.id, selected: draft[f.key] === g.id }, groupLabel(g, lang))));
          else node = personPicker({ role: f.role, gender, taken: takenFor(dateI.value, draft, f), date: dateI.value, current: draft[f.key] || null, autofocus: false, onPick: (v) => { draft[f.key] = v; } });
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
