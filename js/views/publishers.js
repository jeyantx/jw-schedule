// ============================================================================
// PUBLISHERS — the people list, and each person's profile (history, partners,
// workload) that makes choosing the next person easy.
// ============================================================================
import { store, uid } from "../store.js";
import { ROLES, AREAS, roleLabel } from "../config.js";
import { getLang, t } from "../i18n.js";
import { el, icon, toast, modal, drawer, confirmDialog, toolbar, seg, field, undoToast } from "../ui.js";
import { S, shortDate, fmtDate, todayIso } from "../state.js";
import { statsFor, workload, collectAssignments } from "../features/intelligence.js";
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
    offCount ? el("label", { class: "check" }, el("input", { type: "checkbox", checked: f.off, onChange: (e) => { f.off = e.target.checked; paint(); } }), `${t("includeInactive")} (${offCount})`) : null);

  const tbody = el("tbody"), count = el("span", { class: "num" });
  const table = el("div", { class: "board" }, el("table", { class: "ruled plain people" },
    el("thead", {}, el("tr", {}, el("th", {}, t("name"), " ", count), el("th", {}, t("group")), el("th", { class: "wide" }, t("roles")),
      el("th", {}, L("கடைசியாக", "Last had")), el("th", {}, L("அடுத்து", "Coming up")), el("th", { class: "acol" }))),
    tbody));

  function paint() {
    const q = f.q.trim().toLowerCase();
    const rows = pubs.filter((p) => (f.off || p.active !== false)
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
        p.active === false ? el("span", { class: "tag" }, t("inactive")) : null, p.exempt ? el("span", { class: "tag" }, t("exempt")) : null),
      el("td", { class: "ta", dataset: { label: t("group") } }, groupName(p.groupId) || "—"),
      el("td", { class: "wide ta roles", title: roleList(p, lang), dataset: { label: t("roles") } }, roleList(p, lang) || "—"),
      el("td", { class: "nowrap", dataset: { label: L("கடைசியாக", "Last had") } }, last[p.id] ? shortDate(last[p.id], lang) : "—"),
      el("td", { class: "nowrap", dataset: { label: L("அடுத்து", "Coming up") } }, next[p.id] ? shortDate(next[p.id], lang) : "—"),
      el("td", { class: "acol" }, canEdit ? el("button", { class: "btn btn-icon btn-ghost btn-sm", type: "button", title: t("edit"), "aria-label": `${t("edit")} — ${name}`, onClick: (e) => { e.stopPropagation(); openEdit(p); } }, icon("pencil", 16)) : null));
  }
  paint();

  return el("div", { class: "view" },
    toolbar(filters, canEdit ? el("button", { class: "btn btn-primary", type: "button", onClick: () => openEdit(null) }, icon("plus", 16), t("addPerson")) : null),
    table);
}

// Marked roles in their usual order.
const roleList = (p, lang) => ROLES.filter((r) => (p.roles || []).includes(r.key)).map((r) => roleLabel(r.key, lang)).join(", ");

/* ---- Add / edit --------------------------------------------------------- */
function openEdit(pub) {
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

  modal({
    title: pub ? pubLabel(pub, lang) : t("addPerson"), size: "lg",
    body: el("div", { class: "form" },
      el("div", { class: "form-2" }, field(L("பெயர் (தமிழ்)", "Name (Tamil)"), nameI), field(t("nameEn"), nameEnI)),
      el("div", { class: "form-2" }, field(t("gender"), genderBox), field(t("group"), groupS)),
      field(t("roles"), rolesBox),
      el("div", { class: "checks" }, tick("active", draft.active !== false, t("active")), tick("baptized", draft.baptized !== false, t("baptized")),
        tick("exempt", draft.exempt === true, L("விதிவிலக்கு — பரிந்துரைக்க வேண்டாம்", "Exempt — don't suggest for parts")))),
    actions: [
      pub ? { label: t("delete"), class: "btn-danger-quiet", start: true, onClick: async (close) => {
        // Someone with assignments would leave blanks in past schedules; say so first.
        const used = collectAssignments().filter((a) => a.pubId === draft.id).length;
        if (used && !(await confirmDialog(L(
          `இவருக்கு ${used} நியமனங்கள் உள்ளன. நீக்கினால் அவற்றில் பெயர் காட்டப்படாது. பதிலாக "${t("active")}" தேர்வை அகற்றலாம்.`,
          `This person has ${used} assignments, and deleting them blanks their name on those schedules. To keep the history, untick "${t("active")}" instead.`)))) return;
        store.set("publishers", store.get("publishers").filter((x) => x.id !== draft.id)); close();
        undoToast(`${t("removed")} · ${pubLabel(pub, lang)}`, () => { if (!store.get("publishers").some((x) => x.id === pub.id)) store.set("publishers", [...store.get("publishers"), pub]); });
      } } : null,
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

/* ---- Profile (history / partners / workload) --------------------------- */
function openProfile(pub) {
  const lang = getLang(), L = (ta, en) => (lang === "ta" ? ta : en);
  const all = collectAssignments(), s = statsFor(pub.id, all), wl = workload(all), today = todayIso();
  const name = (id) => { const p = store.get("publishers").find((x) => x.id === id); return p ? pubLabel(p, lang) : t("removedPerson"); };
  const coming = s.history.filter((a) => a.date >= today).reverse(), past = s.history.filter((a) => a.date < today);
  const group = groupLabel(store.get("groups").find((g) => g.id === pub.groupId), lang);
  const diff = Math.round(s.total - wl.avg);

  const item = (a) => el("li", {}, tile(a.area, 22), el("span", { class: "grow ta" }, roleLabel(a.role, lang), a.partnerId ? el("small", {}, ` · ${name(a.partnerId)}`) : null), el("time", {}, fmtDate(a.date, lang)));
  const block = (title, node) => el("section", { class: "pf" }, el("h4", {}, title), node);
  const limit = 12, hist = el("ul", { class: "pf-list" }, past.slice(0, limit).map(item));
  const moreBtn = past.length > limit ? el("button", { class: "btn btn-sm", type: "button", onClick: () => { hist.append(...past.slice(limit).map(item)); moreBtn.remove(); } }, L(`மேலும் ${past.length - limit}`, `Show ${past.length - limit} more`)) : null;

  drawer({
    title: pubLabel(pub, lang),
    action: store.canEditKind("publishers") ? { label: t("edit"), icon: "pencil", onClick: () => openEdit(pub) } : null,
    body: el("div", {},
      el("p", { class: "pf-sum ta" }, [pub.gender === "sister" ? t("sister") : t("brother"), group, pub.active === false ? t("inactive") : null, pub.exempt ? t("exempt") : null].filter(Boolean).join(" · ")),
      el("p", { class: "pf-load" }, el("b", {}, s.total), ` ${L("நியமனங்கள்", s.total === 1 ? "assignment" : "assignments")}`,
        wl.avg ? el("span", {}, diff === 0 ? L(" · சராசரி அளவு", " · about average") : diff > 0 ? L(` · சராசரியை விட ${diff} அதிகம்`, ` · ${diff} more than average`) : L(` · சராசரியை விட ${-diff} குறைவு`, ` · ${-diff} fewer than average`)) : null),
      (pub.roles || []).length ? block(t("roles"), el("p", { class: "pf-roles ta" }, roleList(pub, lang))) : null,
      coming.length ? block(L("வரவிருப்பவை", "Coming up"), el("ul", { class: "pf-list" }, coming.map(item))) : null,
      block(t("history"), past.length ? el("div", {}, hist, moreBtn) : el("p", { class: "hint" }, L("இன்னும் எதுவும் இல்லை", "Nothing yet"))),
      s.partners.length ? block(t("partners"), el("ul", { class: "pf-list" }, s.partners.map(([id, n]) => el("li", {}, el("span", { class: "grow ta" }, name(id)), el("span", {}, `×${n}`))))) : null,
      Object.keys(s.byRole).length ? block(L("இதுவரை செய்தவை", "How often, by role"), el("ul", { class: "pf-list" }, Object.entries(s.byRole).sort((a, b) => b[1] - a[1]).map(([r, n]) => el("li", {}, el("span", { class: "grow ta" }, roleLabel(r, lang)), el("span", {}, `×${n}`))))) : null),
  });
}
