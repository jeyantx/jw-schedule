// ============================================================================
// STUDENT-PORTION BOOKKEEPING — ND (Not Done) records + volunteer flags.
//
// Mirrors the congregation's tracking-sheet legend:
//   M → Main (student)   A → Assistant   V → Volunteer   ND → Not Done
//
// Why ND exists: when a student portion is reassigned, the person who was
// originally down for it would otherwise vanish from the record and look as
// though they never had a turn. Marking them ND keeps the history visible in
// the Student Portions matrix (and in its Count column) WITHOUT counting as a
// completed assignment — intelligence.js never sees ND rows, so the suggestion
// ranking still treats them as due for a real turn.
//
// Shape added to a student part:
//   {
//     assignee: "p1", assistant: "p2",
//     vol: { assignee: true },                       // holders who volunteered
//     nd:  [ { id: "p9", slot: "assignee", vol: true } ]   // replaced, recorded
//   }
// Both keys are omitted entirely when empty, so untouched parts stay byte-clean.
//
// Pure functions over plain part objects — no DOM, no store. Mutators take an
// already-cloned part (the views clone the week before committing).
// ============================================================================

export const ND_CODE = "ND";
export const SLOTS = ["assignee", "assistant"];

// The student part's code, read from its title ("Following Up", "மறுபடியும் சந்திப்பது"…).
export function portionType(title) {
  const t = title.toLowerCase();
  if (/starting a conversation/.test(t) || /பேச ஆரம்பி/.test(title)) return "SC";
  if (/following up/.test(t) || /மறுபடியும் சந்திப்/.test(title)) return "FU";
  if (/making disciples/.test(t) || /சீஷர்களை உருவாக்/.test(title)) return "MD";
  if (/explaining your beliefs/.test(t) || /நம்பிக்கைகளை விளக்/.test(title)) return "EB";
  if (/^talk\b/.test(t) || /^பேச்சு/.test(title)) return "T";
  return null;                                                   // a discussion or video: no student code
}
// Some weeks have a discussion with the audience among the ministry parts. An
// appointed brother leads it; it is nobody's student part. Older weeks carry only
// its title, no code.
export const isDiscussion = (part) => !!part && (part.type === "D" || (!part.type && !part.assistant && !!part.title && !portionType(part.title)));

// Which parts are "student portions" (the ones the matrix tracks): the apply
// section's parts except a discussion, plus the 4-min Bible Reading at treasures[2].
export function isStudentPart(secKey, idx, part = null) {
  if (secKey === "apply") return !isDiscussion(part);
  if (secKey === "treasures") return idx === 2;
  return false;
}

// Bible Reading has no assistant slot.
export const slotsFor = (secKey) => (secKey === "apply" ? SLOTS : ["assignee"]);

// The matrix code for a part: its portion type, "BR" for the Bible Reading,
// "S" for an apply part with no type set.
export const codeFor = (part, secKey) =>
  secKey === "treasures" ? "BR" : (part && part.type) || "S";

export const roleFor = (slot) => (slot === "assistant" ? "a" : "m");

/* ---------------------------------- reads --------------------------------- */

export const ndList = (part) => (Array.isArray(part && part.nd) ? part.nd : []);

export const isVolunteer = (part, slot) => !!(part && part.vol && part.vol[slot] === true);

// ND entries recorded against one publisher on this part.
export const ndFor = (part, pubId) => ndList(part).filter((r) => r && r.id === pubId);

export const hasNd = (part, pubId, slot = null) =>
  ndList(part).some((r) => r && r.id === pubId && (slot == null || r.slot === slot));

/* -------------------------------- mutators -------------------------------- */

// Record `pubId` as Not Done on this part. No-op when that exact (id, slot)
// pair is already recorded, so re-running an import or double-clicking the
// action can't create duplicate chips.
export function addNd(part, slot, pubId, { vol = false } = {}) {
  if (!part || !pubId) return part;
  const list = ndList(part).slice();
  if (list.some((r) => r.id === pubId && r.slot === slot)) return part;
  const rec = { id: pubId, slot };
  if (vol) rec.vol = true;
  list.push(rec);
  part.nd = list;
  return part;
}

// Drop one ND record. Matches on (id, slot) — or on id alone when slot is null.
// Removes the `nd` key entirely once the list empties.
export function removeNd(part, pubId, slot = null) {
  if (!part) return part;
  const list = ndList(part).filter((r) => !(r.id === pubId && (slot == null || r.slot === slot)));
  if (list.length) part.nd = list;
  else delete part.nd;
  return part;
}

// Flag (or unflag) the person currently holding `slot` as a last-minute
// volunteer. Deletes the `vol` map once nothing in it is true.
export function setVolunteer(part, slot, on) {
  if (!part) return part;
  const vol = { ...(part.vol || {}) };
  if (on) vol[slot] = true;
  else delete vol[slot];
  if (Object.keys(vol).length) part.vol = vol;
  else delete part.vol;
  return part;
}

// Apply a reassignment in one step: optionally record the outgoing person as
// ND, write the incoming person, and set/clear their volunteer flag.
// `prevId` is read from the part when not supplied.
export function reassign(part, slot, nextId, { markNd = false, volunteer = false } = {}) {
  if (!part) return part;
  const prevId = part[slot] || null;
  if (markNd && prevId && prevId !== nextId) {
    addNd(part, slot, prevId, { vol: isVolunteer(part, slot) });
  }
  part[slot] = nextId || null;
  // A cleared slot can't hold a volunteer flag; a new person starts unflagged.
  setVolunteer(part, slot, !!nextId && volunteer);
  // Assigning someone who was previously ND on this very part means they did
  // it after all — drop the stale ND so they aren't double-counted.
  if (nextId) removeNd(part, nextId, slot);
  return part;
}
