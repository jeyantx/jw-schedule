import "./_env.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { isBotCheck, fetchMonthPrograms } from "../js/features/wol.js";
import { api } from "../js/api.js";

const PAGE = `<!DOCTYPE html><html><head><title></title><script>window.awsWafCookieDomainList = [];window.gokuProps = {};</script></head></html>`;

test("a bot-check page is recognised, a workbook page is not", () => {
  assert.equal(isBotCheck(PAGE), true);
  assert.equal(isBotCheck("<html><body>January 5-11 <img src='/x'></body></html>"), false);
  assert.equal(isBotCheck(""), false);
});

test("a blocked lookup fails with a clear reason and is retried next time", async () => {
  const was = api.wolFetch; let calls = 0;
  api.wolFetch = async () => { calls++; return PAGE; };
  try {
    for (let i = 1; i <= 2; i++) {
      await assert.rejects(fetchMonthPrograms(new Date(2031, 0, 1)), (e) => e.code === "wol_blocked");
      assert.equal(calls, i);
    }
  } finally { api.wolFetch = was; }
});
