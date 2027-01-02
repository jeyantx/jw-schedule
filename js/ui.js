// ============================================================================
// UI TOOLKIT — DOM builder, inline SVG icons (no CDN), toast, modal, drawer,
// confirm, and a searchable combobox. Everything self-contained.
// ============================================================================

import { t } from "./i18n.js";

/* ---- DOM builder -------------------------------------------------------- */
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === "class") node.className = v;
    else if (k === "html") node.innerHTML = v;
    else if (k === "text") node.textContent = v;
    else if (k === "dataset") Object.assign(node.dataset, v);
    else if (k === "style" && typeof v === "object") Object.assign(node.style, v);
    else if (k.startsWith("on") && typeof v === "function") node.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k in node && k !== "list") { try { node[k] = v; } catch { node.setAttribute(k, v); } }
    else node.setAttribute(k, v);
  }
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false) continue;
    node.append(c.nodeType ? c : document.createTextNode(String(c)));
  }
  return node;
}
export const clear = (n) => { while (n.firstChild) n.removeChild(n.firstChild); return n; };
export const mount = (parent, ...nodes) => { clear(parent); parent.append(...nodes.flat(Infinity).filter(Boolean)); return parent; };

/* ---- Icons (feather-style, MIT) ---------------------------------------- */
const PATHS = {
  menu: "M3 12h18M3 6h18M3 18h18",
  x: "M18 6 6 18M6 6l12 12",
  plus: "M12 5v14M5 12h14",
  pencil: "M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z",
  trash: "M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6",
  chevronLeft: "M15 18l-6-6 6-6", chevronRight: "M9 18l6-6-6-6",
  chevronDown: "M6 9l6 6 6-6", check: "M20 6 9 17l-5-5",
  download: "M12 3v12M7 10l5 5 5-5M5 21h14",
  share: "M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8M16 6l-4-4-4 4M12 2v13",
  palette: "M12 22a10 10 0 1 1 10-10c0 1.7-1.3 3-3 3h-2a2 2 0 0 0-2 2c0 .6.2 1 .6 1.4.4.4.6.9.6 1.4 0 1.2-1 2.2-2.2 2.2zM7.5 11a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM11 7.5a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM15.5 8a1 1 0 1 0 0-2 1 1 0 0 0 0 2z",
  printer: "M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M6 14h12v8H6z",
  users: "M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75",
  user: "M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8",
  userCheck: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M11 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M16 11l2 2 4-4",
  calendar: "M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z",
  undo: "M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11", redo: "M15 14l5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13",
  clock: "M12 7.5V12l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z",
  more: "M12 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM19 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM5 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2z",
  auto: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 2v20M12 7h7M12 12h10M12 17h7",
  wand: "M15 4V2M15 16v-2M8 9h2M20 9h2M17.8 11.8 19 13M17.8 6.2 19 5M12.2 6.2 11 5M3 21l9-9",
  checklist: "M10 6h11M10 12h11M10 18h11M3 6l1.5 1.5L7 5M3 12l1.5 1.5L7 11M3 18l1.5 1.5L7 17",
  tree: "M9 3h6v5H9zM3 16h6v5H3zM15 16h6v5h-6zM12 8v4M6 16v-4h12v4",
  external: "M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14 21 3",
  grid: "M3 3h8v8H3zM13 3h8v8h-8zM13 13h8v8h-8zM3 13h8v8H3z",
  volume: "M11 5 6 9H2v6h4l5 4V5zM19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07",
  broom: "M20 4 12.5 11.5M9 10l5 5M8 11c-3 1-5 4-5 9 5 0 8-2 9-5zM6.500 20l1.500-3",
  briefcase: "M20 7H4a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2zM16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16",
  door: "M5 21V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16M2 21h20M15 12h.01",
  shield: "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z",
  settings: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z",
  gem: "M6 3h12l4 6-10 12L2 9l4-6zM2 9h20M12 3 8 9l4 12 4-12-4-6",
  sprout: "M7 20h10M12 20v-8M12 12C12 8 9 6 4 6c0 5 3 6 8 6zM12 12c0-3 2-5 6-5 0 4-2 5-6 5z",
  flame: "M12 2s5 4 5 9a5 5 0 0 1-10 0c0-2 1-3 1-3s3 1 4-6z",
  search: "M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.35-4.35",
  lock: "M5 11h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2zM8 11V7a4 4 0 0 1 8 0v4",
  sun: "M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4",
  moon: "M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z",
  globe: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM2 12h20M12 2a15 15 0 0 1 0 20 15 15 0 0 1 0-20z",
  logout: "M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9",
  layout: "M3 3h18v18H3zM3 9h18M9 21V9",
  alert: "M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z",
  clock: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v6l4 2",
  copy: "M9 9h11a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2zM5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1",
  flag: "M5 21V4M5 4h13l-3 4.5 3 4.5H5",
  image: "M3 5h18v14H3zM8.5 11a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3M21 16l-5-5L7 19",
};
export function icon(name, size = 20) {
  const p = PATHS[name] || PATHS.grid;
  const svg = `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${
    p.split("M").filter(Boolean).map((seg) => `<path d="M${seg}"/>`).join("")
  }</svg>`;
  const span = document.createElement("i");
  span.style.display = "inline-flex";
  span.innerHTML = svg;
  return span;
}

/* ---- Toast -------------------------------------------------------------- */
// Returns a handle: .update(msg,type) swaps content in place (re-arming the
// auto-dismiss unless {persist:true}); .dismiss() closes now. Pass
// {persist:true} to keep it visible until the caller updates/dismisses it —
// used by long backend exports so the spinner doesn't vanish mid-request.
// {action:{label,onClick}} adds a button (e.g. Undo) and keeps it up longer.
export function toast(message, type = "", { persist = false, action = null } = {}) {
  let host = document.getElementById("toasts");
  if (!host) { host = el("div", { id: "toasts" }); document.body.append(host); }
  const node = el("div", { class: `toast ${type}`, role: "status" }, message,
    action ? el("button", { class: "toast-act", type: "button", onClick: () => { dismiss(); action.onClick(); } }, action.label) : null);
  if (action && withAction) { withAction.dismiss(); withAction.node.remove(); }          // one way back at a time
  host.append(node);
  let timer = null, gone = false;
  const dismiss = () => {
    if (gone) return; gone = true; if (timer) clearTimeout(timer);
    node.style.transition = "opacity .3s, transform .3s"; node.style.opacity = "0"; node.style.transform = "translateY(8px)";
    setTimeout(() => node.remove(), 300);
  };
  const arm = () => { timer = setTimeout(dismiss, action ? 7000 : 2600); };
  if (!persist) arm();
  const handle = {
    node,
    update(msg, ty = "", { persist: keep = false } = {}) {
      if (gone) return this;
      node.className = `toast ${ty}`;
      node.replaceChildren(msg && msg.nodeType ? msg : document.createTextNode(String(msg)));
      if (timer) clearTimeout(timer);
      if (!keep) arm();
      return this;
    },
    dismiss,
  };
  if (action) withAction = handle;
  return handle;
}
let withAction = null;

/* ---- Overlay-based modal / drawer -------------------------------------- */
function overlayHost() {
  let h = document.getElementById("overlays");
  if (!h) { h = el("div", { id: "overlays" }); document.body.append(h); }
  return h;
}
// onClose (optional) fires exactly once, however the layer went away — action
// button, ✕, backdrop click or Escape. Lets a caller treat dismissal as cancel.
// The Wording screen draws pop-ups as pictures: whatever fn opens is handed back
// instead of being shown.
let grabbed = null;
export function grabLayers(fn) {
  const was = grabbed, got = grabbed = [];
  try { fn(); } finally { grabbed = was; }
  return got;
}
function openLayer(buildInner, onClose) {
  if (grabbed) { const inner = buildInner(() => {}); grabbed.push(inner); return { close() {}, inner }; }
  const host = overlayHost();
  const overlay = el("div", { class: "overlay" });
  const opener = document.activeElement;
  let closed = false, typed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    layer.remove(); document.removeEventListener("keydown", onKey);
    if (onClose) onClose();
    if (opener && opener.isConnected && opener.focus) opener.focus({ preventScroll: true });
  };
  const top = () => host.lastElementChild === layer;
  const onKey = (e) => {
    if (!top()) return;                                  // only the front layer answers the keyboard
    if (e.key === "Escape" && !document.querySelector(".menu-pop")) return close();
    if (e.key === "Tab") {                               // keep Tab inside the dialog
      const f = [...inner.querySelectorAll("button, input, select, textarea, a[href], [tabindex='0']")].filter((n) => !n.disabled && n.offsetParent);
      if (!f.length) return;
      const edge = e.shiftKey ? f[0] : f[f.length - 1];
      if (document.activeElement === edge || !inner.contains(document.activeElement)) { e.preventDefault(); (e.shiftKey ? f[f.length - 1] : f[0]).focus(); }
    }
  };
  // A stray click outside must not throw away a half-filled form.
  overlay.addEventListener("click", () => {
    if (!typed) return close();
    inner.classList.remove("nudge"); void inner.offsetWidth; inner.classList.add("nudge");
  });
  const inner = buildInner(close);
  inner.addEventListener("input", () => { typed = true; });
  inner.addEventListener("change", () => { typed = true; });
  const layer = el("div", {}, overlay, inner);
  host.append(layer);
  if (!inner.contains(document.activeElement)) inner.focus({ preventScroll: true });
  document.addEventListener("keydown", onKey);
  return { close, inner };
}

export function modal({ title, body, actions = [], size, onClose }) {
  return openLayer((close) => {
    const foot = actions.length
      ? el("div", { class: "modal-foot" }, actions.map((a) =>
          el("button", { class: `btn ${a.class || ""} ${a.start ? "start" : ""}`, type: "button", onClick: () => a.onClick ? a.onClick(close) : close() }, a.label)))
      : null;
    const m = el("div", { class: "modal", role: "dialog", "aria-modal": "true", "aria-label": title || "", tabIndex: -1, style: size === "lg" ? { width: "min(760px, calc(100vw - 32px))" } : {} },
      el("div", { class: "modal-head" }, el("h3", {}, title || ""), el("button", { class: "btn btn-icon btn-ghost btn-sm", onClick: close, "aria-label": t("close") }, icon("x", 18))),
      el("div", { class: "modal-body" }, body),
      foot,
    );
    m.addEventListener("click", (e) => e.stopPropagation());
    // Enter in a plain field presses the main button, as people expect of a form.
    m.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" || e.defaultPrevented || e.isComposing || !e.target.matches("input.input:not(.combo input)")) return;
      const go = foot && foot.querySelector(".btn-primary");
      if (go) { e.preventDefault(); go.click(); }
    });
    return m;
  }, onClose);
}

export function drawer({ title, body, action, wide = false }) {
  return openLayer((close) => {
    const d = el("div", { class: `drawer ${wide ? "wide" : ""}`, role: "dialog", "aria-modal": "true", "aria-label": title || "", tabIndex: -1 },
      el("div", { class: "drawer-head" }, el("h3", { class: "grow" }, title || ""),
        action ? el("button", { class: "btn btn-sm", type: "button", onClick: () => { close(); action.onClick(); } }, icon(action.icon, 15), action.label) : null,
        el("button", { class: "btn btn-icon btn-ghost btn-sm", onClick: close, "aria-label": t("close") }, icon("x", 18))),
      el("div", { class: "drawer-body" }, body),
    );
    d.addEventListener("click", (e) => e.stopPropagation());
    return d;
  });
}

// `confirm` names the action on the button ("Delete", "Import"…). Dismissing
// with ✕ / backdrop / Escape answers "no".
export function confirmDialog(message, { danger = true, confirm = t("delete") } = {}) {
  return new Promise((resolve) => {
    modal({
      title: t("pleaseConfirm"), body: el("p", { style: { fontSize: "var(--fs-md)" } }, message),
      actions: [
        { label: t("cancel"), onClick: (c) => c() },
        { label: confirm, class: danger ? "btn-danger" : "btn-primary", onClick: (c) => { resolve(true); c(); } },
      ],
      onClose: () => resolve(false),   // no-op when already answered
    });
  });
}

/* ---- Dropdown menu anchored to a button --------------------------------- */
// items: [{ label, icon, onClick, danger, disabled, checked } | { heading } | "-" | null]
// `checked` (true/false) shows a tick column instead of an icon.
export function menu(anchor, items) {
  if (!grabbed) document.querySelector(".menu-pop")?._close();
  const pop = el("div", { class: "menu-pop", role: "menu" }, items.filter(Boolean).map((it) => it === "-"
    ? el("div", { class: "menu-sep" })
    : it.heading ? el("div", { class: "menu-head" }, it.heading)
    : el("button", { class: `menu-item ${it.danger ? "danger" : ""}`, type: "button", role: "menuitem", disabled: !!it.disabled,
        onClick: () => { close(); it.onClick(); } }, icon(it.icon, 16), el("span", { class: "grow" }, it.label), it.checked ? icon("check", 16) : null)));
  const close = () => {
    pop.remove(); document.removeEventListener("pointerdown", away, true); document.removeEventListener("keydown", key);
    window.removeEventListener("resize", close); window.removeEventListener("scroll", close, true);
    anchor.setAttribute("aria-expanded", "false");
  };
  const away = (e) => { if (!pop.contains(e.target)) { close(); if (anchor.contains(e.target)) { e.stopPropagation(); anchor.addEventListener("click", swallow, { capture: true, once: true }); } } };
  const swallow = (e) => { e.stopPropagation(); e.preventDefault(); };
  const key = (e) => {
    const btns = [...pop.querySelectorAll(".menu-item:not(:disabled)")], i = btns.indexOf(document.activeElement);
    if (e.key === "Escape") { close(); anchor.focus(); }
    else if (e.key === "ArrowDown") { e.preventDefault(); btns[(i + 1) % btns.length]?.focus(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); btns[(i - 1 + btns.length) % btns.length]?.focus(); }
  };
  if (grabbed) { grabbed.push(pop); return; }
  pop._close = close;
  document.body.append(pop);
  const r = anchor.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight;
  pop.style.left = `${Math.max(8, Math.min(r.right - w, window.innerWidth - w - 8))}px`;
  pop.style.top = `${r.bottom + 6 + h > window.innerHeight ? Math.max(8, r.top - h - 6) : r.bottom + 6}px`;
  anchor.setAttribute("aria-haspopup", "menu"); anchor.setAttribute("aria-expanded", "true");
  document.addEventListener("pointerdown", away, true); document.addEventListener("keydown", key);
  window.addEventListener("resize", close); window.addEventListener("scroll", close, true);
  pop.querySelector(".menu-item:not(:disabled)")?.focus({ preventScroll: true });
}

/* ---- Searchable combobox (assignee picker) ----------------------------- */
// options: [{value, label, meta, warn, alt, extra}]. `warn` colours the meta; `alt` is also searched (the name in
// the other language); `heads` ({ free, busy } = [label, right]) parts the list by
// `warn`, as long as nothing is typed; `extra` options only appear once the user types, or when
// there is nothing else to offer. Emits onSelect(value|null). `allowFree`
// lets the user type an arbitrary value (e.g. visiting speaker names).
// The menu is appended to <body> with position:fixed while open, so no
// ancestor scroller (.clm-scroll, .tbl-wrap, .modal, .content) can clip it;
// it flips above the input when the viewport bottom is too close.
// With allowFree the typed text is offered as an explicit `Use "…"` row; it is
// also taken on blur unless freeOnBlur:false (inline editors, where clicking
// away must never turn a half-typed name into text). onCancel fires when the
// field is left without choosing anything.
export function combo({ options, value, placeholder = "", allowFree = false, freeOnBlur = true, autofocus = false, clearLabel, heads, onSelect, onCancel }) {
  const input = el("input", { class: "input", placeholder, value: labelFor(value) || "", autocomplete: "off" });
  const menu = el("div", { class: "combo-menu", style: { display: "none" } });
  const wrap = el("div", { class: "combo" }, input);
  let hi = -1, filtered = options;

  function labelFor(v) { const o = options.find((x) => x.value === v); return o ? o.label : (allowFree ? v : ""); }
  function render(q = "") {
    const ql = q.trim().toLowerCase();
    const main = options.filter((o) => !o.extra);
    filtered = ql ? options.filter((o) => `${o.label} ${o.alt || ""}`.toLowerCase().includes(ql)) : main.length ? main : options;
    hi = -1;
    menu.replaceChildren();
    if (value && !ql) menu.append(el("div", { class: "combo-opt clear", onmousedown: (e) => { e.preventDefault(); pick(null); } }, icon("x", 14), clearLabel || t("clear")));
    filtered.slice(0, 80).forEach((o, i) => {
      const head = heads && !ql && (!i || !!o.warn !== !!filtered[i - 1].warn) && heads[o.warn ? "busy" : "free"];
      if (head) menu.append(el("div", { class: "combo-head" }, el("span", {}, head[0]), el("span", {}, head[1] || "")));
      menu.append(el("div", { class: `combo-opt ${o.value === value ? "cur" : ""}`, dataset: { i }, onmousedown: (e) => { e.preventDefault(); pick(o.value); } },
        el("span", {}, o.label), o.meta ? el("span", { class: `g ${o.warn ? "warn" : ""}`, title: o.warn ? null : `${t("lastAssigned")} · ${t("count")}` }, o.meta) : null));
    });
    const free = q.trim();
    if (allowFree && free && !options.some((o) => o.label === free)) menu.append(el("div", { class: "combo-opt", onmousedown: (e) => { e.preventDefault(); pick(free); } },
      el("span", { class: "ta" }, `“${free}” — ${t("useText")}`)));
    else if (!filtered.length) menu.append(el("div", { class: "combo-none muted" }, t("noMatches")));
  }
  function place() {
    if (!input.isConnected) return closeMenu();
    const r = input.getBoundingClientRect();
    const below = window.innerHeight - r.bottom - 8, above = r.top - 8;
    const need = Math.min(menu.scrollHeight, 260);
    const up = below < need && above > below; // flip up when the bottom is tight
    menu.style.maxHeight = `${Math.min(260, Math.max(80, up ? above : below))}px`;
    const w = Math.min(Math.max(r.width, 270), window.innerWidth - 16);   // names + history on one line
    menu.style.width = `${w}px`;
    menu.style.left = `${Math.max(8, Math.min(r.left, window.innerWidth - w - 8))}px`;
    menu.style.top = up ? "auto" : `${r.bottom + 4}px`;
    menu.style.bottom = up ? `${window.innerHeight - r.top + 4}px` : "auto";
  }
  function show() {
    if (!menu.isConnected) document.body.append(menu);
    menu.style.display = "block"; place();
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
  }
  function open() { render(input.value === labelFor(value) ? "" : input.value); show(); }
  function closeMenu() {
    menu.style.display = "none"; menu.remove();
    window.removeEventListener("scroll", place, true);
    window.removeEventListener("resize", place);
  }
  let picked = false, left = false;
  function pick(v) { picked = true; value = v; input.value = labelFor(v) || ""; closeMenu(); onSelect && onSelect(v); setTimeout(() => { picked = false; }, 0); }

  // Select the current name so typing searches straight away instead of appending.
  input.addEventListener("focus", () => { open(); input.select(); });
  input.addEventListener("input", () => { render(input.value); show(); });
  // Runs synchronously so a Save button clicked straight after typing sees the value.
  const leave = () => {
    closeMenu();
    if (picked || left) return;
    const typed = input.value.trim();
    if (allowFree && freeOnBlur && typed && typed !== value && !options.some((o) => o.label === typed)) { value = typed; onSelect && onSelect(value); return; }
    input.value = labelFor(value) || "";
    if (onCancel) { left = true; onCancel(); }
  };
  input.addEventListener("blur", leave);
  input.addEventListener("keydown", (e) => {
    const opts = [...menu.querySelectorAll(".combo-opt")];
    if (e.key === "ArrowDown") { e.preventDefault(); hi = Math.min(hi + 1, opts.length - 1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); hi = Math.max(hi - 1, 0); }
    else if (e.key === "Enter") { e.preventDefault(); if (opts[hi]) opts[hi].dispatchEvent(new MouseEvent("mousedown")); else if (opts.length === 1 && input.value.trim() && !opts[0].classList.contains("clear")) opts[0].dispatchEvent(new MouseEvent("mousedown")); else input.blur(); return; }
    else if (e.key === "Escape") { e.stopPropagation(); input.value = labelFor(value) || ""; input.blur(); leave(); return; }
    opts.forEach((o, i) => { o.classList.toggle("hi", i === hi); if (i === hi) o.scrollIntoView({ block: "nearest" }); });
  });
  if (autofocus) setTimeout(() => input.focus({ preventScroll: true }), 0);
  return wrap;
}


/* ---- Segmented control -------------------------------------------------- */
// options: [[value, label, hint?]]. One pressed at a time.
export function seg(options, value, onPick, { label = "", disabled = false } = {}) {
  return el("div", { class: "seg", role: "group", "aria-label": label }, options.map(([v, text, hint]) =>
    el("button", { type: "button", disabled, title: hint || null, "aria-pressed": String(v === value),
      onClick: () => { if (v !== value) onPick(v); } }, text)));
}

/* ---- Screen toolbar ----------------------------------------------------- */
// The screen's name lives in the top bar; this row carries a short status on
// the left and the actions on the right.
export function toolbar(left, ...actions) {
  return el("div", { class: "toolbar" }, el("div", { class: "toolbar-l" }, left), el("div", { class: "toolbar-r" }, actions));
}
export const field = (label, node, hint) => el("div", { class: "field" }, el("label", {}, label), node, hint ? el("p", { class: "hint" }, hint) : null);

// Removal is immediate everywhere, with a way back.
// `undoing.on` tells the history of changes that this is a way back, not a new change.
// `at` is when such a message last appeared.
export const undoing = { on: false, at: 0 };
export function undoToast(message, undo, type = "") {
  undoing.at = Date.now();
  return toast(message, type, { action: { label: t("undo"), onClick: () => { undoing.on = true; try { undo(); } finally { undoing.on = false; } } } });
}
