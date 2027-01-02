// ============================================================================
// CHANGES — what differs between two versions of a document, and how to put one back.
// Pure: no store, no DOM.
//
// A change = { p: path, b?: before, a?: after, i?: place }. In a list of records the
// path starts with "#<id>"; `b` is missing when something was added, `a` when it was
// removed. Only what differs is kept, so undoing one thing leaves the rest alone.
// ============================================================================
const isObj = (v) => !!v && typeof v === "object" && !Array.isArray(v);
const isRecords = (v) => Array.isArray(v) && v.every((r) => isObj(r) && r.id != null);
const copy = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));

// Equal content, whatever the order of the keys; a missing key and undefined are the same.
export function same(a, b) {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => same(x, b[i]));
  if (!isObj(a) || !isObj(b)) return false;
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].every((k) => same(a[k], b[k]));
}

function valueChanges(b, a, p) {
  if (same(b, a)) return [];
  if (isObj(b) && isObj(a)) return [...new Set([...Object.keys(b), ...Object.keys(a)])].flatMap((k) => valueChanges(b[k], a[k], [...p, k]));
  // lists of parts keep their places; any other list is taken whole
  if (Array.isArray(b) && Array.isArray(a) && b.length === a.length && [...b, ...a].every((x) => isObj(x) && !("slot" in x))) return b.flatMap((x, i) => valueChanges(x, a[i], [...p, String(i)]));
  const c = { p }; if (b !== undefined) c.b = copy(b); if (a !== undefined) c.a = copy(a);
  return [c];
}
export function diffDoc(before, after) {
  if (!isRecords(before) || !isRecords(after)) return valueChanges(before, after, []);
  const was = new Map(before.map((r) => [String(r.id), r])), is = new Map(after.map((r) => [String(r.id), r]));
  return [
    ...before.flatMap((r, i) => (is.has(String(r.id)) ? valueChanges(r, is.get(String(r.id)), [`#${r.id}`]) : [{ p: [`#${r.id}`], b: copy(r), i }])),
    ...after.flatMap((r, i) => (was.has(String(r.id)) ? [] : [{ p: [`#${r.id}`], a: copy(r), i }])),
  ];
}

// The document with the changes taken back ("undo") or made again ("redo"); null when
// one of those places holds something else by now, so nothing newer is ever lost.
export function applyChanges(doc, changes, way) {
  const from = way === "undo" ? "a" : "b", to = way === "undo" ? "b" : "a";
  let out = Array.isArray(doc) ? doc.slice() : { ...doc };
  const opened = new Set();
  const list = way === "undo" ? [...changes].reverse() : changes;
  for (const c of list) {
    let box = out, keys = c.p;
    if (keys[0]?.startsWith("#")) {
      const id = keys[0].slice(1), at = out.findIndex((r) => String(r.id) === id);
      if (keys.length === 1) {
        const now = at < 0 ? undefined : out[at];
        if (same(now, c[to])) continue;
        if (!same(now, c[from])) return null;
        if (c[to] === undefined) out.splice(at, 1); else out.splice(Math.min(c.i ?? out.length, out.length), 0, copy(c[to]));
        continue;
      }
      if (at < 0) return null;
      if (!opened.has(id)) { out[at] = copy(out[at]); opened.add(id); }
      box = out[at]; keys = keys.slice(1);
    } else if (!opened.size) { out = copy(out); box = out; opened.add(""); }
    if (!keys.length) { if (!same(box, c[from])) return null; out = copy(c[to]); continue; }
    for (const k of keys.slice(0, -1)) { if (box[k] == null && c[from] === undefined) box[k] = {}; box = box[k]; if (box == null || typeof box !== "object") return null; }
    const k = keys.at(-1);
    if (same(box[k], c[to])) continue;
    if (!same(box[k], c[from])) return null;
    if (c[to] === undefined) delete box[k]; else box[k] = copy(c[to]);
  }
  return out;
}

// Does the second set of changes take back exactly the first?
export function isInverse(first, second) {
  const kinds = (sets) => sets.map((s) => s.kind).sort().join();
  return kinds(first) === kinds(second) && first.every((s) => {
    const other = second.find((x) => x.kind === s.kind).changes;
    return other.length === s.changes.length && s.changes.every((c) => other.some((o) => o.p.join("\n") === c.p.join("\n") && same(o.b, c.a) && same(o.a, c.b)));
  });
}
