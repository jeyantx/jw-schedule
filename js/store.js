// ============================================================================
// STORE — the app's single source of truth. Talks to the backend, caches every
// document in localStorage, and works offline (reads from cache, queues writes
// and retries). Views subscribe and re-render on change.
// ============================================================================
import { api, ApiError, setApiSession } from "./api.js";
import { KINDS } from "./config.js";
import { setTexts } from "./i18n.js";
import { mergeDoc } from "./features/mergeDoc.js";

const DEFAULTS = { meta: () => ({}), _arr: () => [] };
const defaultFor = (kind) => (DEFAULTS[kind] || DEFAULTS._arr)();

class Store {
  constructor() {
    this.email = localStorage.getItem("jw_email") || null;
    this.session = localStorage.getItem("jw_session") || null;
    this.memberships = [];      // [{congregation, permissions}]
    this.congId = null;
    this.congregation = null;
    this.permissions = {};
    this.memberNameEn = null;   // signed-in member's English name (from their access record)
    this.docs = {};             // kind -> parsed document
    this.sync = "online";       // online | saving | offline | error
    this._subs = new Set();
    this._syncSubs = new Set();
    this._pending = new Map();   // kind -> latest doc awaiting save
    this._timers = new Map();
    setApiSession(this.session);
    this._inflight = new Set();  // kinds with a PUT on the wire
    this.onChange = null;        // (kind, before, after) on every edit made here
    this._retry = null;
    window.addEventListener("online", () => this._flushAll());
    // Leaving the tab (phone lock, app switch) → push now rather than wait out the debounce.
    window.addEventListener("pagehide", () => this._flushAll());
  }

  /* ---- session -------------------------------------------------------- */
  get signedIn() { return !!(this.email && this.session); }
  async signInWithGoogle(credential) {
    const r = await api.signIn(credential);
    this.email = r.email.trim().toLowerCase(); this.session = r.session;
    localStorage.setItem("jw_email", this.email);
    localStorage.setItem("jw_session", this.session);
    setApiSession(this.session);
  }
  // The pass ran out. Who it was, the congregation and any unsaved edits stay on
  // the device, so signing in again carries on where things were left.
  endSession() {
    localStorage.removeItem("jw_session");
    this.session = null; setApiSession(null);
  }
  signOut() {
    this.endSession();
    localStorage.removeItem("jw_email");
    localStorage.removeItem("jw_cong");
    this.email = null; this.congId = null; this.docs = {}; this.memberships = [];
  }

  async loadMemberships() {
    try {
      this.memberships = await api.me();
      localStorage.setItem(this._mk(), JSON.stringify(this.memberships));
      this._setSync("online");
    } catch (e) {
      // Offline, or the server is failing: fall back to the last-known
      // memberships so the app still opens on the cached schedules.
      if (e.status === 0 || e.status >= 500) {
        const cached = this._readMembersCache();
        if (cached && cached.length) {
          this.memberships = cached; this._setSync(e.status === 0 ? "offline" : "error");
          return this.memberships;
        }
      }
      throw e;
    }
    return this.memberships;
  }
  _mk() { return `jw:members:${this.email}`; }
  _readMembersCache() { try { const v = localStorage.getItem(this._mk()); return v ? JSON.parse(v) : null; } catch { return null; } }

  /* ---- congregation --------------------------------------------------- */
  async selectCongregation(id) {
    // Finish saving the current congregation first; whatever can't be sent stays
    // marked unsaved in its own cache and is replayed when it is next opened.
    if (this.congId && this.congId !== String(id)) {
      await this._flushAll();
      this._timers.forEach((tm) => clearTimeout(tm));
      this._timers.clear(); this._pending.clear();
    }
    this.congId = String(id);
    localStorage.setItem("jw_cong", this.congId);
    const m = this.memberships.find((x) => String(x.congregation.id) === this.congId);
    this.congregation = m ? m.congregation : (await api.getCongregation(id));
    this.permissions = m ? m.permissions : {};
    // The signed-in member's English name (from their access record), used to map
    // them to a publisher so the dashboard can show their own assignments.
    this.memberNameEn = (m && m.nameEn) || null;
    await this._loadDocs();
    this._emit();
  }

  async _loadDocs() {
    // Optimistically hydrate from cache first so the UI is instant offline.
    for (const kind of KINDS) {
      const cached = this._readCache(kind);
      this.docs[kind] = cached != null ? cached : defaultFor(kind);
    }
    setTexts(this.docs.meta && this.docs.meta.texts);
    try {
      const all = await api.getAllData(this.congId);
      for (const kind of KINDS) {
        const dirty = this._dirtyBase(kind);
        if (dirty) {
          // Edits made here never reached the server → replay them on top of
          // the server's current copy instead of letting it overwrite them.
          const merged = mergeDoc(dirty.base, this.docs[kind], all ? all[kind] : null);
          this._setDirty(kind, all && kind in all ? all[kind] : defaultFor(kind), true);
          this.docs[kind] = merged; this._writeCache(kind, merged);
          this._queueSave(kind, merged);
        } else if (all && kind in all) { this.docs[kind] = all[kind]; this._writeCache(kind, all[kind]); }
      }
      setTexts(this.docs.meta && this.docs.meta.texts);
      this._setSync(this._pending.size ? "saving" : "online");
    } catch (e) {
      this._setSync(e.status === 0 ? "offline" : "error");
    }
  }

  /* ---- documents ------------------------------------------------------ */
  get(kind) { return this.docs[kind] != null ? this.docs[kind] : defaultFor(kind); }

  set(kind, doc) {
    const before = this.get(kind);
    this._setDirty(kind, before);   // remember the pre-edit copy (first edit only)
    this.docs[kind] = doc;
    if (kind === "meta") setTexts(doc && doc.texts);
    this._writeCache(kind, doc);
    if (this.onChange) this.onChange(kind, before, doc);    // the history of changes
    this._emit();
    this._queueSave(kind, doc);
  }
  // The server's copy of some documents, unless something here still has to be saved.
  async refresh(kinds) {
    const congId = this.congId; let news = false;
    await Promise.all(kinds.map(async (kind) => {
      await this._flush(kind);
      if (this._pending.has(kind) || this._inflight.has(kind)) return;
      let doc; try { doc = await api.getData(congId, kind); } catch { return; }     // offline: what is here has to do
      if (this.congId !== congId || this._pending.has(kind) || JSON.stringify(doc) === JSON.stringify(this.docs[kind])) return;
      this.docs[kind] = doc != null ? doc : defaultFor(kind); this._writeCache(kind, this.docs[kind]); news = true;
      if (kind === "meta") setTexts(this.docs.meta.texts);
    }));
    if (news) this._emit();
  }

  _queueSave(kind, doc) {
    this._pending.set(kind, doc);
    clearTimeout(this._timers.get(kind));
    this._setSync("saving");
    this._timers.set(kind, setTimeout(() => this._flush(kind), 600));
  }
  async _flush(kind) {
    // One PUT per kind at a time, so an older copy can never land after a newer one.
    if (!this._pending.has(kind) || this._inflight.has(kind)) return;
    const doc = this._pending.get(kind), congId = this.congId;
    this._inflight.add(kind);
    try {
      await api.putData(congId, kind, doc);
      if (this.congId === congId) {
        // Only clear what was actually sent: an edit made while the request was
        // on the wire is newer and still has to go out.
        if (this._pending.get(kind) === doc) { this._pending.delete(kind); this._clearDirty(kind); }
        else this._setDirty(kind, doc, true);
        this._setSync(this._pending.size ? "saving" : "online");
      }
    } catch (e) {
      // Refused outright (no permission / bad data) → retrying can't help.
      const refused = e.status >= 400 && e.status < 500 && ![401, 408, 429].includes(e.status);
      if (refused && this._pending.get(kind) === doc) { this._pending.delete(kind); this._clearDirty(kind); }
      this._setSync(e.status === 0 ? "offline" : "error");
      if (!refused) this._retryLater();
      return;
    } finally { this._inflight.delete(kind); }
    if (this._pending.has(kind) && this.congId === congId) await this._flush(kind);
  }
  _retryLater() {
    clearTimeout(this._retry);
    this._retry = setTimeout(() => this._flushAll(), 30000);
    if (this._retry && this._retry.unref) this._retry.unref();
  }
  async _flushAll() { for (const k of [...this._pending.keys()]) await this._flush(k); }

  /* ---- permissions ---------------------------------------------------- */
  isOwner() { return this.congregation && this.email === (this.congregation.ownerEmail || "").toLowerCase(); }
  // The owner, or a member with the admin role: everything except the owner's own access.
  isAdmin() { return !!(this.isOwner() || (this.permissions && this.permissions.admin === true)); }
  can(area, action = "view") {
    if (this.isAdmin()) return true;
    const p = this.permissions[area];
    return !!(p && p[action]);
  }
  canViewKind(kind) {
    if (["publishers", "groups", "meta"].includes(kind)) return true;
    return this.can(kind, "view");
  }
  canEditKind(kind) {
    if (this.isAdmin()) return true;
    if (kind === "meta") return false;      // settings and wording
    if (["publishers", "groups"].includes(kind)) return Object.values(this.permissions).some((p) => p && p.edit);
    return this.can(kind, "edit");
  }
  // "Read" = at-least-view access to a kind's data. The owner reads everything;
  // publishers/groups/meta are shared reference data everyone reads; otherwise the
  // member must have an access entry granting view (edit implies view) on that area.
  canReadKind(kind) {
    if (this.isAdmin()) return true;
    if (["publishers", "groups", "meta"].includes(kind)) return true;
    const p = this.permissions[kind];
    return !!(p && (p.view || p.edit));
  }

  /* ---- cache ---------------------------------------------------------- */
  _ck(kind) { return `jw:${this.congId}:${kind}`; }
  _readCache(kind) { try { const v = localStorage.getItem(this._ck(kind)); return v ? JSON.parse(v) : null; } catch { return null; } }
  _writeCache(kind, doc) { try { localStorage.setItem(this._ck(kind), JSON.stringify(doc)); } catch {} }

  // Unsaved-edit marker, kept in localStorage so it survives a reload. Holds the
  // server copy the edits were made against (see mergeDoc). `force` re-bases it.
  _dk(kind) { return `jw:${this.congId}:dirty:${kind}`; }
  _dirtyBase(kind) { try { const v = localStorage.getItem(this._dk(kind)); return v ? JSON.parse(v) : null; } catch { return null; } }
  _setDirty(kind, base, force = false) {
    try { if (force || !localStorage.getItem(this._dk(kind))) localStorage.setItem(this._dk(kind), JSON.stringify({ base })); } catch {}
  }
  _clearDirty(kind) { try { localStorage.removeItem(this._dk(kind)); } catch {} }

  /* ---- pub/sub -------------------------------------------------------- */
  subscribe(fn) { this._subs.add(fn); return () => this._subs.delete(fn); }
  _emit() { this._subs.forEach((fn) => fn()); }
  onSync(fn) { this._syncSubs.add(fn); return () => this._syncSubs.delete(fn); }
  _setSync(s) { this.sync = s; this._syncSubs.forEach((fn) => fn(s)); }
}

export const store = new Store();
export const uid = (p = "x") => `${p}${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
