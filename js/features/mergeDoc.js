// ============================================================================
// MERGE — three-way merge of one schedule document, used when edits that never
// reached the server (offline, reload mid-save) are replayed on the next load.
//
//   base   = the server copy this browser last saw before the unsaved edits
//   local  = this browser's edited copy
//   remote = what the server holds now (someone else may have saved meanwhile)
//
// Only records THIS browser changed are applied on top of `remote`, so replaying
// an old edit can't wipe out another person's newer work. When both sides edited
// the same record, the local edit wins. Pure — no store, no DOM.
// ============================================================================
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const isObj = (v) => !!v && typeof v === "object" && !Array.isArray(v);
const isRecordList = (v) => Array.isArray(v) && v.every((r) => isObj(r) && r.id != null);

export function mergeDoc(base, local, remote) {
  if (remote == null) return local;
  if (isRecordList(local) && isRecordList(remote)) {
    const was = new Map((isRecordList(base) ? base : []).map((r) => [r.id, r]));
    const mine = new Map(local.map((r) => [r.id, r]));
    const out = [];
    for (const r of remote) {
      if (!mine.has(r.id)) { if (!was.has(r.id)) out.push(r); continue; }  // deleted here, or new there
      out.push(same(mine.get(r.id), was.get(r.id)) ? r : mine.get(r.id));
    }
    const there = new Set(remote.map((r) => r.id));
    for (const r of local) {
      if (there.has(r.id)) continue;
      if (!was.has(r.id) || !same(r, was.get(r.id))) out.push(r);          // added or edited here
    }
    return out;
  }
  if (isObj(local) && isObj(remote)) {
    const b = isObj(base) ? base : {}, out = { ...remote };
    for (const k of new Set([...Object.keys(b), ...Object.keys(local)])) {
      if (same(local[k], b[k])) continue;                                  // untouched here
      if (!(k in local)) delete out[k];
      else out[k] = isObj(local[k]) ? mergeDoc(b[k], local[k], remote[k]) : local[k];
    }
    return out;
  }
  return local;
}
