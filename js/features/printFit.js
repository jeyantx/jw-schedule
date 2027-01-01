// ============================================================================
// PRINT FIT — makes any export fill its A4 page and never spill or break badly.
//
// The boards are laid out by the browser that prints them, so their height isn't
// known when the html is written. Before sending, the page is laid out here in a
// hidden frame (same fonts, same engine) and adjusted:
//   1. a name too long for its column gets a slightly smaller size, so a word is
//      never cut in the middle
//   2. a board taller than the page is scaled down until it fits on one page; a
//      small one is scaled up, so it can be read from a notice board
// If anything here fails, the html goes out as it was.
// ============================================================================
const MM = 96 / 25.4;
const A4 = { w: 210 * MM, h: 297 * MM };
const MIN_SCALE = 0.62;   // smaller than this is unreadable: let it run to a second page instead
const MAX_BOARD = 1.32, MAX_CARD = 1.7;

// The space inside the margins, with a few px kept back for rounding.
export function pageBox(landscape, marginMm = 6) {
  const m = Math.round(marginMm * MM) * 2;
  return { w: Math.floor((landscape ? A4.h : A4.w) - m) - 4, h: Math.floor((landscape ? A4.w : A4.h) - m) - 6 };
}

// Pure: the scale for content of natural size w×h that may be re-laid narrower.
// at(layoutWidth) → { h, lines }: its height and lines of text laid out that wide.
export function chooseScale({ box, at, base, max = MAX_BOARD }) {
  const fits = (z) => at(box.w / z).h * z <= box.h;
  const natural = at(base).lines;
  // Bigger only while nothing wraps more than it does at its normal size.
  for (let z = max; z > 1.001; z -= 0.04) if (fits(z) && at(box.w / z).lines <= natural) return +z.toFixed(3);
  for (let z = 1; z >= MIN_SCALE; z -= 0.02) if (fits(z)) return +z.toFixed(3);
  return null;
}

async function openFrame(html, width) {
  const f = document.createElement("iframe");
  f.setAttribute("aria-hidden", "true"); f.tabIndex = -1;
  f.style.cssText = `position:fixed;left:-20000px;top:0;width:${Math.ceil(width)}px;height:1200px;border:0;visibility:hidden`;
  document.body.append(f);
  const d = f.contentDocument;
  d.open(); d.write(html); d.close();          // written, not srcdoc: keeps the sheet's own layout mode
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  // the font stylesheet has to arrive before the fonts can be asked for
  await Promise.race([Promise.all([...d.querySelectorAll('link[rel="stylesheet"]')].map((l) => (l.sheet ? 0 : new Promise((r) => { l.onload = l.onerror = r; })))), wait(5000)]);
  await Promise.race([Promise.all(["400", "600", "700"].map((w) => d.fonts.load(`${w} 16px "Noto Sans Tamil"`, "அ A").catch(() => 0))), wait(5000)]);
  await Promise.race([d.fonts.ready, wait(2000)]);
  return { f, d };
}

// Longest word wider than its cell → shrink that cell (never below 72%).
function shrinkLongWords(d) {
  // a canvas of that frame: only there is the printed font sure to be loaded
  const ctx = d.createElement("canvas").getContext("2d");
  let n = 0;
  d.querySelectorAll("td.cell:not(.info), td.assignee, .rl").forEach((c) => {
    c.style.fontSize = "";
    const text = c.textContent.trim(); if (!text) return;      // innerText is empty in a hidden frame
    const cs = d.defaultView.getComputedStyle(c), size = parseFloat(cs.fontSize);
    ctx.font = `${cs.fontWeight} ${size}px "Noto Sans Tamil"`;
    const room = c.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 1;
    const widest = Math.max(...text.split(/\s+/).map((w) => ctx.measureText(w).width));
    if (widest > room && room > 0) { c.style.fontSize = `${(size * Math.max(0.72, room / widest)).toFixed(2)}px`; n++; }
  });
  return n;
}

// How many lines of text a board takes, all cells together.
function countLines(d) {
  let n = 0; const range = d.createRange();
  d.querySelectorAll("td.cell, .rl, .dl").forEach((c) => {
    range.selectNodeContents(c);
    n += new Set([...range.getClientRects()].filter((r) => r.width > 0).map((r) => Math.round(r.top / 6))).size;
  });
  return n;
}

// Returns the html to print. `page:false` (pictures) only treats long names.
export async function fitForPrint(html, { landscape = true, marginMm = 6, page = true } = {}) {
  let frame = null;
  try {
    const box = pageBox(landscape, marginMm);
    frame = await openFrame(html, box.w + 40);
    const { d } = frame, board = d.querySelector(".board"), sheet = d.querySelector(".fit");
    const doctype = d.compatMode === "BackCompat" ? "" : "<!DOCTYPE html>\n";
    let changed = shrinkLongWords(d) > 0, css = "";
    if (page && sheet) {
      // the midweek sheet has fixed columns: scale it as one piece
      const w = sheet.offsetWidth, h = sheet.offsetHeight + 14;   // + the line it stands on, or a blank page follows
      const z = Math.min(landscape ? 1 : MAX_CARD, box.w / w, box.h / h);
      css = `@media print{.fit{zoom:${Math.max(0.5, z).toFixed(4)}!important}}`;
    } else if (page && board) {
      const card = board.classList.contains("card"), base = board.offsetWidth;
      const seen = new Map();
      const lay = (w) => { board.style.width = `${Math.floor(w)}px`; board.style.maxWidth = "none"; return shrinkLongWords(d); };
      const at = (w) => { const k = Math.floor(w); if (!seen.has(k)) { lay(k); seen.set(k, { h: board.offsetHeight, lines: countLines(d) }); } return seen.get(k); };
      if (card) {
        const z = Math.min(MAX_CARD, box.w / base, box.h / at(base).h);
        css = `@media print{.board{zoom:${z.toFixed(4)};max-width:none!important}}`;
      } else {
        const z = chooseScale({ box, at, base });
        if (z) css = `@media print{.board{zoom:${z};width:${Math.floor(box.w / z)}px!important;max-width:none!important}}`;
        changed = lay(z ? box.w / z : base) > 0 || changed;   // long names, at the width that will be printed
      }
      board.style.width = ""; board.style.maxWidth = "";
    }
    // the printer obeys the page margin written in the html, so write the one used above
    if (page) css += `@page{size:A4 ${landscape ? "landscape" : "portrait"};margin:${marginMm}mm}`;
    if (css) { const s = d.createElement("style"); s.textContent = css; d.head.append(s); changed = true; }
    return changed ? doctype + d.documentElement.outerHTML : html;
  } catch (e) { return html; }
  finally { if (frame) frame.f.remove(); }
}
