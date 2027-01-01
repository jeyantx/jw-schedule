// ============================================================================
// API — thin fetch wrapper around the Catalyst AppSail. Sends the sign-in pass
// the server gave out after checking Google's token (X-Session); the server reads
// who you are from that and nothing else. Throws ApiError with a status so
// callers can distinguish 401/403/offline.
// ============================================================================
import { CONFIG } from "./config.js";

export class ApiError extends Error {
  constructor(message, status) { super(message); this.name = "ApiError"; this.status = status; }
}

let session = null, onSignedOut = null;
export const setApiSession = (pass) => { session = pass; };
// Called when the server no longer accepts the pass (expired, or never had one).
export const onSessionEnded = (fn) => { onSignedOut = fn; };

async function request(method, path, body, { raw = false, timeout = 45000 } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  let res;
  try {
    res = await fetch(CONFIG.api + path, {
      method,
      headers: {
        ...(session ? { "X-Session": session } : {}),
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      body: body !== undefined ? (typeof body === "string" ? body : JSON.stringify(body)) : undefined,
      signal: ctrl.signal,
    });
  } catch (e) {
    clearTimeout(timer);
    throw new ApiError(e.name === "AbortError" ? "Request timed out" : "Network unavailable", 0);
  }
  clearTimeout(timer);
  if (res.status === 401 && path !== "/auth/google" && onSignedOut) onSignedOut();

  if (raw) {
    if (!res.ok) throw new ApiError(await safeText(res), res.status);
    return res;
  }
  const text = await res.text();
  const data = text ? safeJson(text) : null;
  if (!res.ok) {
    const msg = (data && data.error) || text || `HTTP ${res.status}`;
    throw new ApiError(msg, res.status);
  }
  return data;
}

const safeJson = (t) => { try { return JSON.parse(t); } catch { return t; } };
const safeText = async (r) => { try { return await r.text(); } catch { return `HTTP ${r.status}`; } };

export const api = {
  // Google's credential → { session, email, name }
  signIn: (credential) => request("POST", "/auth/google", { credential }),
  me: () => request("GET", "/me"),
  createCongregation: (name) => request("POST", "/congregations", { name }),
  getCongregation: (id) => request("GET", `/congregations/${id}`),
  listAccess: (id) => request("GET", `/congregations/${id}/access`),
  grantAccess: (id, email, permissions, nameEn) => request("POST", `/congregations/${id}/access`, { email, permissions, nameEn }),
  revokeAccess: (id, targetEmail) => request("DELETE", `/congregations/${id}/access?targetEmail=${encodeURIComponent(targetEmail)}`),
  // wol.jw.org HTML proxy — returns the raw page text (raw mode → Response).
  wolFetch: async (path) => (await request("GET", `/wol/fetch?path=${encodeURIComponent(path)}`, undefined, { raw: true })).text(),
  // Async batch: submit up to 20 paths → {jobId, total}; the backend fetches them
  // on a background thread (surviving the ~60s request cap). Poll wolBatchStatus.
  wolBatch: (paths) => request("POST", "/wol/batch", { paths }),
  // Poll a batch → {done,total,finished,errors, results (bodies) once finished}.
  // A 410 (ApiError.status===410) means the instance restarted → caller resubmits.
  wolBatchStatus: (jobId) => request("GET", `/wol/batch/${encodeURIComponent(jobId)}`),
  // wol image proxy → a Blob (used to embed thumbnails as data: URIs at export,
  // since the remote PDF renderer can't hotlink wol thumbnails). `path` is the
  // part after wol.jw.org (a full https://wol.jw.org/... URL is accepted too).
  wolImage: async (path) => {
    const p = String(path).replace(/^https?:\/\/wol\.jw\.org\//i, "");
    const res = await request("GET", `/wol/image?path=${encodeURIComponent(p)}`, undefined, { raw: true, timeout: 60000 });
    return res.blob();
  },
  getAllData: (id) => request("GET", `/congregations/${id}/data`),
  getData: (id, kind) => request("GET", `/congregations/${id}/data/${kind}`),
  putData: (id, kind, doc) => request("PUT", `/congregations/${id}/data/${kind}`, doc),
  // PDF: returns a Blob. marginMm (0..50) is applied evenly to all four sides
  // by the backend; omitted → backend default (10mm).
  pdf: async (html, { landscape = true, format = "A4", marginMm, filename = "schedule" } = {}) => {
    const body = { html, landscape, format, filename };
    if (marginMm != null) body.marginMm = marginMm;
    const res = await request("POST", "/pdf", body, { raw: true, timeout: 90000 });
    return res.blob();
  },
  // Image (PNG): returns a Blob. width is the viewport px (default 1120, backend clamps
  // 320..2400); fullPage (default true) captures the board's full scroll height.
  image: async (html, { width, fullPage, filename = "schedule" } = {}) => {
    const body = { html, filename };
    if (width != null) body.width = width;
    if (fullPage != null) body.fullPage = fullPage;
    const res = await request("POST", "/image", body, { raw: true, timeout: 90000 });
    return res.blob();
  },
};
