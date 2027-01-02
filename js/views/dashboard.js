// ============================================================================
// DASHBOARD — what needs doing and what is coming: the member's own assignments,
// a month map of every schedule (one mark per meeting date, filled / part /
// empty, each a shortcut), and the full programme for this week and next.
// ============================================================================
import { store } from "../store.js";
import { getLang, getContentLang, t, word, roleLabel } from "../i18n.js";
import { APPLY_CODES } from "../words.js";
import { isDiscussion } from "../features/ndPortions.js";
import { el, icon, combo } from "../ui.js";
import { S, monthKey, shortDate, weekdayName, monthDates, todayIso } from "../state.js";
import { collectAssignments } from "../features/intelligence.js";
import { displayName, pubLabel, kindFields, groupLabel, kindMeetingDays, monthStatus, isTopicOnly, isInfo, infoText, isOff } from "../features/boards.js";
import { SCHEDULES, tile, kindColor } from "../features/kinds.js";

// Cleaning records key their date on `weekOf`; everything else on `date`.
const dateFieldOf = (kind) => (kind === "cleaning" ? "weekOf" : "date");

// Pure, DOM-free: a schedule's expected meeting dates in a month, and how many of
// them already have a saved record. Exported so they stay unit-testable.
export function expectedDates(kind, monthDate) {
  // Dates the congregation marked "no meeting" (memorial/convention) — stored on
  // meta.sheet.clmSkip by the midweek view. They aren't expected midweek meetings.
  const clmSkip = ((store.get("meta") || {}).sheet || {}).clmSkip || [];
  const dates = [...new Set(kindMeetingDays(kind).flatMap((wd) => monthDates(wd, monthDate)))].sort();
  if (kind === "weekend") { const off = new Set((store.get("weekend") || []).filter(isOff).map((w) => w.date)); return dates.filter((d) => !off.has(d)); }
  // Only the midweek schedule drops them; A/V still covers that date's board.
  return kind === "clm" ? dates.filter((d) => !clmSkip.includes(d)) : dates;
}
export function pendingForMonth(monthDate) {
  return SCHEDULES.map((kind) => {
    const expected = expectedDates(kind, monthDate), field = dateFieldOf(kind);
    const saved = new Set((store.get(kind) || []).map((r) => r[field]).filter(Boolean));
    return { kind, expected: expected.length, filled: expected.filter((d) => saved.has(d)).length };
  });
}

// A month of one schedule, date by date, with what each still needs. The nav
// counts and the month map both read this, so they can never disagree.
export function monthItems(kind, monthDate) {
  const f = dateFieldOf(kind), key = monthKey(monthDate);
  const recs = (store.get(kind) || []).filter((r) => (r[f] || "").startsWith(key) && !isOff(r));
  let dates = expectedDates(kind, monthDate);
  // a midweek meeting moved to another day still covers that week
  if (kind === "clm") { const held = new Set((store.get("clm") || []).filter((w) => w.date).map((w) => monday(w.date))); dates = dates.filter((d) => !held.has(monday(d))); }
  return monthStatus(kind, dates, recs);
}

// Pure, DOM-free: map a signed-in member to a publisher id. Access records carry
// no publisher link, so we match the member's English name (Task 3) against the
// publisher's nameEn, then fall back to matching it against the (Tamil) name.
// Returns null when no confident match exists. Exported for unit tests.
export function resolveMemberPubId(member, publishers = store.get("publishers")) {
  const norm = (s) => (s || "").replace(/^(Br|Sr)\.\s*/i, "").trim().toLowerCase();
  const nameEn = norm(member && member.nameEn);
  if (!nameEn) return null;
  const hit = publishers.find((p) => norm(p.nameEn) === nameEn) || publishers.find((p) => norm(p.name) === nameEn);
  return hit ? hit.id : null;
}

// Pure, DOM-free: this member's assignments (across every schedule) for the app
// month, sorted by date. Exported for unit tests.
export function myAssignmentsForMonth(pubId, monthDate, all = collectAssignments()) {
  if (!pubId) return [];
  const prefix = monthKey(monthDate);
  return all
    .filter((a) => a.pubId === pubId && a.date && a.date.startsWith(prefix))
    .sort((a, b) => a.date.localeCompare(b.date));
}

// The member's own publisher record: the name chosen on this device first, else
// the English name on their access record.
const meKey = () => `jw_me:${store.congId}`;
function myPubId() {
  const own = localStorage.getItem(meKey());
  if (own && store.get("publishers").some((p) => p.id === own)) return own;
  return resolveMemberPubId({ nameEn: store.memberNameEn });
}
let choosingMe = false;

export function renderDashboard() {
  const lang = getLang();          // app chrome
  const clang = getContentLang();  // schedule content (Tamil in mixed)
  const L = (ta, en) => (lang === "ta" ? ta : en), C = (ta, en) => (clang === "ta" ? ta : en);
  const nm = (id) => displayName(id, undefined, clang);
  const kinds = SCHEDULES.filter((k) => store.canReadKind(k));
  const today = todayIso();

  // On a phone the map scrolls sideways: open it at the current week.
  if (!document.querySelector(".map-scroll")) requestAnimationFrame(() => {
    const box = document.querySelector(".map-scroll"); if (!box || box.scrollWidth <= box.clientWidth) return;
    // the earliest week, in any row, that still has a date to come
    const now = [...box.querySelectorAll(".mark:not(.past)")].map((m) => m.closest("td")).sort((x, y) => x.cellIndex - y.cellIndex)[0];
    if (now) box.scrollLeft = now.offsetLeft - box.querySelector("th").offsetWidth;
  });

  return el("div", { class: "view dash" }, mine(), kinds.length ? monthMap() : null,
    el("div", { class: "dash-weeks" }, week(t("thisWeek"), weekRange(0)), week(t("nextWeek"), weekRange(1))));

  /* ---- my assignments ---------------------------------------------------- */
  function mine() {
    const pubs = store.get("publishers").filter((p) => p.active !== false);
    const id = myPubId(), all = id ? myAssignmentsForMonth(id, S.month) : [];
    if (!pubs.length) return null;
    const chooser = () => el("div", { class: "me-pick" }, combo({
      options: [...pubs].sort((a, b) => pubLabel(a, lang).localeCompare(pubLabel(b, lang))).map((p) => ({ value: p.id, label: pubLabel(p, lang), alt: `${p.name || ""} ${p.nameEn || ""}` })),
      value: id, placeholder: L("உங்கள் பெயர்", "Your name"), autofocus: choosingMe,
      onSelect: (v) => { if (v) localStorage.setItem(meKey(), v); else localStorage.removeItem(meKey()); choosingMe = false; S.refresh(); },
      onCancel: () => { if (choosingMe) { choosingMe = false; S.refresh(); } } }));
    if (!id || choosingMe) return el("section", { class: "panel me ask" }, el("p", {}, t("whoAmI")), chooser());
    const p = store.get("publishers").find((x) => x.id === id);
    return el("section", { class: "panel me" },
      el("header", {}, el("h3", { class: "ta" }, pubLabel(p, lang)), el("button", { class: "link", type: "button", onClick: () => { choosingMe = true; S.refresh(); } }, t("change"))),
      all.length ? el("ul", {}, all.map((a) => el("li", { class: a.date < today ? "past" : "" }, tile(a.area, 24),
        el("span", {}, el("b", { class: "ta" }, roleLabel(a.role, lang)), el("small", {}, `${weekdayName(a.date, lang)}, ${shortDate(a.date, lang)}`)))))
        : el("p", { class: "hint" }, L("இந்த மாதம் உங்களுக்கு நியமனம் இல்லை", "Nothing assigned to you this month")));
  }

  /* ---- month map --------------------------------------------------------- */
  function monthMap() {
    const rows = kinds.map((kind) => ({ kind, items: monthItems(kind, S.month) }));
    const weeks = [...new Set(rows.flatMap((r) => r.items.map((i) => monday(i.date))))].sort();
    const mark = (kind, i) => {
      const say = i.state === "done" ? t("allSet") : i.state === "part" ? L(`${i.total - i.filled} காலி`, `${i.total - i.filled} open`) : L("இன்னும் இல்லை", "not started");
      return el("button", { class: `mark ${i.state} ${i.date < today ? "past" : ""}`, type: "button", title: `${shortDate(i.date, lang)} — ${say}`, "aria-label": `${t(kind)}, ${shortDate(i.date, lang)}: ${say}`,
        onClick: () => S.go(kind) }, String(Number(i.date.slice(8))), i.state === "part" ? el("small", {}, `−${i.total - i.filled}`) : null);
    };
    return el("section", { class: "panel map" }, el("div", { class: "map-scroll" }, el("table", {},
      el("tbody", {}, rows.map(({ kind, items }) => {
        const open = items.filter((i) => i.state !== "done").length, tr = el("tr", {},
          el("th", { scope: "row" }, el("button", { type: "button", onClick: () => S.go(kind) }, tile(kind, 26), el("span", {}, t(kind)))),
          weeks.map((w) => el("td", {}, items.filter((i) => monday(i.date) === w).map((i) => mark(kind, i)))),
          el("td", { class: "sum" }, !items.length ? "—" : open ? L(`${open} மீதம்`, `${open} to do`) : el("span", { class: "ok" }, icon("check", 15), t("allSet"))));
        tr.style.setProperty("--k", kindColor(kind));
        return tr;
      })))),
      el("p", { class: "key" }, [["done", L("தயார்", "Ready")], ["part", L("காலி இடங்களுடன்", "Has open places")], ["empty", L("தொடங்கவில்லை", "Not started")]].map(([s, text]) => el("span", {}, el("i", { class: `mark ${s}` }), text))));
  }

  /* ---- a week's programme ------------------------------------------------ */
  function week(title, range) {
    const entries = weekEntries(range);
    return el("section", { class: "panel week" },
      el("header", { class: "panel-h" }, el("h3", {}, title), el("span", { class: "hint" }, `${shortDate(range.from, lang)} – ${shortDate(range.to, lang)}`)),
      entries.length ? entries.map((e) => {
        const n = el("article", { class: e.date < today ? "past" : "" },
          el("button", { class: "wk-h", type: "button", onClick: () => { S.month = new Date(+e.date.slice(0, 4), +e.date.slice(5, 7) - 1, 1); S.go(e.kind); } },
            tile(e.kind, 24), el("b", {}, t(e.kind)), el("time", {}, e.date === today ? t("today") : `${weekdayName(e.date, lang)}, ${shortDate(e.date, lang)}`)),
          el("dl", { class: "ta" }, e.lines.map(([k, v, cls]) => [el("dt", { title: k }, k), el("dd", { class: cls || (v ? "" : "open") }, v || t("unassigned"))])));
        n.style.setProperty("--k", kindColor(e.kind));
        return n;
      }) : el("p", { class: "hint pad" }, L("இந்த வாரத்திற்கு இன்னும் அட்டவணை இல்லை", "Nothing scheduled for this week yet")));
  }

  function weekEntries({ from, to }) {
    const lines = { clm: clmLines, weekend: weekendLines };
    return kinds.flatMap((kind) => store.get(kind).filter((r) => { const d = r[dateFieldOf(kind)]; return !isOff(r) && d && d >= from && d <= to; })
      .map((r) => ({ kind, date: r[dateFieldOf(kind)], lines: (lines[kind] || ((x) => fieldLines(x, kind)))(r) })))
      .sort((a, b) => a.date.localeCompare(b.date));
  }

  function fieldLines(rec, kind) {
    return kindFields(kind, undefined, clang).map((f) => {
      const v = rec[f.key];
      if (f.type === "check") return v ? [f.label, C("உண்டு", "Yes")] : null;
      if (f.type === "group") return [f.label, groupLabel(store.get("groups").find((x) => x.id === v), clang)];
      return [f.label, f.type === "person" ? nm(v) : v];
    }).filter(Boolean);
  }

  function weekendLines(w) {
    if (isInfo(w)) return [["", infoText(w, clang), "info"]];
    const talk = w.talk || {}, wt = w.wt || {};
    return [
      [word("weekend.talk", clang), talk.theme],
      [word("weekend.speaker", clang), [nm(talk.speaker), talk.speakerCong].filter(Boolean).join(" · ")],
      [word("weekend.chairman", clang), nm(w.chairman)], [word("weekend.watchtower", clang), nm(wt.conductor)], [word("weekend.reader", clang), nm(wt.reader)],
    ];
  }

  // Midweek: the parts in printed order, each named by its title, type or role.
  function clmLines(w) {
    const out = [[word("sheet.chairman", clang), nm(w.chairman)], [word("sheet.prayer", clang), nm(w.openingPrayer)]];
    let n = 0;
    for (const key of ["treasures", "apply", "living"]) for (const [i, p] of ((w.sections || {})[key] || []).entries()) {
      n++;
      const cbs = p.cbs || p.reader === true || typeof p.reader === "string";
      const label = key === "apply" ? (isDiscussion(p) ? word("part.D", clang) : APPLY_CODES.includes(p.type) ? word(`part.${p.type}`, clang) : roleLabel("clm.student", clang))
        : key === "treasures" ? (i === 2 ? word("sheet.bible", clang) : roleLabel(["clm.treasures", "clm.gems"][i] || "clm.treasures", clang))
        : cbs ? word("sheet.study", clang) : p.title || roleLabel("clm.living", clang);
      const who = [nm(p.assignee), nm(p.assistant), typeof p.reader === "string" ? nm(p.reader) : ""].filter(Boolean).join(" + ");
      out.push([`${n}. ${label}`, who || (isTopicOnly(p) ? "—" : ""), `s-${key}${who || isTopicOnly(p) ? "" : " open"}`]);
    }
    out.push([word("sheet.prayer", clang), nm(w.closingPrayer)]);
    return out;
  }
}

const monday = (iso) => { const d = new Date(iso + "T00:00:00"); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return todayIso(d); };

// Monday-based week window, offset in weeks from the current one.
function weekRange(offset = 0) {
  const start = new Date();
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7) + offset * 7);
  const end = new Date(start); end.setDate(start.getDate() + 6);
  return { from: todayIso(start), to: todayIso(end) };
}
