// ============================================================================
// MEMBERS & ACCESS (owner and admins) — who can open the app, and what each person may
// see or change. Talks straight to the backend access API (not the cached docs).
// ============================================================================
import { store } from "../store.js";
import { api } from "../api.js";
import { AREAS } from "../config.js";
import { t, getLang } from "../i18n.js";
import { el, icon, toast, modal, confirmDialog, toolbar, seg, field } from "../ui.js";
import { tile } from "../features/kinds.js";

export function renderAccess() {
  const ta = getLang() === "ta", L = (a, b) => (ta ? a : b);
  const ownerEmail = (store.congregation?.ownerEmail || "").toLowerCase();
  const isOwner = (a) => a.email.toLowerCase() === ownerEmail;
  const isAdmin = (a) => !isOwner(a) && (a.permissions || {}).admin === true;
  const status = el("p", { class: "status" }), body = el("div");
  const add = el("button", { class: "btn btn-primary", type: "button", onClick: () => openGrant() }, icon("plus", 16), t("grant"));
  load();
  return el("div", { class: "view" }, toolbar(status, add), body);

  function load() {
    body.replaceChildren(el("div", { class: "empty" }, el("span", { class: "spinner" })));
    api.listAccess(store.congId).then(paint).catch((e) => {
      status.textContent = "";
      body.replaceChildren(el("div", { class: "empty" }, el("p", {}, e.status === 403 ? L("இதை உரிமையாளரும் நிர்வாகிகளும் மட்டுமே பார்க்க முடியும்.", "Only the owner and admins can see this list.")
        : L("உறுப்பினர் பட்டியலைப் பெற முடியவில்லை. சேவையகம் பதிலளிக்கவில்லை.", "Couldn't load the member list. The server isn't answering.")),
        el("button", { class: "btn", type: "button", onClick: load }, t("retry"))));
    });
  }

  function paint(list) {
    list = [...(list || [])].sort((a, b) => isOwner(b) - isOwner(a) || isAdmin(b) - isAdmin(a) || (a.nameEn || a.email).localeCompare(b.nameEn || b.email));
    status.textContent = L(`${list.length} உறுப்பினர்கள்`, `${list.length} ${list.length === 1 ? "member" : "members"}`);
    const level = (a, area) => { const p = (a.permissions || {})[area] || {}; return isOwner(a) || isAdmin(a) || p.edit ? "edit" : p.view ? "view" : ""; };
    body.replaceChildren(el("div", { class: "board" }, el("table", { class: "ruled plain access" },
      el("thead", {}, el("tr", {}, el("th", { class: "wide" }, L("உறுப்பினர்", "Member")), AREAS.map((a) => el("th", { title: t(a) }, tile(a, 24), el("span", { class: "sr-only" }, t(a)))), el("th", { class: "acol" }))),
      el("tbody", {}, list.map((a) => el("tr", {},
        el("td", { class: "wide" }, el("b", {}, a.nameEn || a.email), isOwner(a) || isAdmin(a) ? el("span", { class: "tag" }, t(isOwner(a) ? "owner" : "adminRole")) : null, a.nameEn ? el("small", {}, a.email) : null),
        AREAS.map((area) => { const v = level(a, area); return el("td", { dataset: { label: t(area) } }, el("span", { class: `lvl ${v ? `can-${v}` : ""}` }, v === "edit" ? t("editPerm") : v === "view" ? t("view") : "—")); }),
        el("td", { class: "acol" }, el("span", { class: "row" },
          isOwner(a) && !store.isOwner() ? null : el("button", { class: "btn btn-icon btn-ghost btn-sm", type: "button", title: t("edit"), "aria-label": `${t("edit")} — ${a.email}`, onClick: () => openGrant(a) }, icon("pencil", 16)),
          isOwner(a) ? null : el("button", { class: "btn btn-icon btn-ghost btn-sm", type: "button", title: t("revoke"), "aria-label": `${t("revoke")} — ${a.email}`, onClick: () => revoke(a) }, icon("trash", 16))))))))));
  }

  async function revoke(a) {
    if (!(await confirmDialog(L(`${a.nameEn || a.email} இனி இந்தச் சபையின் அட்டவணைகளைத் திறக்க முடியாது.`, `${a.nameEn || a.email} will no longer be able to open this congregation's schedules.`), { confirm: t("revoke") }))) return;
    try { await api.revokeAccess(store.congId, a.email); toast(t("removed"), "ok"); load(); }
    catch (e) { toast(e.message, "danger"); }
  }

  function openGrant(existing) {
    // The owner always has full access; only their name can be edited here (it
    // links them to their own assignments), so the permission rows are left out.
    const owner = !!existing && isOwner(existing);
    const emailI = el("input", { class: "input", type: "email", value: existing?.email || "", placeholder: "name@example.com", disabled: !!existing, autocomplete: "off" });
    const nameI = el("input", { class: "input", value: existing?.nameEn || "", autocomplete: "off" });
    const perms = {};
    AREAS.forEach((a) => { const p = existing?.permissions?.[a] || {}; perms[a] = { view: !!(p.view || p.edit), edit: !!p.edit }; });
    const grid = el("div", { class: "perms" });
    const opts = [["", L("இல்லை", "None")], ["view", t("view")], ["edit", t("editPerm")]];
    const draw = () => grid.replaceChildren(
      el("div", { class: "perm all" }, el("span", {}, L("எல்லாம்", "All schedules")), seg(opts, same(), (v) => { AREAS.forEach((a) => set(a, v)); draw(); }, { label: L("எல்லாம்", "All schedules") })),
      ...AREAS.map((a) => el("div", { class: "perm" }, tile(a, 24), el("span", {}, t(a)), seg(opts, val(a), (v) => { set(a, v); draw(); }, { label: t(a) }))));
    const val = (a) => (perms[a].edit ? "edit" : perms[a].view ? "view" : "");
    const set = (a, v) => { perms[a] = { view: v !== "", edit: v === "edit" }; };
    const same = () => (AREAS.every((a) => val(a) === val(AREAS[0])) ? val(AREAS[0]) : null);
    draw();
    // An admin has every schedule, so the detailed rows only matter for a member.
    let admin = !!existing && isAdmin(existing);
    const roleBox = el("div"), permField = field(t("permissions"), grid), about = el("p", { class: "hint" });
    const drawRole = () => {
      roleBox.replaceChildren(seg([["member", L("உறுப்பினர்", "Member")], ["admin", t("adminRole")]], admin ? "admin" : "member", (v) => { admin = v === "admin"; drawRole(); }, { label: L("பங்கு", "Role") }));
      about.textContent = admin ? L("எல்லா அட்டவணைகளையும், அமைப்புகளையும், சொற்களையும், உறுப்பினர்களையும் மாற்றலாம். உரிமையாளரை மட்டும் மாற்ற முடியாது.", "Can change every schedule, the settings, the wording and the members. Only the owner is off limits.")
        : L("கீழே தேர்ந்தெடுக்கும் அட்டவணைகள் மட்டும்.", "Only the schedules chosen below.");
      permField.hidden = admin;
    };
    drawRole();
    let busy = false;
    modal({
      title: existing ? existing.nameEn || existing.email : t("grant"),
      body: el("div", { class: "form" }, field(t("email"), emailI, existing ? null : L("அவர்களுடைய Google கணக்கின் மின்னஞ்சல்", "The email of their Google account")),
        field(t("nameEn"), nameI, L("பிரஸ்தாபிகள் பட்டியலில் உள்ள ஆங்கிலப் பெயர் போலவே இருந்தால், அவர்களின் நியமனங்கள் முகப்பில் தெரியும்", "If it matches their English name in Publishers, they see their own assignments on the dashboard")),
        owner ? null : el("div", { class: "field" }, el("label", {}, L("பங்கு", "Role")), roleBox, about), owner ? null : permField),
      actions: [{ label: t("cancel") }, { label: t("save"), class: "btn-primary", onClick: async (close) => {
        const email = emailI.value.trim().toLowerCase();
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { emailI.focus(); return toast(L("சரியான மின்னஞ்சலை உள்ளிடவும்", "Enter a valid email address"), "danger"); }
        if (busy) return; busy = true;
        try { await api.grantAccess(store.congId, email, admin ? { ...perms, admin: true } : perms, nameI.value.trim()); close(); toast(t("saved"), "ok"); load(); }
        catch (e) { toast(e.message, "danger"); } finally { busy = false; }
      } }],
    });
    setTimeout(() => (existing ? nameI : emailI).focus(), 30);
  }
}
