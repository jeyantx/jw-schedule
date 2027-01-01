// ============================================================================
// KINDS — one identity per screen: a solid glyph and a colour. Schedules take
// their colour from the congregation's sheet theme, so the nav, the screen and
// the printed board always match. People / admin screens share a neutral slate.
// ============================================================================
import { boardTheme } from "./boards.js";
import { GLYPHS as G } from "./glyphs.js";

export const SCHEDULES = ["clm", "weekend", "av", "cleaning", "fsm", "attendant"];

export function kindColor(kind) {
  return boardTheme().accents[kind] || (kind === "dashboard" ? "#1d5b86" : "#4b5f6c");
}
export function glyph(kind, size = 18) {
  const i = document.createElement("i");
  i.className = "glyph";
  i.innerHTML = `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="currentColor" fill-rule="evenodd" aria-hidden="true"><path d="${G[kind] || G.portions}"/></svg>`;
  return i;
}
// Solid square tile, as used for the section icons on the printed sheet.
export function tile(kind, size = 26) {
  const s = document.createElement("span");
  s.className = "tile";
  s.style.cssText = `--k:${kindColor(kind)};width:${size}px;height:${size}px`;
  s.append(glyph(kind, Math.round(size * 0.66)));
  return s;
}
