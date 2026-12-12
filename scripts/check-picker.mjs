// Optional browser regression check. See README for setup.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { Session } from "../src/game/engine.js";

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
  channel: process.env.CHROME_PATH ? undefined : "chrome",
});
try {
  const page = await browser.newPage({ viewport: { width: 375, height: 667 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const save = new Session({}, "normal", { seed: 2 }).save();
  await page.addInitScript(
    (snapshot) => localStorage.setItem("yukkuri-mahjong-session-v1", snapshot),
    save,
  );
  await page.goto(new URL("../yukkuri-mahjong.html", import.meta.url).href);
  await page.getByText("候補を比べる", { exact: true }).click();
  await page.getByText(/^比較する牌を選ぶ/).click();
  const panel = page.locator(".compare-picker .analysis");
  const field = (name) => panel.getByLabel(name, { exact: true });
  const remove = () =>
    page.locator('.pick-list [aria-pressed="true"]').first().click();
  const add = () =>
    page.locator('.pick-list [aria-pressed="false"]').first().click();
  const summary = panel.locator(":scope > summary");
  await summary.click();
  await field("乱数シード").fill("123");
  await field("候補ごとの試行数").selectOption("100");
  await field("比べる内容").selectOption("defense");
  await add();
  assert.ok(await panel.evaluate((el) => el.open));
  assert.equal(await field("比べる内容").inputValue(), "defense");
  await field("比べる内容").selectOption("discard");
  await remove();
  await remove();
  assert.ok(await panel.getByText("解析開始", { exact: true }).isDisabled());
  await add();
  assert.equal(await field("乱数シード").inputValue(), "123");
  assert.equal(await field("候補ごとの試行数").inputValue(), "100");
  await summary.click();
  const quick = page.locator(".quick-run");
  await quick.click();
  await panel.locator(".mc-table").waitFor();
  await add();
  assert.equal(await panel.locator(".mc-table, progress").count(), 0);
  assert.equal(await field("乱数シード").inputValue(), "123");
  assert.equal(await field("候補ごとの試行数").inputValue(), "100");
  await field("候補ごとの試行数").selectOption("30");
  await quick.click();
  await panel.getByText(/解析完了/).waitFor({ timeout: 90000 });
  const headers = (selector) =>
    page.locator(selector + " thead th").allTextContents();
  const expected = (await headers(".compare-picker > .cut-table"))
    .slice(1)
    .map((label) => label.replace(/^\d+\s*/, "") + "切り");
  assert.equal(expected.length, 3);
  assert.deepEqual((await headers(".mc-table")).slice(1), expected);
  assert.ok(
    await page.getByText("この牌を捨てる", { exact: true }).isDisabled(),
  );
  await remove();
  assert.equal(await panel.locator(".mc-table, progress").count(), 0);
  assert.deepEqual(errors, []);
  console.log(
    "比較牌の変更・設定保持・解析の中止と再計算・結果の並びを確認しました。",
  );
} finally {
  await browser.close();
}
