// ============================================================================
// WORD MARKS — turns the invisible marks left by i18n.js withMarks() into elements,
// so each word of a picture can be numbered and clicked.
//   text        → <span class="wd" data-w="<id>">
//   tooltips, the grey text in an empty box, a drop-down's choices → data-w on the
//   element itself, when the word isn't written out anywhere in the picture
// ============================================================================
import { MARK } from "../i18n.js";

const ANY = /[\uE000-\uF8FF]/, ALL = /\uE000[\uE100-\uF8FF]|\uE001/g;
export const plain = (s) => String(s).replace(ALL, "");

// Pure: "a⟨id⟩b⟨/⟩" → ["a", { id, parts: ["b"] }]; marks may sit inside one another.
export function parseMarks(text, ids) {
  const root = { parts: [] }, stack = [root];
  let run = "";
  const flush = () => { if (run) stack.at(-1).parts.push(run); run = ""; };
  for (let i = 0; i < text.length; i++) {
    if (text[i] === MARK.open) { flush(); const n = { id: ids[text.charCodeAt(++i) - MARK.base], parts: [] }; stack.at(-1).parts.push(n); stack.push(n); }
    else if (text[i] === MARK.close) { flush(); if (stack.length > 1) stack.pop(); }
    else run += text[i];
  }
  flush();
  return root.parts;
}
export const idsIn = (text, ids) => [...String(text).matchAll(/\uE000([\uE100-\uF8FF])/g)].map((m) => ids[m[1].charCodeAt(0) - MARK.base]);

// Returns the ids in the order they are met: written-out words, then the rest.
export function readMarks(root, ids, wanted = () => true) {
  const doc = root.ownerDocument, seen = [], quiet = [];
  const note = (id) => { if (wanted(id) && !seen.includes(id)) seen.push(id); };
  const build = (parts) => parts.map((p) => {
    if (typeof p === "string") return doc.createTextNode(p);
    const inner = build(p.parts);
    if (!wanted(p.id)) return inner;
    note(p.id);
    const s = doc.createElement("span"); s.className = "wd"; s.dataset.w = p.id; s.append(...inner.flat(Infinity)); return s;
  });
  const texts = [], walk = doc.createTreeWalker(root, 4);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) if (ANY.test(n.data)) texts.push(n);
  for (const n of texts) {
    const option = n.parentElement.closest("option");
    if (option) { quiet.push(...idsIn(n.data, ids).map((id) => [id, option.closest("select"), "list"])); n.data = plain(n.data); }
    else if (n.parentElement.closest(".sr-only")) n.data = plain(n.data);
    else n.replaceWith(...build(parseMarks(n.data, ids)).flat(Infinity));
  }
  root.querySelectorAll("*").forEach((e) => {
    for (const a of [...e.attributes]) if (ANY.test(a.value)) {
      if (a.name === "title" || a.name === "placeholder") quiet.push(...idsIn(a.value, ids).map((id) => [id, e, a.name === "title" ? "tip" : "box"]));
      e.setAttribute(a.name, plain(a.value));
    }
    if ("value" in e && typeof e.value === "string" && ANY.test(e.value)) e.value = plain(e.value);
  });
  for (const [id, e, how] of quiet) if (e && wanted(id) && !seen.includes(id) && !e.dataset.w) { note(id); e.dataset.w = id; e.dataset.how = how; e.classList.add("wd", "wd-q"); }
  return seen;
}
