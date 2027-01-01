// Every export fits its A4 page: scaled down when full, up when nearly empty.
import "./_env.mjs";
import test from "node:test";
import assert from "node:assert/strict";
const { chooseScale, pageBox, fitForPrint } = await import("../js/features/printFit.js");
const { renderClmSheet } = await import("../js/features/clmTemplate.js");

// text of a fixed area that re-flows: narrower → taller and more lines
const text = (area, lineH = 20) => (w) => { const lines = Math.ceil(area / w); return { h: lines * lineH, lines }; };
const box = pageBox(true, 6);

test("the page box is A4 inside its margins", () => {
  assert.ok(box.w > 1060 && box.w < 1077 && box.h > 730 && box.h < 748);
  assert.ok(pageBox(false, 6).h > pageBox(false, 6).w);
});
test("a full board shrinks just enough, a small one grows, a hopeless one keeps its size", () => {
  const big = chooseScale({ box, base: 1072, at: text(1072 * 48) });
  assert.ok(big < 1 && big > 0.75 && text(1072 * 48)(box.w / big).h * big <= box.h, String(big));
  const small = chooseScale({ box, base: 1072, at: () => ({ h: 200, lines: 8 }) });
  assert.ok(small > 1.25, String(small));
  assert.equal(chooseScale({ box, base: 1072, at: () => ({ h: 5000, lines: 300 }) }), null);
});
test("growing stops before names start to wrap", () => {
  const z = chooseScale({ box, base: 1072, at: (w) => ({ h: 200, lines: w < 1000 ? 9 : 8 }) });
  assert.ok(box.w / z >= 1000, String(z));
});
test("without a browser the html goes out unchanged", async () => assert.equal(await fitForPrint("<p>x</p>"), "<p>x</p>"));

test("midweek: weeks with 3, 4 and 5 student parts keep the band at its height", () => {
  const week = (n) => ({ date: "d", chairman: "", treasures: [{ min: 10, text: "a" }], ministry: Array.from({ length: n }, (_, i) => ({ min: 3, student: `s${i}`, ...(i % 2 ? {} : { assistant: `a${i}` }) })), living: [{ min: 15, text: "l" }], cbs: {} });
  const html = renderClmSheet({ title: "t", month: "m", weeks: [week(3), week(5), week(4)] });
  const band = html.slice(html.lastIndexOf('class="section ministry"'), html.indexOf('class="sec-icon living"'));
  const rows = [...band.matchAll(/<tr style="height:([\d.]+)px">(.*?)<\/tr>/gs)];
  const total = rows.reduce((s, r) => s + +r[1], 0);
  assert.ok(Math.abs(total - 5 * 51.3) < 1, String(total));
  assert.ok(rows.every((r) => +r[1] > 5), "no row thinner than a table row can be");
  for (const n of [3, 5, 4]) for (let i = 0; i < n; i++) assert.ok(band.includes(`>s${i}<`));
});
