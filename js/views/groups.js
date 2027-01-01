// ============================================================================
// GROUPS — field-service groups with their overseer, assistant and members.
// People are moved between groups here, or from their own details.
// ============================================================================
import { store, uid } from "../store.js";
import { getLang, t } from "../i18n.js";
import { el, icon, toast, modal, menu, combo, toolbar, field, undoToast } from "../ui.js";
import { pubLabel, groupLabel } from "../features/boards.js";

export function renderGroups() {
  const lang = getLang(), L = (ta, en) => (lang === "ta" ? ta : en);
  const canEdit = store.canEditKind("groups") && store.canEditKind("publishers");
  const pubs = store.get("publishers").filter((p) => p.active !== false);
  const groups = store.get("groups");
  const label = (p) => pubLabel(p, lang);
  const byName = (a, b) => label(a).localeCompare(label(b));
  const person = (id) => { const p = store.get("publishers").find((x) => x.id === id); return p && p.active !== false ? label(p) : null; };
  const loose = pubs.filter((p) => !groups.some((g) => g.id === p.groupId)).sort(byName);

  const moveTo = (ids, groupId) => store.set("publishers", store.get("publishers").map((p) => (ids.includes(p.id) ? { ...p, groupId } : p)));

  function memberList(people, group) {
    return el("ul", { class: "names" }, people.map((p) => {
      const lead = group && p.id === group.overseerId ? t("overseer") : group && p.id === group.assistantId ? t("assistant") : "";
      if (!canEdit) return el("li", { class: "ta" }, label(p));
      const btn = el("button", { type: "button", class: "ta", title: lead || null, onClick: () => menu(btn, [
        { heading: label(p) },
        ...groups.map((g) => ({ label: groupLabel(g, lang), icon: "chevronRight", checked: g.id === p.groupId, onClick: () => { if (g.id !== p.groupId) moveTo([p.id], g.id); } })),
        group && "-",
        group && { label: L("குழுவிலிருந்து நீக்கு", "Remove from group"), icon: "x", onClick: () => moveTo([p.id], "") },
      ]) }, label(p));
      return el("li", {}, btn);
    }));
  }

  const cards = groups.map((g) => {
    const members = pubs.filter((p) => p.groupId === g.id).sort(byName);
    const more = el("button", { class: "btn btn-icon btn-ghost btn-sm", type: "button", title: t("more"), "aria-label": `${t("more")} — ${groupLabel(g, lang)}`, onClick: () => menu(more, [
      { label: t("edit"), icon: "pencil", onClick: () => openEditor(g) },
      "-",
      { label: t("delete"), icon: "trash", danger: true, onClick: () => remove(g) },
    ]) }, icon("more", 18));
    const addSlot = el("div", { class: "add-slot" });
    const addBtn = el("button", { class: "btn btn-sm btn-ghost", type: "button", onClick: () => addSlot.replaceChildren(combo({
      options: pubs.filter((p) => p.groupId !== g.id).sort(byName).map((p) => ({ value: p.id, label: label(p), alt: `${p.name || ""} ${p.nameEn || ""}`, meta: groupLabel(groups.find((x) => x.id === p.groupId), lang) })),
      placeholder: t("addPerson"), autofocus: true, onSelect: (id) => moveTo([id], g.id), onCancel: () => addSlot.replaceChildren(addBtn) })) }, icon("plus", 14), t("addPerson"));
    addSlot.append(addBtn);
    const lead = (k, id) => el("div", { class: "lead" }, el("span", {}, k), el("b", { class: "ta" }, person(id) || "—"));
    return el("section", { class: "panel group" },
      el("header", { class: "panel-h" }, el("h3", { class: "ta" }, groupLabel(g, lang)), el("span", { class: "num" }, members.length), canEdit ? more : null),
      el("div", { class: "leads" }, lead(t("overseer"), g.overseerId), lead(t("assistant"), g.assistantId)),
      members.length ? memberList(members, g) : el("p", { class: "hint pad" }, L("இன்னும் யாரும் இல்லை", "Nobody in this group yet")),
      canEdit ? addSlot : null);
  });

  return el("div", { class: "view" },
    toolbar(el("p", { class: "status" }, L(`${groups.length} குழுக்கள் · ${pubs.length} பேர்`, `${groups.length} groups · ${pubs.length} people`)),
      canEdit ? el("button", { class: "btn btn-primary", type: "button", onClick: () => openEditor(null) }, icon("plus", 16), L("குழு சேர்", "Add group")) : null),
    groups.length ? el("div", { class: "group-grid" }, cards) : el("div", { class: "empty" }, el("p", {}, L("குழுக்கள் இன்னும் இல்லை", "No groups yet"))),
    loose.length && groups.length ? el("section", { class: "panel group loose" }, el("header", { class: "panel-h" }, el("h3", {}, t("unassignedPeople")), el("span", { class: "num" }, loose.length)), memberList(loose, null)) : null);

  // Deleting a group frees its members; Undo puts the group and everyone back.
  function remove(g) {
    const ids = store.get("publishers").filter((p) => p.groupId === g.id).map((p) => p.id), at = store.get("groups").findIndex((x) => x.id === g.id);
    store.set("groups", store.get("groups").filter((x) => x.id !== g.id));
    if (ids.length) moveTo(ids, "");
    undoToast(`${t("removed")} · ${groupLabel(g, lang)}`, () => {
      const arr = store.get("groups").slice(); arr.splice(at, 0, g); store.set("groups", arr);
      if (ids.length) moveTo(ids, g.id);
    });
  }

  function openEditor(g) {
    const d = g ? { ...g } : { id: uid("g"), name: "", nameEn: "", overseerId: "", assistantId: "" };
    const nameI = el("input", { class: "input ta", value: d.name || "" });
    const nameEnI = el("input", { class: "input", value: d.nameEn || "" });
    const opts = pubs.filter((p) => p.gender !== "sister").sort(byName).map((p) => ({ value: p.id, label: label(p), alt: `${p.name || ""} ${p.nameEn || ""}` }));
    modal({
      title: g ? groupLabel(g, lang) : L("புதிய குழு", "New group"),
      body: el("div", { class: "form" },
        el("div", { class: "form-2" }, field(L("பெயர் (தமிழ்)", "Name (Tamil)"), nameI), field(t("nameEn"), nameEnI)),
        el("div", { class: "form-2" },
          field(t("overseer"), combo({ options: opts, value: d.overseerId || null, placeholder: t("assign"), onSelect: (v) => { d.overseerId = v || ""; } })),
          field(t("assistant"), combo({ options: opts, value: d.assistantId || null, placeholder: t("assign"), onSelect: (v) => { d.assistantId = v || ""; } })))),
      actions: [{ label: t("cancel") }, { label: t("save"), class: "btn-primary", onClick: (c) => {
        d.name = nameI.value.trim(); d.nameEn = nameEnI.value.trim();
        if (!d.name && !d.nameEn) { nameI.focus(); return toast(`${t("name")} — ${t("required")}`, "danger"); }
        const arr = store.get("groups").slice(), i = arr.findIndex((x) => x.id === d.id);
        if (i >= 0) arr[i] = d; else arr.push(d);
        store.set("groups", arr); c();
      } }],
    });
    setTimeout(() => nameI.focus(), 30);
  }
}
