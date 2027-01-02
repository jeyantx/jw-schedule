// ============================================================================
// WEEKEND — Public Talk (own or visiting speaker) + Watchtower study, over the
// congregation's configured 1–3 month window. Same click-a-cell table as the
// other schedules.
// ============================================================================
import { store, uid } from "../store.js";
import { getLang, t, word } from "../i18n.js";
import { el, icon, toast, modal, menu, toolbar, field, undoToast } from "../ui.js";
import { S, monthName, monthRangeLabel, fmtDate, shortDate, monthDates, todayIso } from "../state.js";
import { scheduleHtml, printPrefs, weeklyCardHtml, kindMeetingDays, sheetPrefs, contentLangFor, congLabel, displayName, monthStatus, isInfo, infoText, isOff, weekendRows } from "../features/boards.js";
import { exportMenu } from "../features/pdf.js";
import { cell, personPicker, textEditor, pastValues, dateBlock, saveRecord, removeRecord } from "./inline.js";
import { statusText } from "./status.js";

export function renderWeekend() {
  const lang = getLang();                  // app chrome
  const clang = contentLangFor("weekend"); // schedule table + exports (per-schedule override → Tamil in mixed)
  const L = (ta, en) => (lang === "ta" ? ta : en), C = (ta, en) => (clang === "ta" ? ta : en);
  const canEdit = store.canEditKind("weekend");
  const all = weekendRows(), offs = store.get("weekend").filter(isOff);
  const name = (v) => (v ? displayName(v, undefined, clang) : "");
  const isPub = (v) => store.get("publishers").some((p) => p.id === v);

  // 1–3 months from the current one, as set for the public-talk board.
  const span = sheetPrefs().weekendExportMonths || 3;
  const months = Array.from({ length: span }, (_, i) => new Date(S.month.getFullYear(), S.month.getMonth() + i, 1));
  const expected = [...new Set(months.flatMap((m) => kindMeetingDays("weekend").flatMap((wd) => monthDates(wd, m))))].sort();
  const from = todayIso(months[0]), to = todayIso(new Date(S.month.getFullYear(), S.month.getMonth() + span, 0));
  const rows = all.filter((w) => w.date && w.date >= from && w.date <= to).sort((a, b) => a.date.localeCompare(b.date));
  const lines = [...rows.map((w) => ({ date: w.date, rec: w })),
    ...expected.filter((d) => !rows.some((r) => r.date === d) && !offs.some((r) => r.date === d)).map((d) => ({ date: d, rec: null }))].sort((a, b) => a.date.localeCompare(b.date));
  const today = todayIso(), next = lines.find((l) => l.date >= today)?.date;

  // path: "chairman" | "talk.theme" | "wt.reader" …
  const write = (line, patch) => {
    const rec = JSON.parse(JSON.stringify(line.rec || { id: uid("wk"), date: line.date }));
    for (const [path, v] of Object.entries(patch)) {
      const [a, b] = path.split(".");
      if (b) rec[a] = { ...(rec[a] || {}), [b]: v }; else rec[a] = v;
    }
    saveRecord("weekend", rec);
  };
  const at = (rec, path) => path.split(".").reduce((o, k) => (o == null ? o : o[k]), rec || {});

  const PEOPLE = [["chairman", "weekend.chairman"], ["wt.conductor", "weekend.wt.conductor"], ["wt.reader", "weekend.wt.reader"]];
  const LABEL = {
    "talk.theme": word("weekend.talk", clang), "talk.speaker": word("weekend.speaker", clang), chairman: word("weekend.chairman", clang),
    "wt.conductor": word("weekend.watchtower", clang), "wt.reader": word("weekend.reader", clang),
  };
  const keyOf = (line, path) => `${line.date}:${path}`;

  const personCell = (line, path, role) => {
    const v = at(line.rec, path);
    // chairman + another part on the same day is worth a second look; conductor and reader must differ
    const twice = v && [["talk.speaker"], ...PEOPLE].some(([p]) => p !== path && at(line.rec, p) === v);
    return cell({ key: keyOf(line, path), label: LABEL[path], canEdit, text: name(v), flag: twice && L("இதே தேதியில் இரண்டு முறை", "Twice on the same date"),
      editor: (back) => personPicker({ role, date: line.date, current: v || null, onPick: (id) => write(line, { [path]: id }), onCancel: back }) });
  };
  const themeCell = (line) => {
    const talk = line.rec?.talk || {};
    return cell({ key: keyOf(line, "talk.theme"), label: LABEL["talk.theme"], canEdit, text: talk.theme ? `${talk.number ? `${talk.number}. ` : ""}${talk.theme}` : "",
      editor: (back) => textEditor({ value: talk.theme ? `${talk.number ? `${talk.number}. ` : ""}${talk.theme}` : "", placeholder: L("எண். தலைப்பு", "No. Title"),
        onCancel: back, onSave: (v) => write(line, parseTalk(v)) }) });
  };
  const speakerCell = (line) => {
    const talk = line.rec?.talk || {}, v = talk.speaker;
    return cell({ key: keyOf(line, "talk.speaker"), label: LABEL["talk.speaker"], canEdit, text: name(v), sub: talk.speakerCong,
      editor: (back) => personPicker({ role: "weekend.talk", date: line.date, current: v || null, allowFree: true, placeholder: L("பெயர்", "Name"), onCancel: back,
        // a local brother has no "from" congregation; a visitor keeps whatever was typed
        onPick: (id) => write(line, !id || isPub(id) ? { "talk.speaker": id, "talk.speakerCong": "" } : { "talk.speaker": id }) }) });
  };

  function rowMenu(line) {
    if (!canEdit && !line.rec) return null;
    const btn = el("button", { class: "btn btn-icon btn-ghost btn-sm", type: "button", title: t("more"), "aria-label": `${t("more")} — ${shortDate(line.date, lang)}`,
      onClick: () => menu(btn, [
        line.rec && { label: t("viewWeek"), icon: "share", onClick: () => exportMenu({ getHtml: () => weeklyCardHtml("weekend", line.rec), filename: `weekend-week-${line.date}`, landscape: false, contentWidth: 420, title: `${t("weekend")} — ${fmtDate(line.date, lang)}` }) },
        canEdit && !isInfo(line.rec) && { label: t("editAll"), icon: "pencil", onClick: () => openEditor(line.rec, line.date) },
        canEdit && { label: isInfo(line.rec) ? L("தகவலைத் திருத்து", "Edit the text") : L("தகவல் வாரமாக மாற்று (மாநாடு…)", "Make it an information week"), icon: isInfo(line.rec) ? "pencil" : "flag", onClick: () => openInfo(line.date) },
        canEdit && isInfo(line.rec) && { label: L("வழக்கமான கூட்டமாக மாற்று", "Back to a normal meeting"), icon: "calendar", onClick: () => backToMeeting(line) },
        canEdit && "-",
        canEdit && line.rec && !isInfo(line.rec) && { label: L("விவரங்களை மட்டும் அழி", "Clear the details, keep the date"), icon: "x", onClick: () => removeRecord("weekend", line.rec, shortDate(line.date, lang)) },
        canEdit && { label: L("கூட்டத்தை நீக்கு", "Delete this meeting"), icon: "trash", danger: true, onClick: () => removeMeeting(line) },
      ]) }, icon("more", 18));
    return btn;
  }

  // Every change goes through here: one record per date, and a date that gets a
  // record again stops counting as deleted. Returns the way back.
  function put(date, rec) {
    const touched = (x) => x.date === date || (rec && x.id === rec.id);
    const before = store.get("weekend").filter(touched);
    store.set("weekend", [...store.get("weekend").filter((x) => !touched(x)), ...(rec ? [rec] : [])]);
    return () => store.set("weekend", [...store.get("weekend").filter((x) => !touched(x)), ...before]);
  }
  // A usual meeting day leaves a marker, so its empty row doesn't come back.
  function removeMeeting(line) {
    const undo = put(line.date, expected.includes(line.date) ? { id: uid("wk"), date: line.date, off: true } : null);
    undoToast(`${L("கூட்டம் நீக்கப்பட்டது", "Meeting deleted")} · ${shortDate(line.date, lang)}`, undo);
  }
  const withoutInfo = (rec) => { const r = { ...rec }; if (r.infoChair && !r.chairman) r.chairman = r.infoChair; delete r.info; delete r.infoChair; return Object.keys(r).length > 2 ? r : null; };
  function backToMeeting(line) {
    undoToast(`${t("saved")} · ${shortDate(line.date, lang)}`, put(line.date, withoutInfo(line.rec)));
  }
  const goTo = (date) => { if (date < from || date > to) { S.month = new Date(+date.slice(0, 4), +date.slice(5, 7) - 1, 1); S.refresh(); } };

  // A week that only carries a text: convention, assembly, memorial, anything.
  function openInfo(date) {
    const cur = date && all.find((w) => w.date === date);
    const dateI = el("input", { class: "input", type: "date", value: date || lines.find((l) => !l.rec)?.date || from });
    const text = el("textarea", { class: "input textarea ta", rows: 4, placeholder: L("எதை வேண்டுமானாலும் எழுதலாம்: பெயர், இடம், நேரம்…", "Type anything: name, place, time…") });
    text.value = isInfo(cur) ? cur.info : "";
    const ideas = [word("weekend.regional", clang), word("weekend.circuit", clang), word("weekend.memorial", clang), word("weekend.overseer", clang), word("weekend.none", clang)];
    const kept = el("p", { class: "hint" });
    let chair = (isInfo(cur) && cur.infoChair) || null;
    const chairI = personPicker({ role: "weekend.chairman", date: dateI.value, current: chair, autofocus: false, onPick: (v) => { chair = v; } });
    const note = () => { const w = all.find((x) => x.date === dateI.value);
      kept.textContent = w && !isInfo(w) ? L("இந்தத் தேதியில் உள்ள விவரங்கள் மறைக்கப்படும், அழிக்கப்படாது.", "Details already filled for this date are hidden, not deleted.") : ""; };
    dateI.addEventListener("change", note); note();
    modal({
      title: L("தகவல் வாரம்", "Information week"),
      body: el("div", { class: "form" }, field(t("date"), dateI),
        el("div", { class: "field" }, el("label", {}, L("தகவல்", "Information")),
          el("div", { class: "ideas" }, ideas.map((x) => el("button", { class: "btn btn-sm", type: "button", onClick: () => { text.value = text.value.trim() ? `${text.value.trimEnd()}\n${x}` : x; text.focus(); } }, x))), text, kept), field(`${t("chairman")} (${L("தேவைப்பட்டால்", "if there is one")})`, chairI)),
      actions: [{ label: t("cancel") }, { label: t("save"), class: "btn-primary", onClick: (close) => {
        const d = dateI.value, v = text.value.trim();
        if (!d) { dateI.focus(); return toast(`${t("date")} — ${t("required")}`, "danger"); }
        if (!v) { text.focus(); return toast(`${L("தகவல்", "Information")} — ${t("required")}`, "danger"); }
        const there = all.find((w) => w.date === d);
        if (there && isInfo(there) && there !== cur) { dateI.focus(); return toast(t("dateTaken"), "danger"); }
        // moving an info week takes only its text along; the old date's details stay behind
        if (isInfo(cur) && cur.date !== d) put(cur.date, withoutInfo(cur));
        const rec = { ...(there || { id: uid("wk"), date: d }), info: v }; if (chair) rec.infoChair = chair; else delete rec.infoChair;
        put(d, rec);
        close(); goTo(d);
      } }],
    });
  }

  const deleted = offs.filter((o) => o.date >= from && o.date <= to).sort((a, b) => a.date.localeCompare(b.date));
  const addBtn = el("button", { class: "btn", type: "button", "aria-haspopup": "menu", onClick: () => menu(addBtn, [
    { label: L("கூட்டத் தேதி", "Meeting on another date"), icon: "calendar", onClick: () => openEditor(null) },
    { label: L("தகவல் வாரம் (மாநாடு…)", "Information week (convention…)"), icon: "flag", onClick: () => openInfo(null) },
    deleted.length && { heading: L("நீக்கிய கூட்டத்தை மீட்டமை", "Bring back a deleted meeting") },
    ...deleted.map((o) => ({ label: fmtDate(o.date, lang), icon: "plus", onClick: () => put(o.date, null) })),
  ]) }, icon("plus", 16), L("சேர்", "Add"));

  const body = el("tbody");
  let month = "";
  lines.forEach((line) => {
    if (span > 1 && line.date.slice(0, 7) !== month) {
      month = line.date.slice(0, 7);
      body.append(el("tr", { class: "mrow" }, el("th", { colSpan: 7, scope: "colgroup" }, monthName(new Date(line.date + "T00:00:00"), clang))));
    }
    const td = (path, node, cls = "") => el("td", { class: cls, dataset: { label: LABEL[path] } }, node);
    if (isInfo(line.rec)) {
      body.append(el("tr", { class: `info ${line.date < today ? "past" : ""} ${line.date === next ? "next" : ""}` },
        el("td", { class: "dcol" }, dateBlock(line.date, clang)),
        el("td", { class: "icol", colSpan: 5 }, canEdit
          ? el("button", { class: "ecell ta", type: "button", dataset: { fk: keyOf(line, "info") }, onClick: () => openInfo(line.date) }, infoText(line.rec, clang))
          : el("div", { class: "ecell static ta" }, infoText(line.rec, clang))),
        el("td", { class: "acol" }, rowMenu(line))));
      return;
    }
    body.append(el("tr", { class: `${line.date < today ? "past" : ""} ${line.date === next ? "next" : ""}` },
      el("td", { class: "dcol" }, dateBlock(line.date, clang)),
      td("talk.theme", themeCell(line), "wide"), td("talk.speaker", speakerCell(line)),
      PEOPLE.map(([p, role]) => td(p, personCell(line, p, role))),
      el("td", { class: "acol" }, rowMenu(line))));
  });
  const table = el("div", { class: "board" }, el("table", { class: "ruled k-weekend" },
    el("thead", {}, el("tr", {}, el("th", { class: "dcol" }, C("தேதி", "Date")), ["talk.theme", "talk.speaker", "chairman", "wt.conductor", "wt.reader"].map((p) => el("th", { class: p === "talk.theme" ? "wide" : "" }, LABEL[p])), el("th", { class: "acol" }))),
    body));

  // The printed board holds the saved rows of the same window.
  const last = rows[rows.length - 1];
  const spanLabel = monthRangeLabel(S.month, last ? new Date(last.date + "T00:00:00") : S.month, clang);
  const bar = toolbar(statusText(monthStatus("weekend", expected, rows), lang),
    canEdit ? addBtn : el("span", { class: "tag" }, t("viewOnlyNote")),
    rows.length ? el("button", { class: "btn btn-primary", type: "button", onClick: () => exportMenu({
      layout: printPrefs("weekend"), getHtml: (layout) => scheduleHtml("weekend", rows, { congName: congLabel(clang), month: spanLabel, ...layout }),
      filename: `weekend-${monthName(S.month, "en").replace(" ", "-").toLowerCase()}`,
      title: `${t("weekend")} — ${spanLabel}` }) }, icon("share", 16), L("ஏற்றுமதி", "Export")) : null);

  return el("div", { class: "view" }, bar, table);

  function openEditor(rec, presetDate) {
    const d = rec ? JSON.parse(JSON.stringify(rec)) : { id: uid("wk") };
    d.talk = d.talk || {}; d.wt = d.wt || {};
    const dateI = el("input", { class: "input", type: "date", value: d.date || presetDate || lines.find((l) => !l.rec)?.date || from });
    const numI = el("input", { class: "input", value: d.talk.number || "", placeholder: "45" });
    const themeI = el("input", { class: "input ta", value: d.talk.theme || "" });
    const congI = el("input", { class: "input ta", value: d.talk.speakerCong || "", placeholder: L("வெளியிலிருந்து வந்தால்", "If visiting") });
    congI.setAttribute("list", "wk-congs");
    const pick = (role, cur, set, free) => personPicker({ role, date: dateI.value, current: cur || null, allowFree: !!free, freeOnBlur: !!free, autofocus: false, onPick: set });
    modal({
      title: rec ? `${t("weekend")} · ${shortDate(rec.date, lang)}` : `${t("weekend")} — ${t("add")}`,
      body: el("div", { class: "form" },
        el("div", { class: "form-2" }, field(t("date"), dateI), field(t("chairman"), pick("weekend.chairman", d.chairman, (v) => { d.chairman = v; }))),
        el("h4", { class: "form-h" }, L("பொதுப் பேச்சு", "Public talk")),
        el("div", { class: "form-num" }, field(L("எண்", "No."), numI), field(L("தலைப்பு", "Title"), themeI)),
        el("div", { class: "form-2" }, field(L("பேச்சாளர்", "Speaker"), pick("weekend.talk", d.talk.speaker, (v) => { d.talk.speaker = v; }, true)),
          field(L("சபை", "Congregation"), congI)),
        el("datalist", { id: "wk-congs" }, pastValues(all, (w) => w.talk?.speakerCong).map((c) => el("option", { value: c }))),
        el("h4", { class: "form-h" }, L("காவற்கோபுரப் படிப்பு", "Watchtower study")),
        el("div", { class: "form-2" }, field(L("நடத்துபவர்", "Conductor"), pick("weekend.wt.conductor", d.wt.conductor, (v) => { d.wt.conductor = v; })),
          field(t("reader"), pick("weekend.wt.reader", d.wt.reader, (v) => { d.wt.reader = v; })))),
      actions: [
        rec ? { label: t("delete"), class: "btn-danger-quiet", start: true, onClick: (close) => { close(); removeMeeting({ date: rec.date, rec }); } } : null,
        { label: t("cancel") },
        { label: t("save"), class: "btn-primary", onClick: (close) => {
          const date = dateI.value;
          if (!date) { dateI.focus(); return toast(`${t("date")} — ${t("required")}`, "danger"); }
          if (all.some((x) => x.id !== d.id && x.date === date)) { dateI.focus(); return toast(t("dateTaken"), "danger"); }
          d.date = date; d.talk.theme = themeI.value.trim(); d.talk.number = talkNo(numI.value); d.talk.speakerCong = congI.value.trim();
          put(date, d); close(); goTo(date);
        } },
      ].filter(Boolean),
    });
  }
}

// 45 for an ordinary talk, "S-123-27" for a special one.
const talkNo = (v) => { const s = String(v || "").trim(); return !s ? null : /^\d+$/.test(s) ? parseInt(s, 10) : s; };
// "45. Title" → { number, theme }; a title on its own leaves the number empty.
export function parseTalk(text) {
  const m = /^\s*(\d{1,3}|S-\d+(?:-\d+)?)\s*[.):-]\s*(.+)$/i.exec(text || "");
  return m ? { "talk.number": talkNo(m[1]), "talk.theme": m[2].trim() } : { "talk.number": null, "talk.theme": (text || "").trim() };
}
