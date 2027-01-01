// There is no build step, so nothing else catches a module that doesn't parse
// (a broken view means a blank app). Syntax-check every shipped file.
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readdirSync } from "node:fs";
const root = new URL("../js/", import.meta.url).pathname;
test("every js module parses", () => {
  for (const f of readdirSync(root, { recursive: true }).filter((x) => x.endsWith(".js")))
    assert.doesNotThrow(() => execFileSync(process.execPath, ["--check", root + f], { stdio: "pipe" }), f);
});
