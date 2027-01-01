// ============================================================================
// CONFIG — backend endpoint, domain constants (roles, areas, sections), i18n.
// ============================================================================

// API base — mirrors clipboard's proven pattern:
//   • Local dev  → "" (relative). Run `./gradlew bootRun` (serves BOTH the app and the API at
//                  http://localhost:3000) so it's same-origin ⇒ no CORS.
//   • Production → absolute AppSail URL. The GitHub Pages front-end calls it cross-origin; CORS is
//                  granted by the AppSail project's Authorized Domains (whitelist the exact Pages
//                  origin, e.g. https://<user>.github.io).
// Override anytime with ?api=<url>.
const APPSAIL = "https://jwschedule.development.catalystappsail.in";
const IS_LOCAL = ["localhost", "127.0.0.1"].includes(location.hostname);
const DEFAULT_API = IS_LOCAL ? "" : APPSAIL;

// ⬇️  Paste your Google OAuth **Web** client ID here to enable Google Sign-In.
//     Looks like:  1234567890-abc123.apps.googleusercontent.com
//     Create it in Google Cloud Console → Credentials → OAuth client (Web),
//     and add your site to "Authorized JavaScript origins" (e.g. https://<user>.github.io
//     and http://localhost:4599 for local dev). No client secret is needed client-side.
const GOOGLE_CLIENT_ID = "676359943294-ou7kj3rvn9n54hgvqbtmvbaq5hfdl2jq.apps.googleusercontent.com";

export const CONFIG = {
  api: (new URLSearchParams(location.search).get("api")
        || localStorage.getItem("jw_api")
        || DEFAULT_API).replace(/\/$/, ""),
  // Precedence: ?gcid= URL param → localStorage → the constant above.
  googleClientId: (new URLSearchParams(location.search).get("gcid")
        || localStorage.getItem("jw_google_client_id")
        || GOOGLE_CLIENT_ID),
};

// Permission areas — each with independent view/edit.
export const AREAS = ["clm", "weekend", "av", "cleaning", "fsm", "attendant"];

// Data documents kept per congregation (stored server-side as JSON per kind).
export const KINDS = ["publishers", "groups", "clm", "weekend", "av", "cleaning", "fsm", "attendant", "meta"];

// Midweek sections in order (their headings are in words.js).
export const CLM_SECTIONS = [
  { key: "treasures", icon: "gem", cls: "treasures" },
  { key: "apply", icon: "sprout", cls: "apply" },
  { key: "living", icon: "flame", cls: "living" },
];

// A discussion among the ministry parts goes to those marked for the Living parts.
export const markedAs = (role) => (role === "clm.discussion" ? "clm.living" : role);

// Assignment roles a publisher can be qualified for, grouped by area
// (names in words.js, read with roleLabel). Audio / video has none: any brother can do any part.
export const ROLES = [
  { key: "clm.chairman",      area: "clm" },
  { key: "clm.prayer",        area: "clm" },
  { key: "clm.treasures",     area: "clm" },
  { key: "clm.gems",          area: "clm" },
  { key: "clm.student",       area: "clm" },
  { key: "clm.living",        area: "clm" },
  { key: "clm.cbs.conductor", area: "clm" },
  { key: "clm.cbs.reader",    area: "clm" },
  { key: "weekend.chairman",  area: "weekend" },
  { key: "weekend.talk",      area: "weekend" },
  { key: "weekend.wt.conductor", area: "weekend" },
  { key: "weekend.wt.reader", area: "weekend" },
  { key: "cleaning.incharge", area: "cleaning" },
  { key: "fsm.conductor",     area: "fsm" },
  { key: "attendant.attendant", area: "attendant" },
];
