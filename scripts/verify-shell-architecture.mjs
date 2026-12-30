import { openWorkspaceOptions } from "./lib/topbar.mjs";
import assert from "node:assert/strict";
import { chromium } from "playwright";

const origin = new URL(process.env.BASE_URL ?? "http://127.0.0.1:5199").origin;
const browser = await chromium.launch({ args: ["--disable-dev-shm-usage"] });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(origin, { waitUntil: "networkidle" });
  const open = async (name) => {
    await openWorkspaceOptions(page);
    await page.getByRole("button", { name: "打开命令面板", exact: true }).click();
    await page.getByLabel("搜索命令", { exact: true }).fill(name);
    await page
      .getByLabel("命令面板", { exact: true })
      .getByRole("option", { name: new RegExp(`^打开 ${name}(?:\\s|$)`) })
      .click();
  };
  const theme = () =>
    page.evaluate(() => {
      const body = getComputedStyle(document.body);
      const topbar = getComputedStyle(document.querySelector(".workspace-rail"));
      return {
        background: body.backgroundColor,
        font: body.fontFamily,
        accent: topbar.getPropertyValue("--color-accent"),
        color: topbar.color,
      };
    });
  const initial = await theme();
  for (const [name, selector] of [
    ["媒体字幕", ".media-studio"],
    ["票据生成", ".docgen-studio"],
  ]) {
    await open(name);
    await page.locator(selector).waitFor();
    assert.deepEqual(await theme(), initial, `${name} must not override the host theme`);
  }
  assert.deepEqual(errors, []);
  console.log("Shell architecture verification PASSED");
} finally {
  await browser.close();
}
