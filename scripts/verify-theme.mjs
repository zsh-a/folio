import { closeTopBar, openTopBar, openWorkspaceOptions } from "./lib/topbar.mjs";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";

const origin = new URL(process.env.BASE_URL ?? "http://127.0.0.1:5199").origin;
const browser = await chromium.launch({ args: ["--disable-dev-shm-usage"] });
const context = await browser.newContext({ colorScheme: "light" });
const page = await context.newPage();
const errors = [];
page.on("pageerror", (error) => errors.push(String(error)));
const theme = async (value) => {
  await page.waitForFunction(
    (expected) => document.documentElement.dataset.theme === expected,
    value,
  );
  const paper = await page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue("--color-bg").trim(),
  );
  assert.ok(paper);
  assert.equal(await page.locator('meta[name="theme-color"]').getAttribute("content"), paper);
};
// New knowledge sync UX: the dialog opens from the sync status popover.
const openSyncSettings = async (target) => {
  await closeTopBar(target);
  const trigger = target.locator(".knowledge-status-trigger");
  const popover = target.locator(".knowledge-sync-popover");
  await trigger.click();
  await popover.waitFor();
  await popover.getByRole("button", { name: /^(设置同步|同步设置…)$/u }).click();
  const dialog = target.getByRole("dialog", { name: "同步设置", exact: true });
  await dialog.waitFor();
  return dialog;
};
try {
  await mkdir("scripts/shots", { recursive: true });
  await page.goto(`${origin}/knowledge`);
  const picker = page.getByRole("group", { name: "外观主题" });
  const choice = (value) =>
    picker.getByRole("radio", {
      name: { system: "跟随系统", light: "浅色", dark: "深色" }[value],
      exact: true,
    });
  await openWorkspaceOptions(page);
  await picker.waitFor();
  await theme("light");
  assert(await choice("system").isChecked());
  await page.emulateMedia({ colorScheme: "dark" });
  await theme("dark");
  await openWorkspaceOptions(page);
  await choice("light").check();
  await theme("light");
  await page.reload();
  await openWorkspaceOptions(page);
  await picker.waitFor();
  await theme("light");
  assert(await choice("light").isChecked());
  const other = await context.newPage();
  // A same-origin document can change preferences without taking the workspace's OPFS lock.
  await other.goto(`${origin}/icons/reader-icon-192.svg`);
  await other.evaluate(() => localStorage.setItem("folio/theme", "dark"));
  await theme("dark");
  await other.close();
  // Reading preferences and the note editor must share one state.
  await page.getByRole("tab", { name: "阅读与编辑", exact: true }).click();
  await page
    .getByRole("group", { name: "正文字号" })
    .getByRole("button", { name: "大", exact: true })
    .click();
  await page.keyboard.press("Escape");
  await closeTopBar(page);
  await page.getByRole("button", { name: "新建笔记", exact: true }).click();
  await page.getByLabel("笔记标题", { exact: true }).fill("主题与同步");
  await page.locator('.knowledge-editor[data-reading-size="large"]').waitFor();
  await openWorkspaceOptions(page);
  await page.getByRole("tab", { name: "阅读与编辑", exact: true }).click();
  await page.getByRole("button", { name: "恢复默认排版" }).click();
  await page.keyboard.press("Escape");
  await page.locator('.knowledge-editor[data-reading-size="standard"]').waitFor();
  // On phones the sync status lives with the active note's metadata.
  for (const mode of ["light", "dark"]) {
    await openWorkspaceOptions(page);
    await choice(mode).check();
    await theme(mode);
    await page.keyboard.press("Escape");
    await closeTopBar(page);
    for (const viewport of [
      { width: 1440, height: 960 },
      { width: 375, height: 812 },
      { width: 812, height: 375 },
    ]) {
      await page.setViewportSize(viewport);
      await page.emulateMedia({ reducedMotion: "reduce" });
      // The phone document has its own toolbar; global navigation lives on the list.
      const bar =
        viewport.width <= 720 ? page.locator(".knowledge-toolbar") : await openTopBar(page);
      assert.ok(await bar.evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
      const dialog = await openSyncSettings(page);
      assert.ok(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
      await page.screenshot({ path: `scripts/shots/theme-${mode}-${viewport.width}.png` });
      if (viewport.width === 375) {
        const largeText = await page.addStyleTag({
          content:
            ".knowledge-dialog :is(p, label, input, button, span) { font-size: 24px !important; }",
        });
        assert.ok(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
        await largeText.evaluate((element) => element.remove());
      }
      await page.keyboard.press("Escape");
    }
    await page.setViewportSize({ width: 1440, height: 960 });
  }
  await openWorkspaceOptions(page);
  await choice("system").check();
  await page.emulateMedia({ colorScheme: "light" });
  await theme("light");
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException("blocked", "SecurityError");
    };
  });
  await openWorkspaceOptions(page);
  await choice("dark").check();
  await theme("dark");
  await page.getByRole("status").filter({ hasText: "无法保存" }).waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "theme verification PASSED: system changes, persistence, cross-tab, storage failure, light/dark dialogs, mobile and landscape",
  );
} finally {
  await browser.close();
}
