// ============================================================================
// STUDENT PORTIONS — a UI-only matrix (publishers × months) mirroring the
// congregation's ministry-portion tracking sheet. Codes are derived from every
// CLM doc of the selected year. Not printable/exportable.
//
// Code system:
//   BR  Bible reading  (treasures part index 2, the 4-min student reading)
//   SC  Starting a Conversation      FU  Following Up
//   MD  Making Disciples             EB  Explaining your Beliefs
//   T   Talk            S   generic student (apply part with no type set)
//   ND  Not Done — was down for the part but it was reassigned (see ndPortions.js)
// Each apply chip carries a role suffix: .m = student (assignee), .a = assistant.
// A chip for a last-minute volunteer is marked with a V and rendered italic.
//
// Cells are clickable (with CLM edit rights): the editor lists that month's
// chips for the publisher so an ND can be added or removed by hand, per the
// congregation's tracking-sheet workflow.
// ============================================================================
import { store } from "../store.js";
import { getLang, t, word } from "../i18n.js";
import { PORTION_CODES } from "../words.js";
import { el, icon, modal, toast, toolbar, seg } from "../ui.js";
import { S, shortDate } from "../state.js";
import { pubLabel, contentLangFor } from "../features/boards.js";
import { openProfile } from "./publishers.js";
import { ND_CODE, isStudentPart, slotsFor, codeFor, roleFor, ndList, isVolunteer,
         addNd, removeNd, setVolunteer, reassign } from "../features/ndPortions.js";

const MONTHS_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_TA = ["ஜன", "பிப்", "மார்", "ஏப்", "மே", "ஜூன்", "ஜூலை", "ஆக", "செப்", "அக்", "நவ", "டிச"];

// Build pubId -> [12 arrays of chips] for the given year. A chip is
// { code, role, vol, nd?, of?, weekId, date, secKey, idx, slot } — the trailing
// fields locate the part so the cell editor can act on it.
//
// ND chips are included, so they show in the grid AND in the Count column
// (matching the tracking sheet). They are deliberately NOT fed to
// intelligence.js, so the suggestion ranking still treats the person as due.
//
// `notes` are entries of which only the month is known (meta.portionNotes =
// [{ id, ym: "2026-01", code, role?, vol? }]), as in the congregation's own sheet.
export const portionNotes = () => (store.get("meta") || {}).portionNotes || [];
export function portionMatrix(year, clm = store.get("clm"), notes = portionNotes()) {
  const cells = {};
  const add = (pubId, mi, chip) => {
    if (!pubId) return;
    (cells[pubId] || (cells[pubId] = Array.from({ length: 12 }, () => [])))[mi].push(chip);
  };
  for (const w of clm) {
    if (!w.date || !w.date.startsWith(String(year))) continue;
    const mi = new Date(w.date + "T00:00:00").getMonth();
    const secs = w.sections || {};
    const visit = (secKey, idx, part) => {
      if (!part || !isStudentPart(secKey, idx, part)) return;
      const code = codeFor(part, secKey);
      const where = { weekId: w.id, date: w.date, secKey, idx };
      for (const slot of slotsFor(secKey)) {
        if (part[slot]) add(part[slot], mi, { ...where, code, role: roleFor(slot), slot, vol: isVolunteer(part, slot) });
      }
      for (const rec of ndList(part)) {
        if (rec && rec.id) add(rec.id, mi, { ...where, code: ND_CODE, of: code, role: roleFor(rec.slot), slot: rec.slot, vol: !!rec.vol, nd: true });
      }
    };
    (secs.treasures || []).forEach((p, i) => visit("treasures", i, p));
    (secs.apply || []).forEach((p, i) => visit("apply", i, p));
  }
  for (const n of notes) if (n.ym.startsWith(`${year}-`)) add(n.id, Number(n.ym.slice(5)) - 1, { code: n.code, role: n.role || "m", vol: !!n.vol, nd: n.code === ND_CODE, note: n });
  return cells;
}

// Every student-portion slot in a month — the "add ND" picker's option list.
export function monthStudentParts(year, mi, clm = store.get("clm")) {
  const out = [];
  for (const w of [...clm].sort((a, b) => (a.date || "").localeCompare(b.date || ""))) {
    if (!w.date || !w.date.startsWith(String(year))) continue;
    if (new Date(w.date + "T00:00:00").getMonth() !== mi) continue;
    const secs = w.sections || {};
    const visit = (secKey, idx, part) => {
      if (!part || !isStudentPart(secKey, idx, part)) return;
      for (const slot of slotsFor(secKey)) {
        out.push({ weekId: w.id, date: w.date, secKey, idx, slot,
                   code: codeFor(part, secKey), no: secKey === "treasures" ? 3 : idx + 4, holder: part[slot] || null });
      }
    };
    (secs.treasures || []).forEach((p, i) => visit("treasures", i, p));
    (secs.apply || []).forEach((p, i) => visit("apply", i, p));
  }
  return out;
}

export function renderPortions() {
  const lang = getLang();               // app chrome
  const clang = contentLangFor("clm");  // publisher / group names — the midweek matrix follows the CLM override
  const months = lang === "ta" ? MONTHS_TA : MONTHS_EN;
  const L = (ta, en) => (lang === "ta" ? ta : en);
  // ND edits write to the clm doc, so they need CLM edit rights.
  const canEdit = store.canEditKind("clm");

  let year = S.month.getFullYear();
  const filters = { gender: "all", studentsOnly: false, includeInactive: false, unbaptised: false };

  const yearLabel = el("span", { class: "label" }, `${year}`);
  const turn = (n, ic, label) => el("button", { class: "btn btn-icon btn-ghost", type: "button", title: label, "aria-label": label, onClick: () => { year += n; yearLabel.textContent = `${year}`; paint(); } }, icon(ic, 18));
  const yearNav = el("div", { class: "month-nav year" }, turn(-1, "chevronLeft", L("முந்தைய ஆண்டு", "Previous year")), yearLabel, turn(1, "chevronRight", L("அடுத்த ஆண்டு", "Next year")));

  const filterBar = el("div", { class: "filters" });
  const tick = (key, label) => el("label", { class: "check" }, el("input", { type: "checkbox", checked: filters[key], onChange: (e) => { filters[key] = e.target.checked; paint(); } }), label);

  const tbody = el("tbody");
  const table = el("div", { class: "tbl-wrap portions-wrap" },
    el("table", { class: "tbl portions-tbl" },
      el("thead", {}, el("tr", {},
        el("th", { class: "sticky-col" }, t("name")),
        el("th", { style: { textAlign: "center" } }, t("count")),
        ...months.map((m) => el("th", { style: { textAlign: "center", minWidth: "42px" } }, m)))),
      tbody));

  function paint() {
    filterBar.replaceChildren(yearNav,
      seg([["all", t("all")], ["brother", L("சகோதரர்கள்", "Brothers")], ["sister", L("சகோதரிகள்", "Sisters")]], filters.gender, (v) => { filters.gender = v; paint(); }, { label: t("gender") }),
      tick("studentsOnly", t("studentsOnly")), tick("unbaptised", t("unbaptised")), tick("includeInactive", t("includeInactive")));

    const cells = portionMatrix(year);
    const pubs = store.get("publishers").filter((p) => {
      if (!filters.includeInactive && p.active === false) return false;
      if (filters.gender === "brother" && p.gender === "sister") return false;
      if (filters.gender === "sister" && p.gender !== "sister") return false;
      if (filters.studentsOnly && !(p.roles || []).includes("clm.student")) return false;
      if (filters.unbaptised && p.baptized !== false) return false;
      return true;
    });

    // brothers, then sisters, each by name
    tbody.replaceChildren();
    let shown = 0;
    [["brother", L("சகோதரர்கள்", "Brothers")], ["sister", L("சகோதரிகள்", "Sisters")]].forEach(([gender, title]) => {
      const rows = pubs.filter((p) => (p.gender === "sister" ? "sister" : "brother") === gender).sort((a, b) => pubLabel(a, clang).localeCompare(pubLabel(b, clang)));
      if (!rows.length) return;
      tbody.append(el("tr", { class: "portions-group" }, el("td", { class: "sticky-col", colSpan: 14 }, title, " ", el("span", { class: "num" }, rows.length))));
      rows.forEach((p) => {
        shown++;
        const mine = cells[p.id] || Array.from({ length: 12 }, () => []);
        const total = mine.reduce((n, arr) => n + arr.length, 0);
        tbody.append(el("tr", {},
          el("td", { class: "sticky-col ta" }, el("button", { class: "linkname ta", type: "button", title: t("history"), onClick: () => openProfile(p, { popup: true }) }, pubLabel(p, clang)), p.active === false ? el("span", { class: "tag" }, t("inactive")) : null),
          el("td", { style: { textAlign: "center" } }, total ? el("b", {}, total) : el("span", { class: "muted" }, "—")),
          ...mine.map((chips, mi) => el("td", {
            class: `pcell ${canEdit ? "editable" : ""}`,
            title: canEdit ? L("ND சேர்க்க / நீக்க கிளிக் செய்யுங்கள்", "Click to add / remove ND") : "",
            onClick: canEdit ? () => openCell(p, mi) : null,
          }, chips.length ? el("div", { class: "pcodes" }, chips.map(codeChip)) : el("span", { class: "muted" }, canEdit ? "+" : "")))));
      });
    });
    if (!shown) tbody.append(el("tr", {}, el("td", { class: "sticky-col", colSpan: 14 },
      el("div", { class: "empty" }, icon("checklist", 34), el("p", {}, L("தரவு இல்லை", "No data"))))));
  }

  const noWeek = L("எந்த வாரம் என்று தெரியாது", "week not known");
  function setNotes(next) { store.set("meta", { ...(store.get("meta") || {}), portionNotes: next }); toast(t("saved"), "ok"); }
  function codeChip(chip) {
    const { code, role, vol, nd, of } = chip;
    const what = role === "a" ? t("assistant") : t("assignee");
    const title = [nd ? `${t("notDone")}${of && of !== ND_CODE ? ` · ${of}` : ""}` : code, what,
                   vol ? t("volunteer") : null, chip.note ? noWeek : null].filter(Boolean).join(" · ");
    return el("span", { class: `pcode pcode-${code} ${vol ? "pcode-vol" : ""}`, title },
      code, role === "a" ? el("sub", {}, "a") : null, vol ? el("sup", {}, "V") : null);
  }

  /* ---------- per-cell ND editor ---------- */
  let closeCell = null;
  // Writes straight to the clm doc: locate the week, clone it, edit the part.
  function editPart(chipOrSlot, fn) {
    const all = store.get("clm").slice();
    const i = all.findIndex((w) => w.id === chipOrSlot.weekId);
    if (i < 0) return false;
    const week = JSON.parse(JSON.stringify(all[i]));
    const part = ((week.sections || {})[chipOrSlot.secKey] || [])[chipOrSlot.idx];
    if (!part) return false;
    fn(part);
    all[i] = week;
    store.set("clm", all);
    return true;
  }

  function openCell(p, mi) {
    const name = pubLabel(p, clang);
    const chips = (portionMatrix(year)[p.id] || [])[mi] || [];
    const body = el("div", { class: "col", style: { gap: "14px" } });

    // existing chips — live assignments can be turned into ND; ND can be undone
    if (chips.length) {
      const list = el("div", { class: "col", style: { gap: "6px" } });
      chips.forEach((c) => {
        const label = el("span", { class: "row", style: { gap: "8px", alignItems: "center" } },
          codeChip(c), el("span", { class: "muted", style: { fontSize: "var(--fs-sm)" } },
            c.note ? noWeek : `${shortDate(c.date, lang)} · ${c.secKey === "treasures" ? t("bibleReading") : `#${c.idx + 4}`} · ${c.slot === "assistant" ? t("assistant") : t("assignee")}`));
        const act = c.note
          ? (store.canEditKind("meta") ? el("button", { class: "btn btn-sm", onClick: () => { setNotes(portionNotes().filter((n) => n !== c.note)); reopen(p, mi); } }, icon("x", 14), L("நீக்கு", "Remove")) : null)
          : c.nd
          ? el("button", { class: "btn btn-sm", onClick: () => {
              if (editPart(c, (part) => removeNd(part, p.id, c.slot))) { toast(t("saved"), "ok"); reopen(p, mi); } } },
              icon("x", 14), t("removeNd"))
          : el("div", { class: "row", style: { gap: "6px" } },
              el("button", { class: `btn btn-sm ${c.vol ? "btn-primary" : ""}`, "aria-pressed": String(!!c.vol),
                onClick: () => { if (editPart(c, (part) => setVolunteer(part, c.slot, !c.vol))) { toast(t("saved"), "ok"); reopen(p, mi); } } }, t("volunteer")),
              el("button", { class: "btn btn-sm", onClick: () => {
                // marking a live assignment ND frees the slot and keeps the record
                if (editPart(c, (part) => reassign(part, c.slot, null, { markNd: true }))) { toast(t("saved"), "ok"); reopen(p, mi); } } },
                t("markNd")));
        list.append(el("div", { class: "row spread", style: { gap: "10px", alignItems: "center" } }, label, act));
      });
      body.append(el("div", { class: "field" }, el("label", {}, `${months[mi]} ${year}`), list));
    } else {
      body.append(el("p", { class: "hint", style: { fontSize: "var(--fs-md)" } },
        L("இந்த மாதத்தில் பகுதி இல்லை.", "No portions this month.")));
    }

    // add an ND against any student slot in the month
    const slots = monthStudentParts(year, mi).filter((s) => s.holder !== p.id);
    const loose = store.canEditKind("meta");       // an ND whose week nobody remembers
    if (slots.length || loose) {
      const sel = el("select", { class: "select" },
        ...slots.map((s, i) => el("option", { value: String(i) },
          `${shortDate(s.date, lang)} · ${s.secKey === "treasures" ? t("bibleReading") : `#${s.no}`} ${s.code} · ${s.slot === "assistant" ? t("assistant") : t("assignee")}`)), loose ? el("option", { value: "-" }, noWeek) : null);
      const volChk = el("input", { type: "checkbox" });
      body.append(el("div", { class: "field" },
        el("label", {}, t("addNd")),
        sel,
        el("label", { class: "check" }, volChk, t("wasVolunteer")),
        el("button", { class: "btn btn-primary btn-sm", style: { marginTop: "8px" }, onClick: () => {
          if (sel.value === "-") { setNotes([...portionNotes(), { id: p.id, ym: `${year}-${String(mi + 1).padStart(2, "0")}`, code: ND_CODE, ...(volChk.checked ? { vol: true } : {}) }]); return reopen(p, mi); }
          const s = slots[+sel.value];
          if (s && editPart(s, (part) => addNd(part, s.slot, p.id, { vol: volChk.checked }))) {
            toast(t("saved"), "ok"); reopen(p, mi);
          }
        } }, icon("plus", 14), t("addNd"))));
    }

    closeCell = modal({ title: `${name} · ${months[mi]} ${year}`, body }).close;
  }

  // Re-open on the same cell after a write so the list reflects the new state.
  function reopen(p, mi) {
    if (closeCell) closeCell();
    closeCell = null;
    paint();
    openCell(p, mi);
  }

  paint();

  const legend = el("p", { class: "key codes" }, [["BR", word("sheet.bible", lang)], ...PORTION_CODES.map((c) => [c, word(`part.${c}`, lang)]), ["ND", t("notDone")]].map(([c, text]) => el("span", {}, el("span", { class: `pcode pcode-${c}` }, c), text)),
    el("span", {}, el("b", {}, "a"), t("assistant")), el("span", {}, el("b", {}, "V"), t("volunteer")));
  return el("div", { class: "view" }, toolbar(filterBar), table, legend);
}
