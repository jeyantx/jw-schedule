// ============================================================================
// APP SHELL — boot, auth gate, congregation gate, sidebar/topbar, routing.
// ============================================================================
import { store } from "./store.js";
import { onSessionEnded } from "./api.js";
import { S, shiftMonth, monthName } from "./state.js";
import { t, getLang, getStoredLang, setLang, customWord } from "./i18n.js";
import { el, mount, icon, menu, seg, grabLayers } from "./ui.js";
import { tile, kindColor } from "./features/kinds.js";
import { logo } from "./features/logo.js";
import { congLabel } from "./features/boards.js";
import { Router } from "./router.js";

import { renderLogin, renderCongPicker } from "./views/auth.js";
import { renderDashboard, monthItems } from "./views/dashboard.js";
import { renderClm } from "./views/clm.js";
import { renderPublishers } from "./views/publishers.js";
import { renderGroups } from "./views/groups.js";
import { renderAccess } from "./views/access.js";
import { renderSettings } from "./views/settings.js";
import { renderTexts } from "./views/texts.js";
import { makeRoster } from "./views/roster.js";
import { renderWeekend } from "./views/weekend.js";
import { renderPortions } from "./views/portions.js";
import { undoTools } from "./views/changes.js";
import { history } from "./features/history.js";
import { AREAS } from "./config.js";

const root = document.getElementById("app");

/* ---- theme -------------------------------------------------------------- */
// Three modes: light, dark, auto. "auto" follows the OS preference and
// re-applies live. New users default to "auto". The applied mechanism is the
// existing one: an explicit data-theme="light|dark" on <html> (tokens.css keys
// off it), resolved from the mode here so "auto" stays in sync with the system.
const THEME_MODES = ["light", "dark", "auto"];
const themeMode = () => localStorage.getItem("jw_theme") || "auto";
function applyTheme() {
  const mode = themeMode();
  const dark = mode === "dark" || (mode === "auto" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
}
function initTheme() {
  applyTheme();
  // Live-follow the OS while in "auto".
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
    if (themeMode() === "auto") applyTheme();
  });
}
function setTheme(mode) {
  localStorage.setItem("jw_theme", mode);
  applyTheme();
  themeBtnEl?.replaceChildren(icon(THEME_ICON[mode], 18));
  if (router.current() === "settings") S.refresh();
}
const THEME_ICON = { light: "sun", dark: "moon", auto: "auto" };
const themeItems = () => {
  const ta = getLang() === "ta", names = ta ? ["வெளிச்சம்", "இருள்", "சாதனத்தைப் பின்பற்று"] : ["Light", "Dark", "Match device"];
  return THEME_MODES.map((m, i) => ({ label: names[i], icon: THEME_ICON[m], checked: themeMode() === m, onClick: () => setTheme(m) }));
};
let themeBtnEl = null;

/* ---- nav definition ----------------------------------------------------- */
const NAV = [
  { items: [{ name: "dashboard", kind: null }] },
  { group: "schedules", items: ["clm", "weekend", "av", "cleaning", "fsm", "attendant"].map((k) => ({ name: k, kind: k })) },
  { group: "people", items: [{ name: "publishers", kind: "publishers" }, { name: "groups", kind: "groups" }, { name: "portions", kind: null }] },
  { group: "admin", items: [{ name: "access", kind: null, adminOnly: true }, { name: "texts", kind: null, adminOnly: true }, { name: "settings", kind: null }] },
];
const canOpen = (it) => !(it.adminOnly && !store.isAdmin()) && !(it.kind && !store.canViewKind(it.kind));
const navItems = () => NAV.flatMap((s) => s.items);

/* ---- routes ------------------------------------------------------------- */
const ROUTES = {
  dashboard: renderDashboard,
  clm: renderClm,
  weekend: renderWeekend,
  av: makeRoster("av"),
  cleaning: makeRoster("cleaning"),
  fsm: makeRoster("fsm"),
  attendant: makeRoster("attendant"),
  publishers: renderPublishers,
  groups: renderGroups,
  portions: renderPortions,
  access: renderAccess,
  texts: renderTexts,
  settings: renderSettings,
};
const router = new Router(ROUTES, "dashboard");

/* ---- boot --------------------------------------------------------------- */
initTheme();
// Reflect the active UI language on <html lang> so :lang(ta) + the
// html[lang="ta"] token overrides (slightly smaller scale for Tamil) apply.
// Language switch calls location.reload(), so setting this once at boot covers
// both initial load and post-switch.
document.documentElement.lang = getLang();
// boot() is invoked at the END of this module: it synchronously reaches
// loadingScreen(), which assigns the `let bootStatusEl` declared further down —
// calling it here would hit the temporal dead zone and silently break boot.

async function boot() {
  registerServiceWorker();
  onSessionEnded(askToSignIn);
  if (!store.signedIn) return askToSignIn();
  await afterAuth();
}
// Also reached mid-use, when the server stops accepting the pass: nothing typed
// into the schedules is lost (see store.endSession).
let asking = false;
function askToSignIn() {
  if (asking) return; asking = true;
  const again = !!store.email;
  store.endSession();
  document.getElementById("overlays")?.replaceChildren();
  document.querySelectorAll(".menu-pop, .combo-menu, .part-pop").forEach((n) => n.remove());
  mount(root, renderLogin(onAuthed, { again }));
}
function onAuthed() {
  asking = false;
  if (els.shell) return location.reload();   // the app was already open: start it afresh
  afterAuth();
}

// Network-first service worker (sw.js) for offline code-asset support + daily
// cache invalidation. Registered with a RELATIVE path so the GitHub Pages
// subpath scopes it correctly. Never let a SW error break boot.
function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  try { navigator.serviceWorker.register("sw.js").catch(() => {}); } catch (e) { /* ignore */ }
}

async function afterAuth() {
  mount(root, loadingScreen());
  let failed = false;
  try {
    await store.loadMemberships();
  } catch (e) {
    if (e.status === 401) return askToSignIn();
    console.error(e); failed = true;
  }
  // "No congregations" only when the server really said so — during an outage the
  // same screen would invite someone to create a duplicate congregation.
  if (!store.memberships.length) return mount(root, failed ? serverDownScreen() : renderCongPicker(afterAuth));
  setBootStatus(bootMsg("cong"));
  const last = localStorage.getItem("jw_cong");
  const pick = store.memberships.find((m) => String(m.congregation.id) === last) || store.memberships[0];
  setBootStatus(bootMsg("schedules"));
  await store.selectCongregation(pick.congregation.id);
  if (!store.signedIn) return;   // the pass was refused on the way: the sign-in screen is up
  renderShell();
}

/* ---- branded loading screen with live boot status ----------------------- */
let bootStatusEl = null;
function setBootStatus(msg) { if (bootStatusEl) bootStatusEl.textContent = msg; }
function bootMsg(stage) {
  const ta = getLang() === "ta"; // getLang() already maps "mixed" → English chrome
  const M = {
    signin: ta ? "உள்நுழைகிறது…" : "Signing in…",
    cong: ta ? "சபை ஏற்றுகிறது…" : "Loading congregation…",
    schedules: ta ? "அட்டவணைகள் ஏற்றுகிறது…" : "Loading schedules…",
  };
  return M[stage] || "";
}
function loadingScreen() {
  bootStatusEl = el("span", {}, bootMsg("signin"));
  return el("div", { class: "center", style: { height: "100dvh" } },
    el("div", { style: { display: "flex", flexDirection: "column", alignItems: "center", gap: "14px", textAlign: "center" } },
      logo(60),
      el("div", { style: { fontWeight: 800, fontSize: "var(--fs-lg)" } }, t("app")),
      el("div", { class: "row", style: { gap: "9px", color: "var(--text-3)", fontSize: "var(--fs-sm)" } },
        el("span", { class: "spinner" }), bootStatusEl)));
}

function serverDownScreen() {
  return el("div", { class: "auth-wrap" }, el("div", { class: "auth-card" },
    logo(56),
    el("h1", {}, t("serverDown")), el("p", { class: "hint" }, t("serverDownHint")),
    el("button", { class: "btn btn-primary", style: { width: "100%", marginTop: "18px" }, onClick: () => afterAuth() }, t("retry")),
    el("button", { class: "btn", style: { width: "100%", marginTop: "8px" }, onClick: () => { store.signOut(); location.reload(); } }, t("signOut"))));
}

/* ---- shell -------------------------------------------------------------- */
let els = {};
function renderShell() {
  const sidebar = el("aside", { class: "sidebar", id: "sidebar" });
  const scrim = el("div", { class: "overlay scrim", style: { display: "none", zIndex: 65 }, onClick: () => toggleSidebar(false) });
  const content = el("main", { class: "content", id: "content" });
  const tabs = el("nav", { class: "tabbar", "aria-label": t("more") });
  els = { sidebar, content, scrim, tabs };
  // undo and redo for everyone who can change something
  const edits = [...AREAS, "meta"].some((k) => store.canEditKind(k));
  if (edits) history.start();
  els.edits = edits;
  const topbar = buildTopbar();
  const shell = el("div", { class: `shell ${localStorage.getItem("jw_rail") === "1" ? "rail" : ""}` }, sidebar, el("div", { class: "main" }, topbar, content, tabs));
  els.shell = shell;
  mount(root, shell, scrim);
  buildSidebar(); buildTabs();

  S.go = (name) => router.go(name); S.route = () => router.current();
  S.refresh = () => renderView(router.current());
  // the shell's own pieces, for the pictures on the Wording screen
  S.drawMenu = () => el("aside", { class: "sidebar" }, sidebarNodes());
  S.drawUserMenu = () => grabLayers(() => openUserMenu(el("button")))[0];
  S.drawServerDown = serverDownScreen;
  let wording = JSON.stringify((store.get("meta") || {}).texts || {});
  store.subscribe(() => {
    const now = JSON.stringify((store.get("meta") || {}).texts || {});
    if (now !== wording) { wording = now; buildSidebar(); buildTabs(); }      // the menu's own words may have changed
    if (S.keepView && S.keepView()) return dressShell(router.current());      // the Wording screen brings itself up to date
    renderView(router.current());
  });
  store.onSync(updateSync);

  router.onChange((name) => { renderView(name); toggleSidebar(false); });
  router.start();
  updateSync(store.sync);
  // "/" jumps to the search box on screens that have one
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && els.sidebar.classList.contains("open")) toggleSidebar(false);
    if (e.key !== "/" || e.target.matches("input, textarea, select") || document.querySelector(".modal, .drawer")) return;
    const q = els.content.querySelector("input.search"); if (q) { e.preventDefault(); q.focus(); }
  });
}

const buildSidebar = () => mount(els.sidebar, sidebarNodes());
function sidebarNodes() {
  const nav = el("nav", { class: "side-nav", "aria-label": t("schedules") });
  NAV.forEach((section) => {
    const items = section.items.filter(canOpen);
    if (!items.length) return;
    if (section.group) nav.append(el("h2", { class: "side-group" }, el("span", {}, t(section.group))));
    items.forEach((it) => {
      const a = el("a", { class: "nav-item", href: `#/${it.name}`, title: t(it.name), dataset: { route: it.name } },
        tile(it.name, 28), el("span", { class: "nav-t" }, t(it.name)), el("span", { class: "nav-n" }));
      a.style.setProperty("--k", kindColor(it.name));
      nav.append(a);
    });
  });
  const many = store.memberships.length > 1 || store.isOwner();
  const cong = el("button", { class: "side-brand", type: "button", title: congLabel(getLang()), onClick: () => openCongMenu(cong), disabled: !many },
    logo(36),
    el("span", { class: "side-name" }, el("b", { class: "ta" }, congLabel(getLang())), el("small", {}, t("tagline"))), many ? icon("chevronDown", 16) : null);
  const railBtn = el("button", { class: "side-rail", type: "button", onClick: () => {
    const on = els.shell.classList.toggle("rail"); localStorage.setItem("jw_rail", on ? "1" : "0"); label(); } });
  const label = () => { const on = els.shell.classList.contains("rail"); railBtn.title = t(on ? "expand" : "collapse"); railBtn.replaceChildren(icon(on ? "chevronRight" : "chevronLeft", 18), el("span", {}, t("collapse"))); };
  label();
  return [cong, nav, railBtn, el("div", { class: "side-foot" }, langSwitch())];
}

// Phones: the four screens people open most, and everything else behind "More".
function buildTabs() {
  const short = getLang() === "ta" ? { clm: "வார நடு", weekend: "வார இறுதி", fsm: "ஊழியம்" } : { clm: "Midweek", weekend: "Weekend", av: "A/V", fsm: "Service" };
  const pick = ["dashboard", "clm", "weekend", "av", "fsm", "publishers"].map((n) => navItems().find((i) => i.name === n)).filter(canOpen).slice(0, 4);
  mount(els.tabs, pick.map((it) => { const a = el("a", { href: `#/${it.name}`, dataset: { route: it.name } }, tile(it.name, 28), el("span", {}, customWord(`t.${it.name}`, getLang()) || short[it.name] || t(it.name))); return a; }),
    el("button", { type: "button", "aria-controls": "sidebar", onClick: () => toggleSidebar() }, tile("more", 28), el("span", {}, t("more"))));
}

// Tamil / English / Mixed (English app, Tamil schedules).
function langSwitch() {
  const mixedHint = getLang() === "ta" ? "ஆங்கில ஆப் · தமிழ் அட்டவணை" : "English app, Tamil schedules";
  return seg([["ta", "தமிழ்"], ["en", "English"], ["mixed", "Mixed", mixedHint]], getStoredLang(), (v) => { setLang(v); location.reload(); }, { label: t("language") });
}

// Screens that follow the month picker; it is hidden elsewhere.
const MONTHLY = new Set(["dashboard", "clm", "weekend", "av", "cleaning", "fsm", "attendant"]);

function buildTopbar() {
  const ta = getLang() === "ta";
  const step = (n, ic, label) => el("button", { class: "btn btn-icon btn-ghost", type: "button", onClick: () => shiftMonth(n), title: label, "aria-label": label }, icon(ic, 18));
  const now = () => { const n = new Date(); shiftMonth((n.getFullYear() - S.month.getFullYear()) * 12 + n.getMonth() - S.month.getMonth()); };
  els.monthNav = el("div", { class: "month-nav" },
    step(-1, "chevronLeft", ta ? "முந்தைய மாதம்" : "Previous month"),
    els.month = el("button", { class: "label", type: "button", title: ta ? "இந்த மாதத்திற்குச் செல்" : "Go to this month", onClick: now }),
    step(1, "chevronRight", ta ? "அடுத்த மாதம்" : "Next month"));
  els.title = el("div", { class: "title" });
  els.sync = el("div", { class: "sync", role: "status" });
  themeBtnEl = el("button", { class: "btn btn-icon btn-ghost theme-btn", type: "button", title: t("theme"), "aria-label": t("theme"), onClick: () => menu(themeBtnEl, themeItems()) }, icon(THEME_ICON[themeMode()] || "auto", 18));
  const user = el("button", { class: "avatar", type: "button", title: store.email, "aria-label": store.email, onClick: () => openUserMenu(user) }, (store.email || "?")[0].toUpperCase());
  return el("header", { class: "topbar" }, els.title, els.monthNav, els.sync, els.edits ? undoTools() : null, langSwitch(), themeBtnEl, user);
}

function updateSync(state) {
  if (!els.sync) return;
  els.sync.className = `sync ${state}`;
  els.sync.replaceChildren(el("i"), el("span", {}, state === "saving" ? t("saving") : state === "offline" ? t("offline") : state === "error" ? t("unsaved") : t("saved")));
  const ta = getLang() === "ta";
  els.sync.title = state === "offline" || state === "error"
    ? (ta ? "மாற்றங்கள் இந்தச் சாதனத்தில் பாதுகாப்பாக உள்ளன; சேவையகம் கிடைத்ததும் அனுப்பப்படும்." : "Changes are kept on this device and sent when the server answers.") : "";
}

function toggleSidebar(force) {
  const open = force != null ? force : !els.sidebar.classList.contains("open");
  els.sidebar.classList.toggle("open", open);
  els.scrim.style.display = open ? "block" : "none";
}

// Title, month and nav state for the screen on show.
function dressShell(name) {
  els.shell.style.setProperty("--k", kindColor(name));
  els.title.replaceChildren(tile(name, 30), el("h1", {}, t(name)));
  document.title = `${t(name)} · ${congLabel(getLang())}`;
  els.month.textContent = monthName(S.month, getLang());
  els.monthNav.hidden = !MONTHLY.has(name);
  document.querySelectorAll("[data-route]").forEach((n) => {
    const on = n.dataset.route === name, k = kindColor(n.dataset.route);   // colours follow the sheet theme at once
    n.style.setProperty("--k", k); n.querySelector(".tile").style.setProperty("--k", k);
    n.classList.toggle("active", on);
    if (on) n.setAttribute("aria-current", "page"); else n.removeAttribute("aria-current");
  });
  // Meeting dates of the month that still need something, for the people who fill them in.
  els.sidebar.querySelectorAll(".nav-item").forEach((n) => {
    const kind = n.dataset.route, out = n.querySelector(".nav-n");
    if (!MONTHLY.has(kind) || kind === "dashboard" || !store.canEditKind(kind)) return;
    const open = monthItems(kind, S.month).filter((i) => i.state !== "done");
    out.textContent = open.length || "";
    out.title = open.length ? (getLang() === "ta" ? `${monthName(S.month, "ta")}: ${open.length} தேதிகள் காலி` : `${monthName(S.month, "en")}: ${open.length} dates to fill`) : "";
  });
  const name2 = els.sidebar.querySelector(".side-name b"); if (name2) name2.textContent = congLabel(getLang());
}

const SCROLLERS = ".content, .clm-scroll, .tbl-wrap, .map-scroll, .board"; // app scroll regions
let lastView = null;
function renderView(name) {
  if (!(name in ROUTES)) name = "dashboard";
  const item = navItems().find((i) => i.name === name);
  // guard direct hash access to a screen this member can't see
  if (item && !canOpen(item)) {
    dressShell(name);
    return mount(els.content, el("div", { class: "empty" }, icon("lock", 32), el("p", {}, getLang() === "ta" ? "இந்தப் பக்கத்தைப் பார்க்க உங்களுக்கு அனுமதி இல்லை." : "You don't have access to this screen.")));
  }
  // preserve scroll positions across S.refresh()/store re-renders of the SAME
  // view (inline edits) so the page doesn't jump; navigation resets scroll.
  const keep = name === lastView; lastView = name; S.keepView = null;
  if (!keep) els.content.scrollTop = 0;
  const saved = keep ? [...document.querySelectorAll(SCROLLERS)].map((n) => [n.scrollTop, n.scrollLeft]) : null;
  const win = keep ? [window.scrollX, window.scrollY] : null;
  const fn = router.view(name);
  document.querySelectorAll(".part-pop").forEach((m) => m.remove());
  document.querySelectorAll(".combo-menu").forEach((m) => { if (!document.querySelector(".modal, .drawer")) m.remove(); });  // its input is about to go
  try { mount(els.content, fn()); }
  catch (e) { console.error(e); mount(els.content, el("div", { class: "empty" }, icon("alert", 40), el("p", {}, getLang() === "ta" ? "இந்தப் பக்கத்தைக் காட்ட முடியவில்லை. மீண்டும் ஏற்றவும்." : "This page couldn't be shown. Reload to try again."))); }
  // Restore scroll SYNCHRONOUSLY in the same task as the mount (before the
  // browser paints) so there's no visible frame at scrollTop 0 → no jump/shake
  // on inline edits. The rAF pass is a belt-and-braces second write for any
  // layout that settles a frame later (e.g. async images).
  if (saved) {
    const restore = () => {
      document.querySelectorAll(SCROLLERS).forEach((n, i) => { if (saved[i]) { n.scrollTop = saved[i][0]; n.scrollLeft = saved[i][1]; } });
      if (win) window.scrollTo(win[0], win[1]);
    };
    restore();
    requestAnimationFrame(restore);
  }
  dressShell(name);
  // After an inline edit, put the keyboard back on the cell that was edited.
  if (keep && S.focusKey && (document.activeElement === document.body || !document.activeElement)) {
    const n = [...els.content.querySelectorAll("[data-fk]")].find((x) => x.dataset.fk === S.focusKey);
    if (n) n.focus({ preventScroll: true });
  }
  S.focusKey = null;
}

/* ---- menus -------------------------------------------------------------- */
function openCongMenu(anchor) {
  menu(anchor, [
    ...store.memberships.map((m) => {
      const cur = String(m.congregation.id) === store.congId;
      return { label: cur ? congLabel(getLang()) : m.congregation.name, icon: "users", checked: cur, onClick: async () => { if (cur) return; await store.selectCongregation(m.congregation.id); location.reload(); } };
    }),
    "-",
    { label: t("createCong"), icon: "plus", onClick: newCongregation },
  ]);
}
function newCongregation() {
  import("./views/auth.js").then(({ createCongregationModal }) => createCongregationModal(async () => { await afterAuth(); location.reload(); }));
}
function openUserMenu(anchor) {
  menu(anchor, [
    { heading: store.email }, store.isAdmin() ? { heading: t(store.isOwner() ? "owner" : "adminRole") } : null,
    { label: t("settings"), icon: "settings", onClick: () => router.go("settings") },
    themeBtnEl && !themeBtnEl.offsetParent && els.shell ? { label: t("theme"), icon: THEME_ICON[themeMode()] || "auto", onClick: () => menu(anchor, themeItems()) } : null,      // no room for its button on a phone
    "-",
    { label: t("signOut"), icon: "logout", onClick: signOut },
  ]);
}
async function signOut() {
  store.signOut(); location.hash = "";
  try { window.google?.accounts?.id?.disableAutoSelect(); } catch (e) { /* not loaded */ }
  // Drop every cached code asset so login lands on the freshest UI.
  try { if ("caches" in window) { const ks = await caches.keys(); await Promise.all(ks.map((k) => caches.delete(k))); } } catch (e) { /* ignore */ }
  location.reload();
}

boot();
