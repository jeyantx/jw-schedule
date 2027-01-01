// ============================================================================
// WORDING (owner and admins) — change any heading, label or button, in Tamil and in
// English. Each printed sheet and each screen is shown as a picture with its words
// numbered (views/wordPictures.js): click a word there, or its row beside it, type, and
// the picture changes as you type. A change is for the whole congregation, on screen and
// in print; clearing it brings the original back. Saved in meta.texts, which holds only
// what was changed.
// ============================================================================
import { store } from "../store.js";
import { getLang, getContentLang, t, screenWords } from "../i18n.js";
import { WORD_GROUPS } from "../words.js";
import { el, icon, mount, toolbar, undoToast, confirmDialog, seg } from "../ui.js";
import { tile } from "../features/kinds.js";
import { readMarks } from "../features/wordMarks.js";
import { PLACES, drawPicture } from "./wordPictures.js";
import { editAvParts } from "./avParts.js";
import { S } from "../state.js";

// Every word that can be changed: { id: [Tamil, English] } as it was originally. Left out
// are those shown before the congregation is known (signing in) and those never seen.
const FIXED = ["app", "create", "noCong", "noCongHint", "congName", "search"];
export function allTexts() {
  return Object.assign({}, ...WORD_GROUPS.map((g) => g.words), Object.fromEntries(Object.entries(screenWords()).filter(([k]) => !FIXED.includes(k)).map(([k, pair]) => [`t.${k}`, pair])));
}

// Pure: meta.texts after one edit. Blank, or the same as the original, removes it.
export function withText(texts, id, lang, value, original) {
  const next = { ...(texts || {}) }, entry = { ...(next[id] || {}) }, v = value.replace(/\s+/g, " ").trim();
  if (!v || v === original) delete entry[lang]; else entry[lang] = v;
  if (Object.keys(entry).length) next[id] = entry; else delete next[id];
  return next;
}

// Pure: other words with the same original that don't say the same any more.
export function twins(all, texts, id, lang) {
  const i = lang === "ta" ? 0 : 1, now = (k) => (texts[k] || {})[lang] || all[k][i];
  return Object.keys(all).filter((k) => k !== id && all[k][i] === all[id][i] && now(k) !== now(id));
}

const PAPER = `.wd{display:inline!important;position:relative;border-radius:2px;outline:1.5px dashed #2f7fb5;outline-offset:1px;cursor:pointer}
.wd:hover,.wd.hov{background:#ffe89a}.wd.on{background:#ffd84d;outline:2px solid #b35c00}
.wd[data-n]::before{content:attr(data-n);position:absolute;z-index:3;left:-1.5em;top:-.9em;min-width:1.5em;padding:0 .2em;box-sizing:border-box;border-radius:1em;background:#1d5b86;color:#fff;font:700 calc(11px / var(--z,1))/1.5 Arial,sans-serif;text-align:center}
.wd.on[data-n]::before{background:#b35c00} td:has(.wd),.rl:has(.wd),.dl:has(.wd){overflow:visible!important} body{overflow:hidden}`;

let place = "clm", query = "", onlyChanged = false, shown = null;     // kept while moving between screens
let found = null;      // id → the places its word is seen in

export function renderTexts() {
  const ta = getLang() === "ta", L = (a, b) => (ta ? a : b), at = ta ? 0 : 1;
  const all = allTexts(), wanted = (id) => id in all;
  const saved = () => (store.get("meta") || {}).texts || {};
  const save = (next) => {
    const meta = { ...(store.get("meta") || {}) };
    if (Object.keys(next).length) meta.texts = next; else delete meta.texts;
    store.set("meta", meta);
  };
  shown = shown || getContentLang();
  let typing = null, rows = [], pics = [], lastMeta = "";
  const texts = () => (typing ? withText(saved(), typing.id, typing.lang, typing.value, all[typing.id][typing.lang === "ta" ? 0 : 1]) : saved());

  const nameOf = (p) => (p.title ? p.title[at] : t(p.area)), inPrint = (p) => p.group === "print";
  const fullName = (p) => (inPrint(p) ? `${nameOf(p)} (${L("அச்சு", "print")})` : p.title ? nameOf(p) : `${nameOf(p)} (${L("ஆப்", "app")})`);
  const byId = (id) => PLACES.find((p) => p.id === id);

  // One picture that can't be drawn must not take the page with it.
  const tryDraw = (pic, words) => { try { return drawPicture(pic, shown, words); } catch (e) { console.error(e); return {}; } };

  /* ---- where each word is seen ---- */
  function seenIn(pic) {
    const { html, node, ids } = tryDraw(pic, {}); if (!html && !node) return [];
    return readMarks(html ? new DOMParser().parseFromString(html, "text/html").body : el("div", {}, node), ids, wanted);
  }
  function findAll() {
    found = {};
    for (const p of PLACES) for (const id of new Set([...p.pictures.flatMap(seenIn), ...Object.keys(p.more || {})])) (found[id] = found[id] || []).push(p.id);
  }

  /* ---- one word: both languages, where else it is, and the way back ---- */
  function wordRow(id, { no = null, here = null, where = null, pic = null } = {}) {
    const inputs = ["ta", "en"].map((lang, i) => {
      const orig = all[id][i], long = orig.length > 26;
      const box = el(long ? "textarea" : "input", { rows: long ? (orig.length > 52 ? 3 : 2) : null, class: `input ${lang === "ta" ? "ta" : ""}`, maxLength: 160, lang, dataset: { fk: `${id}:${lang}` }, "aria-label": `${orig} — ${lang === "ta" ? "தமிழ்" : "English"}` });
      const now = () => (saved()[id] || {})[lang] || orig;
      box.value = now();
      box.addEventListener("focus", () => { light(id, true); if (pic && shown !== lang) { shown = lang; drawLang(); paintAll(); } else if (pic) pic.show(id); });
      box.addEventListener("input", () => { typing = { id, lang, value: box.value }; later(); });
      const done = () => {
        light(id, false); typing = null;
        const next = withText(saved(), id, lang, box.value, orig);
        if (JSON.stringify(next) === JSON.stringify(saved())) { box.value = now(); return paintAll(true); }
        save(next);
      };
      box.addEventListener("blur", done);
      box.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); box.blur(); } if (e.key === "Escape") { box.value = now(); box.blur(); } });
      return { lang, orig, box, now };
    });
    const note = el("div", { class: "wnote" }), back = el("span", { class: "wback" });
    const node = el("li", { class: "wrow", dataset: { id }, onMouseenter: () => pics.forEach((p) => p.mark(id, "hov", true)), onMouseleave: () => pics.forEach((p) => p.mark(id, "hov", false)) },
      el("span", { class: "wn" }, no == null ? "·" : String(no)),
      el("div", { class: "wboxes" }, inputs.map((x) => el("label", {}, el("span", {}, x.lang === "ta" ? "தமிழ்" : "English"), x.box))), back, note);
    const row = { id, node, inputs, sync() {
      const mine = saved()[id] || {};
      inputs.forEach((x) => { if (x.box !== document.activeElement) x.box.value = x.now(); x.box.classList.toggle("mine", !!mine[x.lang]); });
      const was = inputs.filter((x) => mine[x.lang]).map((x) => x.orig).join(" · ");
      back.replaceChildren(was ? el("button", { class: "btn btn-sm", type: "button", title: `${L("முதலில்", "Original")}: ${was}`, onClick: () => {
        const before = saved(), next = { ...before }; delete next[id]; save(next); undoToast(`${L("முதலில் இருந்தது", "Back to the original")} · ${was}`, () => save(before)); } }, L("மீட்டமை", "Reset")) : "");
      const places = (found && found[id] || []).filter((p) => p !== here).map(byId);
      const links = (list) => list.flatMap((p, i) => [i ? ", " : "", el("button", { class: "link", type: "button", onClick: () => goTo(p.id, id) }, fullName(p))]);
      // the same word kept separately for another sheet or screen
      const same = Object.keys(mine).map((lang) => ({ lang, ids: twins(all, saved(), id, lang) })).filter((x) => x.ids.length);
      const others = [...new Set(same.flatMap((x) => x.ids.flatMap((k) => (found && found[k]) || [])))].map(byId);
      note.replaceChildren(...[where ? el("p", {}, where) : null,
        places.length ? el("p", {}, here ? L("இங்கும் மாறும்: ", "Also changes in: ") : L("இங்கே உள்ளது: ", "Seen in: "), links(places)) : null,
        same.length ? el("p", { class: "wtwin" }, el("span", {}, others.length ? [L("அதே சொல் தனியாக இங்கும் உள்ளது: ", "The same word is kept separately in: "), others.map(fullName).join(", ")] : L("அதே சொல் வேறு இடத்திலும் உள்ளது.", "The same word is also kept separately elsewhere.")),
          el("button", { class: "btn btn-sm", type: "button", onClick: () => {
            const before = saved(); let next = before, n = 0;
            same.forEach(({ lang, ids }) => ids.forEach((k) => { next = withText(next, k, lang, mine[lang], all[k][lang === "ta" ? 0 : 1]); n++; }));
            save(next); undoToast(L(`மேலும் ${n} இடங்களில் மாற்றப்பட்டது`, `Changed in ${n} more ${n === 1 ? "place" : "places"}`), () => save(before)); } }, L("அங்கும் மாற்று", "Change there too"))) : null].filter(Boolean));
    } };
    rows.push(row); row.sync();
    return node;
  }
  const light = (id, on) => { pics.forEach((p) => p.mark(id, "on", on)); rows.filter((r) => r.id === id).forEach((r) => r.node.classList.toggle("on", on)); };

  const HOW = { tip: L("சுட்டியை அதன் மேல் வைத்தால் தெரியும்", "Seen when you point at it"), list: L("பட்டியலைத் திறந்தால் தெரியும்", "Seen when the drop-down is open"), box: L("பெட்டி காலியாக இருக்கும்போது தெரியும்", "Seen while the box is empty"), wide: L("பெரிய திரையில் மட்டும் தெரியும்", "Seen only on a larger screen") };

  /* ---- one picture with the list of its words ---- */
  function picture(pic, here) {
    const stage = el("div", { class: "wstage" }), box = el("div", { class: `wpic ${pic.sheet ? "paper" : ""}` }, stage), list = el("ol", { class: "wlist" });
    const frame = pic.sheet ? el("iframe", { title: L("அச்சிடும் தாள்", "The printed sheet"), tabIndex: -1, style: { width: `${pic.width}px`, height: "20px" } }) : null;
    let order = null, ready = false;
    const root = () => (frame ? frame.contentDocument : stage);
    const marks = (id) => [...(root()?.querySelectorAll(".wd") || [])].filter((m) => m.dataset.w === id);
    const click = (e) => { const w = e.target.closest?.(".wd"); e.preventDefault(); if (w) pick(w.dataset.w); };
    const pick = (id) => {
      const r = list.querySelector(`[data-id="${id}"]`); if (!r) return;
      r.scrollIntoView({ block: "nearest" });
      const i = r.querySelector(`[lang="${shown}"]`); i.focus({ preventScroll: true }); i.select();
    };
    const api = {
      node: el("section", { class: "wsec" }, pic.title ? el("h3", {}, pic.title[at]) : null, el("div", { class: "wsplit" }, box, list)),
      mark: (id, cls, on) => marks(id).forEach((m) => m.classList.toggle(cls, on)),
      // bring the word into view inside the picture, without moving the page
      show(id) {
        const m = marks(id)[0]; if (!m) return;
        const k = Number(stage.dataset.z) || 1, top = frame ? m.getBoundingClientRect().top * k : m.getBoundingClientRect().top - stage.getBoundingClientRect().top;
        if (top < box.scrollTop + 24 || top > box.scrollTop + box.clientHeight - 40) box.scrollTop = Math.max(0, top - box.clientHeight / 3);
      },
      paint() {
        if (!box.isConnected) return;
        const { html, node, ids } = tryDraw(pic, texts());
        if (!html && !node) { api.node.hidden = true; return; }
        let now;
        if (frame) {
          const d = frame.contentDocument;
          if (!ready) { d.open(); d.write(html); d.close(); d.head.append(Object.assign(d.createElement("style"), { textContent: PAPER })); d.addEventListener("click", click); d.fonts?.ready.then(fit); d.querySelectorAll("link").forEach((l) => { l.onload = () => d.fonts.ready.then(fit); }); }
          else d.body.innerHTML = new DOMParser().parseFromString(html, "text/html").body.innerHTML;
          now = readMarks(d.body, ids, wanted);
        } else { stage.replaceChildren(node); now = readMarks(stage, ids, wanted); }
        ready = true;
        if (!order) { order = now; list.replaceChildren(...order.map((id, i) => wordRow(id, { no: i + 1, here, pic: api, where: HOW[marks(id)[0]?.dataset.how] || (!frame && !marks(id)[0]?.getClientRects().length ? HOW.wide : null) }))); }
        order.forEach((id, i) => { const m = marks(id)[0]; if (m) m.dataset.n = i + 1; });
        const on = document.activeElement?.closest?.(".wrow")?.dataset.id;
        if (on) { api.mark(on, "on", true); api.show(on); }
        fit();
      },
    };
    // drawn at its real size, then made to fit the space there is
    function fit() {
      if (!box.isConnected) return;
      const phone = innerWidth <= 700, room = box.clientWidth - 24;
      let w = pic.width, h;
      if (frame) {
        const d = frame.contentDocument, body = d.body.querySelector(".fit, .board") || d.body.firstElementChild;
        frame.style.height = "20px"; w = (body?.offsetWidth || pic.width) + 24; frame.style.width = `${w}px`; d.body.style.padding = "14px 12px"; h = d.documentElement.scrollHeight + 6; frame.style.height = `${h}px`;
      } else { if (phone) w = Math.min(w, Math.max(room, 340)); stage.style.width = `${w}px`; h = stage.offsetHeight; }
      const z = Math.min(1, room / w);
      stage.dataset.z = z; stage.style.width = `${w}px`; stage.style.transform = `scale(${z})`; stage.style.marginBottom = `${-h * (1 - z)}px`; stage.style.marginRight = `${-w * (1 - z)}px`;
      (frame ? frame.contentDocument.documentElement : stage).style.setProperty("--z", z);
    }
    if (frame) stage.append(frame); else stage.addEventListener("click", click, true);
    let wide = 0;
    new ResizeObserver(() => { if (!box.isConnected || box.clientWidth === wide) return; wide = box.clientWidth; if (ready) fit(); }).observe(box);
    pics.push(api);
    return api.node;
  }
  const paintAll = (quiet) => { if (!(quiet && typing)) pics.forEach((p) => p.paint()); };
  let timer = null;
  const later = () => { clearTimeout(timer); timer = setTimeout(() => paintAll(), 160); };

  /* ---- the page ---- */
  const body = el("div", { class: "wbody" }), places = el("div", { class: "wplaces" }), langBox = el("span"), side = el("span", { class: "row" });
  const drawLang = () => langBox.replaceChildren(seg([["ta", "தமிழ்"], ["en", "English"]], shown, (v) => { shown = v; drawLang(); paintAll(); }, { label: L("படத்தின் மொழி", "Language of the picture") }));
  function drawPlaces() {
    const searching = query.trim() || onlyChanged;
    const count = (p) => Object.keys(saved()).filter((id) => found && (found[id] || []).includes(p.id)).length;
    const chip = (p) => el("button", { class: "hchip wchip", type: "button", "aria-pressed": String(!searching && p.id === place), onClick: () => goTo(p.id) }, tile(p.area, 20), el("span", {}, nameOf(p)), count(p) ? el("b", { title: L("மாற்றியவை", "Changed") }, count(p)) : null);
    places.replaceChildren(...[["print", L("அச்சிடும் அட்டவணைகள்", "Printed sheets")], ["app", L("ஆப்பின் பக்கங்கள்", "Screens of the app")]].map(([g, title]) =>
      el("div", { class: "wgroup" }, el("h3", {}, title), el("div", { class: "hchips", role: "group", "aria-label": title }, PLACES.filter((p) => p.group === g).map(chip)))));
  }
  function drawSide() {
    const n = Object.keys(saved()).length;
    side.replaceChildren(...[n || onlyChanged ? el("button", { class: "btn", type: "button", "aria-pressed": String(onlyChanged), onClick: () => { onlyChanged = !onlyChanged; drawAll(); } }, L(`மாற்றியவை (${n})`, `Changed (${n})`)) : null,
      n ? el("button", { class: "btn", type: "button", onClick: async () => {
        const before = saved();
        if (await confirmDialog(L(`நீங்கள் மாற்றிய ${n} சொற்களும் முதலில் இருந்ததற்கே திரும்பும்.`, `All ${n} texts you changed go back to the original.`), { confirm: L("எல்லாம் மீட்டமை", "Reset all") })) { save({}); undoToast(L("எல்லாம் மீட்டமைக்கப்பட்டது", "Everything is back to the original"), () => save(before)); }
      } }, L("எல்லாம் மீட்டமை", "Reset all")) : null].filter(Boolean));
  }
  function drawBody() {
    rows = []; pics = []; typing = null;
    const q = query.trim().toLowerCase();
    if (q || onlyChanged) {
      const hits = Object.keys(all).filter((id) => { const m = saved()[id] || {}; return (!onlyChanged || saved()[id]) && (!q || [...all[id], m.ta, m.en].filter(Boolean).join(" ").toLowerCase().includes(q)); });
      return mount(body, hits.length ? el("ol", { class: "wlist wfound" }, hits.map((id) => wordRow(id, { where: whereText(id) }))) : el("div", { class: "empty" }, el("p", {}, t("noMatches"))));
    }
    const p = byId(place), extra = Object.entries(p.more || {});
    mount(body,
      el("div", { class: "whead" }, el("div", {}, el("h2", {}, nameOf(p)),
        el("p", { class: "hint" }, L("புள்ளிக்கோடு உள்ள சொற்களை மாற்றலாம்: படத்தில் அதைத் தொடுங்கள், அல்லது அதே எண்ணுள்ள பெட்டியில் எழுதுங்கள். பெயர்களும் தேதிகளும் எடுத்துக்காட்டு மட்டுமே.", "Words with a dotted outline can be changed: click one in the picture, or type in the box with the same number. The names and dates are only an example."))), langBox),
      p.id === "av" ? el("p", { class: "wtip" }, L("வேலைகளின் பெயர்களை (மிக்சர், மைக்…) இங்கே மாற்றலாம்: ", "The names of the parts (mixer, mic…) are changed here: "), el("button", { class: "btn btn-sm", type: "button", onClick: editAvParts }, icon("pencil", 14), L("ஒலி / ஒளி வேலைகள்", "Audio / video parts"))) : null,
      p.pictures.map((x) => picture(x, p.id)), extra.length ? el("section", { class: "wsec", dataset: { extra: p.id } }) : null);
    drawLang(); queueMicrotask(() => pics.forEach((x) => x.paint()));      // once it is on the page
  }
  // Words of this place that the picture doesn't show now, each with when it is seen.
  const whereText = (id) => { const p = PLACES.find((x) => x.more && x.more[id]); return p ? p.more[id][at] : null; };
  function drawExtra() {
    const box = body.querySelector("[data-extra]"); if (!box || box.childElementCount) return;
    const p = byId(place), here = new Set(rows.map((r) => r.id)), rest = Object.keys(p.more).filter((id) => !here.has(id));
    if (!rest.length) return box.remove();
    box.append(el("h3", {}, L("படத்தில் இல்லாதவை", "Not in the picture")), el("ol", { class: "wlist wfound" }, rest.map((id) => wordRow(id, { where: p.more[id][at], here: p.id }))));
  }
  const settle = () => setTimeout(() => { if (!body.isConnected) return; if (!found) { findAll(); drawPlaces(); if (query.trim() || onlyChanged) drawBody(); rows.forEach((r) => r.sync()); } drawExtra(); }, 30);
  function goTo(id, wordId = null) {
    place = id; query = ""; onlyChanged = false; search.value = ""; drawAll();
    places.querySelector("[aria-pressed=true]")?.scrollIntoView({ block: "nearest", inline: "center" });
    if (wordId) setTimeout(() => { const r = rows.find((x) => x.id === wordId); if (r) { r.node.scrollIntoView({ block: "center" }); r.inputs.find((x) => x.lang === shown).box.focus({ preventScroll: true }); } }, 260);
  }
  const drawAll = () => { drawPlaces(); drawSide(); drawBody(); settle(); };
  const search = el("input", { class: "input search", type: "search", placeholder: L("ஒரு சொல்லைத் தேடு", "Find a word"), "aria-label": t("search"), value: query, onInput: (e) => { query = e.target.value; drawPlaces(); drawBody(); settle(); } });

  const view = el("div", { class: "view wording" }, toolbar(search, side), places, body);
  drawAll();
  // A save comes back here: bring what is on the page up to date and leave the rest alone.
  lastMeta = JSON.stringify(store.get("meta"));
  S.keepView = () => {
    if (!view.isConnected) return false;
    const now = JSON.stringify(store.get("meta"));
    if (now !== lastMeta) { lastMeta = now; drawPlaces(); drawSide(); rows.forEach((r) => r.sync()); paintAll(true); }
    return true;
  };
  return view;
}
