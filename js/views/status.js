// One-line month status for a schedule's toolbar: "3 of 5 dates ready · 2 to fill".
import { el } from "../ui.js";

export function statusText(items, lang) {
  const ta = lang === "ta", n = items.length, done = items.filter((i) => i.state === "done").length;
  if (!n) return null;
  const left = n - done;
  return el("p", { class: "status" },
    el("span", { class: "meter", "aria-hidden": "true" }, items.map((i) => el("i", { class: i.state }))),
    left === 0 ? (ta ? `${n} தேதிகளும் தயார்` : `All ${n} dates ready`)
      : ta ? `${n} தேதிகளில் ${done} தயார்` : `${done} of ${n} dates ready`);
}
