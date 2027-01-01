// ============================================================================
// AUTH VIEWS — Google sign-in, and the "create/pick congregation"
// gate shown when a signed-in user belongs to none.
// ============================================================================
import { store } from "../store.js";
import { api } from "../api.js";
import { en, getLang, t } from "../i18n.js";
import { el, icon, toast, modal } from "../ui.js";
import { CONFIG } from "../config.js";

// One button, nothing to type: Google says who you are, the server checks it.
// `again` = signed in before on this device (pass expired, or from the days when
// an email was enough) → say so and suggest the same account.
export function renderLogin(onAuthed, { again = false } = {}) {
  const ta = getLang() === "ta", L = (x, y) => (ta ? x : y);
  const slot = el("div", { class: "g-slot" }, el("span", { class: "spinner" }));
  const note = el("p", { class: "hint g-note", role: "status" });
  const card = el("div", { class: "auth-card" },
    el("img", { class: "auth-logo", src: "assets/icon.svg", alt: "" }),
    el("h1", {}, again ? L("மீண்டும் உள்நுழையவும்", "Please sign in again") : L("அட்டவணை", "Schedule")),
    el("p", { class: "hint" }, again ? L("உங்கள் அட்டவணைகளும் சேமிக்காத மாற்றங்களும் பத்திரமாக உள்ளன.", "Your schedules and any unsaved changes are safe.") : L("சபை கூட்டங்களின் அட்டவணை", "Congregation scheduling")),
    slot, note,
    el("p", { class: "hint" }, L("உங்கள் சபை சேர்த்திருக்கும் Google கணக்கைத் தேர்ந்தெடுங்கள்.", "Choose the Google account your congregation added.")),
    el("a", { class: "hint g-priv", href: "privacy.html", target: "_blank", rel: "noopener" }, L("தனியுரிமை", "Privacy")));

  const say = (text, bad) => { note.textContent = text; note.classList.toggle("bad", !!bad); };
  const signIn = async (credential) => {
    say(L("உள்நுழைகிறது…", "Signing in…"));
    try { await store.signInWithGoogle(credential); onAuthed(); }
    catch (e) {
      say(e.status === 401 ? L("Google உள்நுழைவு ஏற்கப்படவில்லை. மீண்டும் முயலவும்.", "Google sign-in was not accepted. Please try again.")
        : L("சேவையகத்தை அடைய முடியவில்லை. சிறிது நேரம் கழித்து முயலவும்.", "Could not reach the server. Please try again in a moment."), true);
    }
  };
  setTimeout(() => setupGoogle(slot, signIn).catch(() => {
    slot.replaceChildren(el("button", { class: "btn", type: "button", onClick: () => location.reload() }, t("retry")));
    say(L("Google உள்நுழைவை ஏற்ற முடியவில்லை. இணைய இணைப்பைச் சரிபார்க்கவும்.", "Google sign-in could not load. Check your connection."), true);
  }), 0);
  return el("div", { class: "auth-wrap" }, card);
}

/* ---- Google Identity Services ------------------------------------------ */
function loadGis() {
  return new Promise((resolve, reject) => {
    if (window.google && window.google.accounts && window.google.accounts.id) return resolve();
    const s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client";
    s.async = true; s.defer = true;
    s.onload = () => resolve();
    s.onerror = () => { s.remove(); reject(new Error("Failed to load Google Sign-In")); };
    document.head.appendChild(s);
  });
}
async function setupGoogle(slot, signIn) {
  await loadGis();
  const g = window.google.accounts.id;
  g.initialize({ client_id: CONFIG.googleClientId, callback: (r) => signIn(r.credential), auto_select: true,
    ...(store.email ? { login_hint: store.email } : {}) });
  slot.replaceChildren();
  g.renderButton(slot, { theme: document.documentElement.dataset.theme === "dark" ? "filled_blue" : "outline", size: "large", shape: "rectangular",
    text: "continue_with", width: Math.min(320, slot.clientWidth || 320), logo_alignment: "center", locale: getLang() === "ta" ? "ta" : "en" });
  g.prompt();   // people already signed in to Google get a one-tap prompt
}

export function renderCongPicker(afterAuth) {
  const card = el("div", { class: "auth-card" },
    el("img", { class: "auth-logo", src: "assets/icon.svg", alt: "" }),
    el("h1", {}, en("noCong")),
    el("p", { class: "hint" }, en("noCongHint")),
    store.email ? el("p", { class: "who-am-i" }, store.email) : null,
    el("div", { style: { height: "18px" } }),
    el("button", { class: "btn btn-primary", style: { width: "100%" }, onClick: () => createCongregationModal(afterAuth) }, icon("plus", 16), en("createCong")),
    el("button", { class: "btn", style: { width: "100%", marginTop: "8px" }, onClick: () => { store.signOut(); location.reload(); } }, en("signOut")),
  );
  return el("div", { class: "auth-wrap" }, card);
}

export function createCongregationModal(onDone) {
  const input = el("input", { class: "input", placeholder: en("congName"), autocomplete: "off" });
  const create = async (close) => {
    const name = input.value.trim();
    if (!name) { toast(en("required"), "danger"); return; }
    try {
      const c = await api.createCongregation(name);
      toast(`${en("saved")} · ${c.code}`, "ok");
      close();
      onDone && onDone();
    } catch (e) { toast(e.message || "Failed", "danger"); }
  };
  const { close } = modal({
    title: en("createCong"),
    body: el("div", { class: "field" }, el("label", {}, en("congName")), input),
    actions: [{ label: en("cancel"), onClick: (c) => c() }, { label: en("create"), class: "btn-primary", onClick: create }],
  });
  setTimeout(() => input.focus(), 50);
}
