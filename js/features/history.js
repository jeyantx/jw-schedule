// ============================================================================
// HISTORY — every change made here, so that it can be undone and done again. Kept on
// this device (it survives a reload) and sent to the server after the change itself is
// saved, where everybody's changes come together for 90 days.
//
// An entry = { id, at, sets: [{ kind, changes }], undone?, sent? }. What is set in one
// go (a week and its settings) is one entry. One that is too large to keep, such as a
// restored backup, stays in the list without its changes.
// ============================================================================
import { api } from "../api.js";
import { store, uid } from "../store.js";
import { undoing } from "../ui.js";
import { diffDoc, applyChanges, isInverse } from "./changes.js";

const MAX_ENTRIES = 150, MAX_KEPT = 600_000, MAX_ONE = 1_500_000;
const kindsOf = (e) => e.sets.map((s) => s.kind);
export const isBig = (e) => e.sets.every((s) => !s.changes.length);

class History {
  constructor() {
    this.mine = [];        // made on this device, oldest first
    this.redos = [];       // ids undone here, in order; a new change empties it
    this.acts = [];        // undos and redos still to be sent
    this.last = null;      // { way: "change" | "undo" | "redo", entry } for the bar
    this._subs = new Set(); this._group = null; this._quiet = false; this._sending = false;
  }

  /* ---- start and keep -------------------------------------------------- */
  start() {
    this._key = `jw:${store.congId}:changes:${store.email}`;
    try { Object.assign(this, { mine: [], redos: [], acts: [], ...(JSON.parse(localStorage.getItem(this._key)) || {}) }); } catch { /* start empty */ }
    this.last = null;
    store.onChange = (kind, before, after) => this._record(kind, before, after);
    store.onSync((s) => { if (s === "online") this.send(); });
    this.send();
  }
  _keep() {
    while (this.mine.length > MAX_ENTRIES) this.mine.shift();
    let text;
    for (;;) {
      text = JSON.stringify({ mine: this.mine, redos: this.redos, acts: this.acts });
      if (text.length <= MAX_KEPT || this.mine.length < 2) break;
      this.mine.splice(0, Math.ceil(this.mine.length / 4));
    }
    try { localStorage.setItem(this._key, text); } catch { /* full: undo still works until the page is closed */ }
  }
  subscribe(fn) { this._subs.add(fn); }
  _emit() { this._subs.forEach((fn) => fn()); }

  /* ---- noting changes --------------------------------------------------- */
  _record(kind, before, after) {
    if (this._quiet) return;
    if (!this._group) { const back = undoing.on; this._group = new Map(); queueMicrotask(() => this._close(back)); }
    const g = this._group.get(kind); if (g) g.after = after; else this._group.set(kind, { before, after });
  }
  _close(back) {
    const sets = [...this._group].map(([kind, g]) => ({ kind, changes: diffDoc(g.before, g.after) })).filter((s) => s.changes.length);
    this._group = null;
    if (!sets.length) return;
    // taken back with the button of a message: the same as Undo
    const top = this.top();
    if (back && top && !isBig(top) && isInverse(top.sets, sets)) return this._mark(top, "undo");
    const entry = { id: uid("h"), at: Date.now(), sets };
    if (JSON.stringify(sets).length > MAX_ONE) entry.sets = sets.map((s) => ({ kind: s.kind, changes: [] }));
    this.mine.push(entry); this.redos = []; this.last = { way: "change", entry };
    this._keep(); this._emit();
  }
  _mark(entry, way) {
    const own = this.mine.find((e) => e.id === entry.id);
    entry.undone = way === "undo"; if (own) own.undone = entry.undone;
    this.redos = this.redos.filter((id) => id !== entry.id);
    if (way === "undo" && own) this.redos.push(entry.id);
    this.acts.push({ id: uid("h"), at: Date.now(), act: way, of: entry.id, kinds: kindsOf(entry) });
    this.last = { way, entry };
    this._keep(); this._emit();
  }

  /* ---- undo and redo ------------------------------------------------------ */
  top() { return this.mine.findLast((e) => !e.undone) || null; }
  next() { return this.mine.find((e) => e.id === this.redos.at(-1)) || null; }
  mayEdit(entry) { return kindsOf(entry).every((k) => store.canEditKind(k)); }

  // → "ok", or why not: "changed" (something newer is there), "big", "denied", "none"
  async turn(way, entry = way === "undo" ? this.top() : this.next()) {
    if (!entry || (way === "undo") === !!(this.mine.find((e) => e.id === entry.id) || entry).undone) return "none";      // already done
    if (isBig(entry)) return "big";
    if (!this.mayEdit(entry)) return "denied";
    await store.refresh(kindsOf(entry));           // someone else may have saved meanwhile
    const docs = entry.sets.map((s) => [s.kind, applyChanges(store.get(s.kind), s.changes, way)]);
    if (docs.some(([, d]) => d == null)) return "changed";
    this._quiet = true;
    try { for (const [kind, doc] of docs) store.set(kind, doc); } finally { this._quiet = false; }
    this._mark(entry, way);
    return "ok";
  }

  /* ---- the server's list ---------------------------------------------------- */
  // Sent once the documents themselves are safe; what can't be sent waits for next time.
  async send() {
    const unsent = this.mine.filter((e) => !e.sent).slice(0, 40), acts = this.acts.slice(0, 40);
    if (this._sending || (!unsent.length && !acts.length) || store.sync !== "online" || !store.congId) return;
    this._sending = true; let sent = false;
    try {
      await api.addHistory(store.congId, [...unsent.map(({ id, at, sets }) => ({ id, at, sets })), ...acts]);
      sent = true;
    } catch (e) { sent = e.status >= 400 && e.status < 500 && ![401, 408, 429].includes(e.status); }   // refused: asking again won't help
    finally { this._sending = false; }
    if (!sent) return;
    unsent.forEach((e) => { e.sent = true; }); this.acts = this.acts.filter((a) => !acts.includes(a));
    this._keep();
    if (this.mine.some((e) => !e.sent) || this.acts.length) return this.send();
  }
  // Everybody's changes, newest first; only this device's when the server can't be asked.
  async all() {
    const here = this.mine.map((e) => ({ ...e, me: true }));
    let entries;
    try { await this.send(); entries = (await api.history(store.congId)).entries; }
    catch { return { entries: here.reverse(), partial: true }; }
    const acts = entries.filter((e) => e.act).reverse(), by = new Map(entries.filter((e) => e.sets).map((e) => [e.id, e]));
    for (const a of [...acts, ...this.acts]) { const e = by.get(a.of); if (e) e.undone = a.act === "undo"; }
    for (const e of here) {
      const there = by.get(e.id);
      if (!there) by.set(e.id, e);                                                      // not sent yet
      else { const own = this.mine.find((x) => x.id === e.id); own.undone = !!there.undone; }   // undone on another device
    }
    this.redos = this.redos.filter((id) => this.mine.find((e) => e.id === id)?.undone);
    this._keep(); this._emit();
    return { entries: [...by.values()].sort((a, b) => b.at - a.at), partial: false };
  }
}
export const history = new History();
