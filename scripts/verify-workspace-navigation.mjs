import assert from "node:assert/strict";
import { launchEphemeralBrowser, ensureShots } from "./lib/browser.mjs";
import { openWorkspaceOptions } from "./lib/topbar.mjs";

const origin = new URL(process.env.BASE_URL ?? "http://localhost:5199").origin;
const shots = ensureShots();
const browser = await launchEphemeralBrowser({ headless: true });
const context = await browser.newContext({ viewport: { width: 1366, height: 768 } });
const page = await context.newPage(),
  errors = [];
page.on("pageerror", (error) => errors.push(error.message));
const surface = () => page.locator(".studio-navigation-surface");
const entrance = () => page.getByRole("button", { name: "展开工作区导航", exact: true });
const hidden = () => surface().waitFor({ state: "hidden" });
const focused = (name) =>
  page.waitForFunction(
    (label) => document.activeElement?.getAttribute("aria-label") === label,
    name,
  );
// Layout must not depend on the live quote feed or a late font swap.
async function openMarket(target) {
  await target.goto(`${origin}/markets?view=sectors&layer=rotation`, {
    waitUntil: "domcontentloaded",
  });
  await target.locator(".ma-header").waitFor();
  await target.evaluate(async () => {
    await document.fonts.ready;
  });
}
const geometry = () => page.locator(".ma-header").boundingBox();
const close = async () => {
  await page.getByRole("button", { name: "收起工作区导航", exact: true }).click();
  await hidden();
};
const command = async (name) => {
  await page.keyboard.press("Control+k");
  const dialog = page.getByRole("dialog", { name: "命令面板", exact: true });
  await dialog.getByLabel("搜索命令").fill(name);
  await dialog.locator(".studio-command-row").filter({ hasText: name }).click();
};
try {
  await page.goto(origin, { waitUntil: "networkidle" });
  assert.equal(await page.locator(".workspace-rail [data-rail-app]").count(), 4);
  assert.equal(await entrance().count(), 1);
  // Actions run once; returning from settings or another app keeps the same note.
  await page.getByRole("button", { name: "新建笔记", exact: true }).click();
  await page.waitForURL((url) => url.pathname === "/knowledge" && url.searchParams.has("note"));
  const note = page.url();
  await page.locator(".knowledge-title").first().fill("工作区导航测试");
  await page.locator('.workspace-rail [data-rail-app="reader"]').click();
  await page.waitForURL(
    (url) => url.pathname === "/reader" && url.searchParams.get("view") === "shelf",
  );
  await page.keyboard.press("Alt+3");
  await page.waitForURL(note);
  for (const [entry, title] of [
    ["知识库同步", "同步设置"],
    ["恢复 ZIP 备份", "恢复备份"],
  ]) {
    const settings = await openWorkspaceOptions(page);
    await settings.getByRole("tab", { name: "同步与备份" }).click();
    await settings.getByRole("button", { name: new RegExp("^" + entry) }).click();
    const modal = page.getByRole("dialog", { name: title, exact: true });
    await modal.waitFor();
    await page.waitForURL(note);
    await page.keyboard.press("Escape");
    await modal.waitFor({ state: "hidden" });
  }
  await page.keyboard.press("Alt+0");
  await page.getByRole("button", { name: "新建画布", exact: true }).click();
  await page.waitForURL((url) => url.pathname === "/diagram" && url.searchParams.has("diagram"));
  const canvas = page.url();
  await page.locator('.workspace-rail [data-rail-app="knowledge"]').click();
  await page.getByRole("main", { name: "笔记库" }).waitFor();
  await page.getByRole("button", { name: "工作区导航测试", exact: true }).click();
  await page.waitForURL(note);
  await page.locator('.workspace-rail [data-rail-app="diagram"]').click();
  await page.waitForURL(canvas);

  // A live canvas must survive eviction from the five recent entries.
  for (const index of [3, 2, 1]) {
    await page.keyboard.press("Alt+" + index);
    await page
      .locator('.workspace-rail [aria-current="page"][aria-keyshortcuts="Alt+' + index + '"]')
      .waitFor();
  }
  await command("打开 媒体字幕");
  await page.locator(".media-header").waitFor();
  await command("打开 数据表格");
  await page.locator(".data-header").waitFor();
  await page.keyboard.press("Alt+0");
  await page.locator(".studio-home").waitFor();
  const canvasLink = page.locator('.workspace-rail [data-rail-app="diagram"]');
  assert.equal(new URL(await canvasLink.getAttribute("href"), origin).href, canvas);
  await page.keyboard.press("Alt+4");
  await page.waitForURL(canvas);
  await openMarket(page);
  await entrance().waitFor();
  assert(await page.locator(".workspace-rail").isVisible());
  const before = await geometry();
  const workspaceTop = (await page.locator(".workspace-view").boundingBox()).y;
  assert.equal(workspaceTop, 0, "Workspace uses the entire content area");
  assert.equal(before.y, workspaceTop);
  assert.equal(await page.getByRole("button", { name: "打开全局搜索", exact: true }).count(), 1);
  await page.screenshot({ path: `${shots}/workspace-navigation-hidden.png` });

  // Hover leaves the app alone; the launcher opens explicitly and stays open until dismissed.
  const marketTab = page.getByRole("button", { name: "行业洞察", exact: true });
  await marketTab.focus();
  await entrance().hover();
  await page.waitForTimeout(350);
  assert.equal(await surface().isVisible(), false);
  assert(await marketTab.evaluate((el) => el === document.activeElement));
  await entrance().click();
  await surface().waitFor();
  await page.getByRole("navigation", { name: "切换应用", exact: true }).waitFor();
  assert.deepEqual(await geometry(), before);
  await page.screenshot({ path: `${shots}/workspace-navigation-open.png` });
  await page.mouse.move(800, 600);
  assert(await surface().isVisible());
  await page.mouse.click(800, 600);
  await hidden();

  // Keyboard entry, focus recovery and the shortcut have the same behavior.
  await entrance().focus();
  await page.keyboard.press("Enter");
  await page.getByRole("link", { name: "工作区主页", exact: true }).waitFor();
  await focused("工作区主页");
  await page.keyboard.press("Escape");
  await hidden();
  await focused("展开工作区导航");
  await page.keyboard.press("Alt+Backquote");
  await surface().waitFor();
  await page.keyboard.press("Alt+Backquote");
  await hidden();
  await page.keyboard.press("Control+Shift+f");
  await page.getByRole("dialog", { name: "全局搜索", exact: true }).waitFor();
  assert.equal(await surface().isVisible(), false);
  await page.keyboard.press("Escape");
  assert.deepEqual(await geometry(), before);

  // Settings and search replace temporary menus, never stack detached surfaces.
  const options = await openWorkspaceOptions(page);
  assert(await options.getByRole("tab", { name: "外观", exact: true }).isVisible());
  assert(!(await surface().isVisible()));
  await page.keyboard.press("Escape");
  await options.waitFor({ state: "hidden" });
  await focused("工作区选项");
  await page.getByRole("button", { name: "打开全局搜索", exact: true }).click();
  await page.getByRole("dialog", { name: "全局搜索", exact: true }).waitFor();
  assert(!(await surface().isVisible()));
  await page.keyboard.press("Escape");
  await focused("打开全局搜索");
  // Collapsing the rail preserves a compact launcher and an explicit way back.
  await page.getByRole("button", { name: "收起导航栏", exact: true }).click();
  assert((await page.locator(".workspace-rail").boundingBox()).width < 70);
  assert(await entrance().isVisible());
  await page.getByRole("button", { name: "展开导航栏", exact: true }).click();
  await page.locator(".workspace-rail").waitFor();
  assert.deepEqual(await geometry(), before);

  // Keep the same Market instance when switching apps.
  const header = await page.locator(".ma-header").elementHandle();
  await entrance().click();
  await surface().waitFor();
  const switcher = page.getByRole("navigation", { name: "切换应用", exact: true });

  await switcher.getByRole("link", { name: "媒体字幕", exact: true }).click();
  await page.locator(".media-header").waitFor();
  assert.equal((await page.locator(".media-header").boundingBox()).y, workspaceTop);
  assert.equal(await surface().isVisible(), false);
  await command("Market");
  await page.locator(".ma-header").waitFor();
  assert(await header.evaluate((el) => el.isConnected));

  for (const [route, selector] of [
    ["/documents", ".document-header"],
    ["/data", ".data-header"],
    ["/manga", ".manga-header"],
    ["/reader", ".reader-toolbar"],
    ["/docgen", ".docgen-header"],
    ["/markets", ".ma-header"],
    ["/knowledge", ".knowledge-app"],
    ["/diagram", ".diagram-app"],
    ["/studio", ".studio-dock"],
  ]) {
    await page.goto(`${origin}${route}`, { waitUntil: "domcontentloaded" });
    const app = page.locator(selector);
    await app.waitFor({ timeout: 30_000 });
    assert.equal((await app.boundingBox()).y, workspaceTop, route);
    assert.equal(await surface().isVisible(), false, route);
    await entrance().click();
    await surface().waitFor();
    assert.equal((await app.boundingBox()).y, workspaceTop, route);
    await close();
  }

  await page.goto(`${origin}/reader`, { waitUntil: "networkidle" });
  await page.locator(".reader-workspace").waitFor();
  const reading = await page.locator(".reader-workspace").boundingBox();
  await entrance().click();
  await surface().waitFor();
  assert.deepEqual(await page.locator(".reader-workspace").boundingBox(), reading);
  await close();
  assert.deepEqual(await page.locator(".reader-workspace").boundingBox(), reading);
  await openMarket(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const theme of ["light", "dark"]) {
    await openWorkspaceOptions(page);
    await page
      .getByRole("radio", { name: theme === "light" ? "浅色" : "深色", exact: true })
      .check();
    await page.keyboard.press("Escape");
    await hidden();
    for (const [width, height] of [
      [768, 844],
      [390, 844],
      [320, 256],
      [812, 375],
    ]) {
      await page.setViewportSize({ width, height });
      await page.mouse.move(20, height - 20);
      // Measure the responsive header after the grid and its controls have reflowed.
      await (await page.locator(".ma-header").elementHandle()).waitForElementState("stable");
      const appBounds = await geometry();
      await entrance().click();
      await surface().waitFor();
      assert.deepEqual(await geometry(), appBounds);
      assert(await surface().evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await page.screenshot({ path: `${shots}/workspace-navigation-${theme}-${width}.png` });
      await close();
    }
  }
  const touch = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const mobile = await touch.newPage();
  mobile.on("pageerror", (error) => errors.push(error.message));
  await openMarket(mobile);
  const mobileEntrance = mobile.getByRole("button", { name: "展开工作区导航", exact: true });
  await mobileEntrance.waitFor();
  assert((await mobileEntrance.boundingBox()).height >= 44);
  await mobileEntrance.tap();
  await mobile.getByRole("button", { name: "打开全局搜索", exact: true }).waitFor();
  await mobile.getByRole("button", { name: "收起工作区导航", exact: true }).tap();
  await mobileEntrance.waitFor();
  await touch.close();
  assert.deepEqual(errors, []);
  console.log(
    "Workspace navigation PASSED: all app viewports, explicit app switching, touch, keyboard, nested menus, search, focus recovery, keep-alive, reading geometry, light/dark, mobile and landscape",
  );
} catch (error) {
  await page
    .screenshot({ path: `${shots}/workspace-navigation-failure.png` })
    .catch(() => undefined);
  throw error;
} finally {
  await browser.close();
}
