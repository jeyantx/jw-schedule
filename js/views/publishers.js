// ============================================================================
// PUBLISHERS — the people list, and each person's profile (history, partners,
// workload) that makes choosing the next person easy.
// ============================================================================
import { store, uid } from "../store.js";
import { ROLES, AREAS } from "../config.js";
import { getLang, t, roleLabel, word } from "../i18n.js";
import { PARTS, partOf, midweekRecords, monthStrip } from "../features/helper.js";
import { el, icon, toast, modal, drawer, confirmDialog, toolbar, seg, field, undoToast } from "../ui.js";
import { S, shortDate, fmtDate, todayIso } from "../state.js";
import { workload, collectAssignments } from "../features/intelligence.js";
import { pubLabel, groupLabel } from "../features/boards.js";
import { tile } from "../features/kinds.js";

const f = { q: "", gender: "", group: "", role: "", off: false }; // kept while moving between screens

export function renderPublishers() {
  const lang = getLang(), L = (ta, en) => (lang === "ta" ? ta : en);
  const canEdit = store.canEditKind("publishers");
  const pubs = store.get("publishers"), groups = store.get("groups");
  const groupName = (id) => groupLabel(groups.find((x) => x.id === id), lang);
  const all = collectAssignments(), today = todayIso();
  const last = {}, next = {};
  for (const a of all) {
    if (!a.date) continue;
    if (a.date < today) { if (!last[a.pubId] || a.date > last[a.pubId]) last[a.pubId] = a.date; }
    else if (!next[a.pubId] || a.date < next[a.pubId]) next[a.pubId] = a.date;
  }

  const search = el("input", { class: "input search", type: "search", placeholder: L("பெயரைத் தேடு", "Find a name"), "aria-label": t("search"), value: f.q,
    onInput: (e) => { f.q = e.target.value; paint(); } });
  const pick = (key, first, opts) => el("select", { class: "select auto", "aria-label": first, onChange: (e) => { f[key] = e.target.value; paint(); } },
    el("option", { value: "" }, first), opts.map(([v, text]) => el("option", { value: v, selected: f[key] === v }, text)));
  const offCount = pubs.filter((p) => p.active === false).length;
  const filters = el("div", { class: "filters" }, search,
    pick("gender", L("எல்லோரும்", "Everyone"), [["brother", L("சகோதரர்கள்", "Brothers")], ["sister", L("சகோதரிகள்", "Sisters")]]),
    groups.length ? pick("group", L("எல்லா குழுக்கள்", "All groups"), groups.map((g) => [g.id, groupLabel(g, lang)])) : null,
    pick("role", L("எல்லா பொறுப்புகள்", "All roles"), ROLES.map((r) => [r.key, roleLabel(r.key, lang)])),
    offCount || f.off ? el("select", { class: "select auto", "aria-label": L("சபை", "Congregation"), onChange: (e) => { f.off = e.target.value === "off"; paint(); } },
      el("option", { value: "" }, L("இந்தச் சபையில் இருப்பவர்கள்", "In this congregation")), el("option", { value: "off", selected: f.off }, `${t("inactive")} (${offCount})`)) : null);

  const tbody = el("tbody"), count = el("span", { class: "num" });
  const table = el("div", { class: "board" }, el("table", { class: "ruled plain people" },
    el("thead", {}, el("tr", {}, el("th", {}, t("name"), " ", count), el("th", {}, t("group")), el("th", { class: "wide" }, t("roles")),
      el("th", {}, L("கடைசியாக", "Last had")), el("th", {}, L("அடுத்து", "Coming up")), el("th", { class: "acol" }))),
    tbody));

  function paint() {
    const q = f.q.trim().toLowerCase();
    const rows = pubs.filter((p) => (p.active === false) === f.off
        && (!q || `${p.name || ""} ${p.nameEn || ""}`.toLowerCase().includes(q))
        && (!f.gender || (p.gender || "brother") === f.gender) && (!f.group || p.groupId === f.group) && (!f.role || (p.roles || []).includes(f.role)))
      .sort((a, b) => pubLabel(a, lang).localeCompare(pubLabel(b, lang)));
    count.textContent = rows.length;
    const filtered = q || f.gender || f.group || f.role;
    tbody.replaceChildren(...(rows.length ? rows.map(row) : [el("tr", { class: "none" }, el("td", { colSpan: 6 }, el("div", { class: "empty" },
      el("p", {}, filtered ? t("noMatches") : L("பிரஸ்தாபிகள் இன்னும் இல்லை", "No publishers yet")),
      filtered ? el("button", { class: "btn btn-sm", type: "button", onClick: () => { Object.assign(f, { q: "", gender: "", group: "", role: "" }); S.refresh(); } }, L("எல்லோரையும் காட்டு", "Show everyone")) : null)))]));
  }
  function row(p) {
    const name = pubLabel(p, lang);
    return el("tr", { class: `click ${p.active === false ? "past" : ""}`, onClick: () => openProfile(p) },
      el("td", {}, el("button", { class: "linkname ta", type: "button", onClick: (e) => { e.stopPropagation(); openProfile(p); } }, name),
        p.exempt ? el("span", { class: "tag" }, t("exempt")) : null),
      el("td", { class: "ta", dataset: { label: t("group") } }, groupName(p.groupId) || "—"),
      el("td", { class: "wide ta roles", title: roleList(p, lang), dataset: { label: t("roles") } }, roleList(p, lang) || "—"),
      el("td", { class: "nowrap", dataset: { label: L("கடைசியாக", "Last had") } }, last[p.id] ? shortDate(last[p.id], lang) : "—"),
      el("td", { class: "nowrap", dataset: { label: L("அடுத்து", "Coming up") } }, next[p.id] ? shortDate(next[p.id], lang) : "—"),
      el("td", { class: "acol" }, canEdit && p.active === false ? el("button", { class: "btn btn-sm", type: "button", onClick: (e) => { e.stopPropagation(); setAway(p, false); } }, L("மீண்டும் சேர்", "Restore")) : canEdit ? el("button", { class: "btn btn-icon btn-ghost btn-sm", type: "button", title: t("edit"), "aria-label": `${t("edit")} — ${name}`, onClick: (e) => { e.stopPropagation(); openEdit(p); } }, icon("pencil", 16)) : null));
  }
  paint();

  return el("div", { class: "view" },
    toolbar(filters, canEdit ? el("button", { class: "btn btn-primary", type: "button", onClick: () => openEdit(null) }, icon("plus", 16), t("addPerson")) : null),
    table);
}

// Marked roles in their usual order.
const roleList = (p, lang) => ROLES.filter((r) => (p.roles || []).includes(r.key)).map((r) => roleLabel(r.key, lang)).join(", ");

/* ---- Add / edit --------------------------------------------------------- */
export function openEdit(pub) {
  const lang = getLang(), L = (ta, en) => (lang === "ta" ? ta : en);
  const draft = pub ? JSON.parse(JSON.stringify(pub)) : { id: uid("p"), name: "", nameEn: "", gender: "brother", groupId: "", roles: [], active: true, baptized: true };
  draft.roles = draft.roles || [];
  const nameI = el("input", { class: "input ta", value: draft.name || "" });
  const nameEnI = el("input", { class: "input", value: draft.nameEn || "" });
  const groupS = el("select", { class: "select" }, el("option", { value: "" }, "—"),
    store.get("groups").map((g) => el("option", { value: g.id, selected: draft.groupId === g.id }, groupLabel(g, lang))));
  const genderBox = el("div"), rolesBox = el("div", { class: "role-areas" });
  const drawGender = () => genderBox.replaceChildren(seg([["brother", t("brother")], ["sister", t("sister")]], draft.gender === "sister" ? "sister" : "brother",
    (v) => { draft.gender = v; drawGender(); drawRoles(); }, { label: t("gender") }));
  // Sisters are offered the student role (plus anything already ticked), so the form stays short.
  const drawRoles = () => rolesBox.replaceChildren(...AREAS.map((area) => {
    const roles = ROLES.filter((r) => r.area === area && (draft.gender !== "sister" || r.key === "clm.student" || draft.roles.includes(r.key)));
    return roles.length ? el("fieldset", {}, el("legend", {}, tile(area, 20), t(area)),
      roles.map((r) => el("label", { class: "check" }, el("input", { type: "checkbox", checked: draft.roles.includes(r.key), onChange: (e) => {
        draft.roles = draft.roles.filter((x) => x !== r.key); if (e.target.checked) draft.roles.push(r.key); } }), roleLabel(r.key, lang)))) : null;
  }).filter(Boolean));
  drawGender(); drawRoles();
  const tick = (key, on, text) => el("label", { class: "check" }, el("input", { type: "checkbox", checked: on, onChange: (e) => { draft[key] = e.target.checked; } }), text);

  const used = pub ? collectAssignments().filter((a) => a.pubId === pub.id).length : 0;
  modal({
    title: pub ? pubLabel(pub, lang) : t("addPerson"), size: "lg",
    body: el("div", { class: "form" },
      el("div", { class: "form-2" }, field(L("பெயர் (தமிழ்)", "Name (Tamil)"), nameI), field(t("nameEn"), nameEnI)),
      el("div", { class: "form-2" }, field(t("gender"), genderBox), field(t("group"), groupS)),
      field(t("roles"), rolesBox),
      el("div", { class: "checks" }, tick("baptized", draft.baptized !== false, t("baptized")),
        tick("exempt", draft.exempt === true, L("விதிவிலக்கு — பரிந்துரைக்க வேண்டாம்", "Exempt — don't suggest for parts")))),
    actions: [
      // Deleting would blank their name on past schedules, so it is only for someone never
      // assigned (added by mistake). Anyone else is moved out, and can be brought back.
      pub && !used ? { label: t("delete"), class: "btn-danger-quiet", start: true, onClick: (close) => {
        store.set("publishers", store.get("publishers").filter((x) => x.id !== draft.id)); close();
        undoToast(`${t("removed")} · ${pubLabel(pub, lang)}`, () => { if (!store.get("publishers").some((x) => x.id === pub.id)) store.set("publishers", [...store.get("publishers"), pub]); });
      } } : null,
      pub ? { label: pub.active === false ? L("மீண்டும் சபையில் சேர்", "Restore to this congregation") : t("inactive"), class: used ? "start" : "", onClick: async (close) => { if (await setAway(pub, pub.active !== false)) close(); } } : null,
      { label: t("cancel") },
      { label: t("save"), class: "btn-primary", onClick: async (close) => {
        draft.name = nameI.value.trim(); draft.nameEn = nameEnI.value.trim(); draft.groupId = groupS.value;
        if (!draft.name && !draft.nameEn) { nameI.focus(); return toast(`${t("name")} — ${t("required")}`, "danger"); }
        const norm = (s) => (s || "").replace(/^(Br|Sr)\.\s*/i, "").trim().toLowerCase();
        const same = !pub && store.get("publishers").find((p) => (draft.name && norm(p.name) === norm(draft.name)) || (draft.nameEn && norm(p.nameEn) === norm(draft.nameEn)));
        if (same && !(await confirmDialog(L(`"${pubLabel(same, lang)}" ஏற்கெனவே பட்டியலில் உள்ளார். இன்னொருவராகச் சேர்க்கவா?`, `"${pubLabel(same, lang)}" is already on the list. Add another person with this name?`), { danger: false, confirm: t("add") }))) return;
        const arr = store.get("publishers").slice(), i = arr.findIndex((x) => x.id === draft.id);
        if (i >= 0) arr[i] = draft; else arr.push(draft);
        store.set("publishers", arr); close();
      } },
    ].filter(Boolean),
  });
  setTimeout(() => nameI.focus(), 30);
}

/* ---- Not in this congregation ------------------------------------------- */
// They leave every list and suggestion; past schedules keep their name, and their
// group and roles are kept for when they come back.
async function setAway(pub, away) {
  const lang = getLang(), L = (ta, en) => (lang === "ta" ? ta : en), today = todayIso();
  if (away) {
    const coming = collectAssignments().filter((a) => a.pubId === pub.id && a.date >= today).sort((a, b) => a.date.localeCompare(b.date));
    if (coming.length && !(await confirmDialog(el("span", {}, L(`${pubLabel(pub, lang)} இன்னும் ${coming.length} நியமனங்களில் இருக்கிறார். அவற்றில் வேறு ஒருவரை நியமிக்க வேண்டியிருக்கும்:`, `${pubLabel(pub, lang)} still has ${coming.length} coming ${coming.length === 1 ? "assignment" : "assignments"}. Someone else will be needed for:`),
      el("ul", { class: "plain-list" }, coming.slice(0, 8).map((a) => el("li", {}, `${shortDate(a.date, lang)} · ${roleLabel(a.role, lang)}`)))), { danger: false, confirm: L("சபையில் இல்லை எனக் குறி", "Mark as not in this congregation") }))) return false;
  }
  const put = (active) => store.set("publishers", store.get("publishers").map((x) => (x.id === pub.id ? { ...x, active } : x)));
  put(!away);
  undoToast(`${pubLabel(pub, lang)} · ${away ? t("inactive") : L("மீண்டும் சபையில்", "back in this congregation")}`, () => put(away));
  return true;
}

/* ---- Profile: one person's history --------------------------------------- */
// Opened from the list, the Helper, Student portions and the midweek sheet. `popup`
// shows it over whatever is open; `part` marks the part being looked at; `assign`
// ({ label, onClick }) adds the button that gives them the place being filled.
export function openProfile(pub, { popup = false, part = null, date = todayIso(), assign = null } = {}) {
  const lang = getLang(), L = (ta, en) => (lang === "ta" ? ta : en), today = todayIso();
  const all = collectAssignments(), wl = workload(all), midweek = midweekRecords(store.get("clm"))[pub.id] || [];
  const name = (id) => { const p = store.get("publishers").find((x) => x.id === id); return p ? pubLabel(p, lang) : t("removedPerson"); };
  // midweek parts by their exact kind, the other schedules by role
  const rows = [...midweek.map((r) => ({ date: r.date, area: "clm", key: r.key, label: r.code && r.key === "student" ? word(`part.${r.code}`, lang) : word(partOf(r.key).name, lang), partner: r.partner, nd: r.nd, vol: r.vol, title: ["living", "discussion"].includes(r.key) ? r.title : "" })),
    ...all.filter((a) => a.pubId === pub.id && a.area !== "clm" && a.date).map((a) => ({ date: a.date, area: a.area, key: a.role, label: roleLabel(a.role, lang), partner: a.partnerId }))].sort((a, b) => b.date.localeCompare(a.date));
  const real = rows.filter((r) => !r.nd), coming = rows.filter((r) => r.date >= today).reverse(), past = rows.filter((r) => r.date < today);
  const group = groupLabel(store.get("groups").find((g) => g.id === pub.groupId), lang), diff = Math.round(real.length - wl.avg);
  const short = (iso) => (iso ? (iso.slice(0, 4) === today.slice(0, 4) ? shortDate(iso, lang) : fmtDate(iso, lang)) : "—");

  const item = (a) => el("li", { class: a.nd ? "nd" : "" }, tile(a.area, 22), el("span", { class: "grow ta" }, a.label, a.nd ? el("span", { class: "tag" }, t("notDone")) : null, a.vol ? el("span", { class: "tag" }, t("volunteer")) : null,
    a.partner || a.title ? el("small", {}, ` · ${a.partner ? name(a.partner) : a.title}`) : null), el("time", {}, short(a.date)));
  const block = (title, node) => el("section", { class: "pf" }, el("h4", {}, title), node);
  const limit = 12, hist = el("ul", { class: "pf-list" }, past.slice(0, limit).map(item));
  const moreBtn = past.length > limit ? el("button", { class: "btn btn-sm", type: "button", onClick: () => { hist.append(...past.slice(limit).map(item)); moreBtn.remove(); } }, L(`மேலும் ${past.length - limit}`, `Show ${past.length - limit} more`)) : null;

  // every kind of part they have had: how often, when last, when next
  const kinds = [...PARTS.map((p) => [p.key, word(p.name, lang), "clm"]), ...[...new Set(real.filter((r) => r.area !== "clm").map((r) => r.key))].map((k) => [k, roleLabel(k, lang), real.find((r) => r.key === k).area])]
    .map(([key, label, area]) => { const mine = real.filter((r) => r.key === key); return { key, label, area, n: mine.length, last: mine.find((r) => r.date < today)?.date, next: mine.filter((r) => r.date >= today).at(-1)?.date }; }).filter((k) => k.n || k.key === part);
  const byPart = el("table", { class: "pf-table" }, el("thead", {}, el("tr", {}, el("th", {}), el("th", {}, L("முறை", "Times")), el("th", {}, L("கடைசியாக", "Last")), el("th", {}, L("அடுத்து", "Next")))),
    el("tbody", {}, kinds.map((k) => el("tr", { class: k.key === part ? "on" : "" }, el("td", { class: "ta" }, k.label), el("td", {}, k.n || "—"), el("td", {}, short(k.last)), el("td", {}, short(k.next))))));
  const mates = {}; real.forEach((r) => { if (r.partner) { const m = mates[r.partner] || (mates[r.partner] = { n: 0, last: r.date }); m.n++; } });

  const body = el("div", { class: "profile" },
    el("p", { class: "pf-sum ta" }, [pub.gender === "sister" ? t("sister") : t("brother"), group, pub.active === false ? t("inactive") : null, pub.exempt ? t("exempt") : null].filter(Boolean).join(" · ")),
    el("p", { class: "pf-load" }, el("b", {}, real.length), ` ${L("நியமனங்கள்", real.length === 1 ? "assignment" : "assignments")}`,
      wl.avg ? el("span", {}, diff === 0 ? L(" · சராசரி அளவு", " · about average") : diff > 0 ? L(` · சராசரியை விட ${diff} அதிகம்`, ` · ${diff} more than average`) : L(` · சராசரியை விட ${-diff} குறைவு`, ` · ${-diff} fewer than average`)) : null),
    midweek.length ? el("div", { class: "pf-year" }, monthStrip(midweek, part || "all", date).map(({ ym, mark, n }) => el("span", { class: `m${mark}`, title: String(n) }, el("i", {}), el("small", {}, String(Number(ym.slice(5))))))) : null,
    coming.length ? block(L("வரவிருப்பவை", "Coming up"), el("ul", { class: "pf-list" }, coming.map(item))) : null,
    kinds.length ? block(L("எந்தப் பகுதி, எத்தனை முறை", "How often, by part"), byPart) : null,
    block(t("history"), past.length ? el("div", {}, hist, moreBtn) : el("p", { class: "hint" }, L("இன்னும் எதுவும் இல்லை", "Nothing yet"))),
    Object.keys(mates).length ? block(t("partners"), el("ul", { class: "pf-list" }, Object.entries(mates).sort((a, b) => b[1].last.localeCompare(a[1].last)).map(([id, m]) => el("li", {}, el("span", { class: "grow ta" }, name(id)), el("span", {}, `×${m.n}`), el("time", {}, short(m.last)))))) : null,
    (pub.roles || []).length ? block(t("roles"), el("p", { class: "pf-roles ta" }, roleList(pub, lang))) : null);
  if (popup) return modal({ title: pubLabel(pub, lang), size: "lg", body, actions: [{ label: t("close") }, assign ? { label: assign.label, class: "btn-primary", onClick: (close) => { close(); assign.onClick(); } } : null].filter(Boolean) });
  drawer({ title: pubLabel(pub, lang), action: store.canEditKind("publishers") ? { label: t("edit"), icon: "pencil", onClick: () => openEdit(pub) } : null, body });
}
