import assert from "node:assert/strict";
import { launchEphemeralBrowser, ensureShots } from "./lib/browser.mjs";
import { openWorkspaceOptions } from "./lib/topbar.mjs";
import { verifyHomeInteractions } from "./lib/home-interactions.mjs";

const origin = new URL(process.env.BASE_URL ?? "http://127.0.0.1:5199").origin;
const shots = ensureShots();
const browser = await launchEphemeralBrowser({ headless: true });
const errors = [];
const primary = [
  ["markets", "Market"],
  ["reader", "Reader Studio"],
  ["knowledge", "笔记"],
  ["diagram", "画布"],
];
const auxiliary = [
  ["media", "Media Studio", ".media-studio"],
  ["data", "Data Studio", ".data-header"],
  ["manga", "Manga Studio", ".manga-header"],
  ["documents", "Document Studio", ".document-header"],
  ["studio", "Studio 工作台", ".studio-dock"],
  ["docgen", "DocGen Lab", ".docgen-header"],
];

async function home(page) {
  await page.keyboard.press("Alt+Digit0");
  await page.waitForURL((url) => url.pathname === "/");
  await page.locator(".studio-home").waitFor();
}

async function fits(page, selector) {
  const measurements = await page.locator(selector).evaluateAll((elements) =>
    elements.map((element) => {
      const rect = element.getBoundingClientRect();
      return { text: element.textContent, x: rect.x, right: rect.right, height: rect.height };
    }),
  );
  for (const measurement of measurements) {
    assert(measurement.x >= 0 && measurement.right <= page.viewportSize().width + 1);
    assert(
      measurement.height >= (page.viewportSize().width <= 720 ? 44 : 32),
      `${measurement.text}: touch target too small`,
    );
  }
  assert(
    await page.locator(".studio-home").evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    "home must not scroll horizontally",
  );
}

try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(origin, { waitUntil: "domcontentloaded" });
  await page.getByRole("textbox", { name: "随手记", exact: true }).waitFor();
  assert.equal(await page.locator(".desk-reading").count(), 0, "no sample book on a new home");
  const links = page.locator(".workspace-rail [data-rail-app]");
  assert.deepEqual(await links.evaluateAll((els) => els.map((el) => el.dataset.railApp)), [
    "knowledge",
    "reader",
    "markets",
    "diagram",
  ]);
  await verifyHomeInteractions(page);
  for (const [index, [id]] of primary.entries()) {
    const link = page.locator(`.workspace-rail [data-rail-app="${id}"]`);
    assert.equal(new URL(await link.getAttribute("href"), origin).pathname, "/" + id);
    await page.keyboard.press("Alt+Digit" + (index + 1));
    await page.waitForURL((url) => url.pathname === "/" + id);
    await home(page);
  }
  const jot = page.getByRole("textbox", { name: "随手记" });
  await jot.fill("今夜的海岸线");
  await jot.press("Control+Enter");
  const pin = page.getByRole("button", { name: "固定 今夜的海岸线", exact: true });
  await pin.click();
  await page.getByRole("link", { name: "已固定", exact: true }).click();
  await page.reload();
  const unpin = page.getByRole("button", { name: "取消固定 今夜的海岸线" });
  await unpin.waitFor();
  assert.equal(await page.locator(".workspace-rail [aria-current=page]").count(), 1);
  await unpin.click();
  await page.getByRole("link", { name: "首页", exact: true }).click();
  await pin.waitFor();
  // Native links support keyboard activation and ordinary browser link actions.
  await page.locator('.workspace-rail [data-rail-app="diagram"]').focus();
  await page.keyboard.press("Enter");
  await page.locator(".diagram-app").waitFor();
  await home(page);

  // Collapsed tools remain discoverable, keyboard accessible and usable.
  const summary = page.getByRole("button", { name: "展开工作区导航" });
  const allApps = page.locator("[data-rail-app]:visible");
  const expectedApps = [...primary, ...auxiliary]
    .map(([id]) => id)
    .sort((a, b) => a.localeCompare(b));
  async function checkInventory() {
    await page.locator(".studio-navigation-surface").waitFor();
    assert.deepEqual(
      await allApps.evaluateAll((els) =>
        els.map((el) => el.dataset.railApp).sort((a, b) => a.localeCompare(b)),
      ),
      expectedApps,
    );
  }
  for (const [id] of auxiliary) {
    await summary.click();
    await checkInventory();
    await page.locator(`.launcher-link[data-rail-app="${id}"]`).click();
    await page.waitForURL((url) => url.pathname === "/" + id);
    await home(page);
  }
  // The command palette retains every auxiliary route without bogus number hints.
  for (const [id, title, selector] of auxiliary) {
    await page.keyboard.press("Control+k");
    const palette = page.getByRole("dialog", { name: "命令面板", exact: true });
    await palette.waitFor();
    await palette.getByLabel("搜索命令").fill(`打开 ${title}`);
    const command = palette.locator(`[data-command-id="go-${id}"]`);
    assert.equal(await command.locator("kbd").count(), 0);
    await command.click();
    await page.waitForURL((url) => url.pathname === `/${id}`);
    await page.locator(selector).waitFor();
    await home(page);
  }

  for (const theme of ["light", "dark"]) {
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.locator(".workspace-rail [aria-label=工作区选项]").waitFor();
    await openWorkspaceOptions(page);
    await page
      .getByRole("radio", { name: theme === "light" ? "浅色" : "深色", exact: true })
      .check();
    await page.keyboard.press("Escape");
    await page.emulateMedia({ reducedMotion: "reduce" });
    for (const width of [1366, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      await page
        .locator(
          `.studio-shell-frame${width >= 1180 ? "[data-expanded]" : ":not([data-expanded])"}`,
        )
        .waitFor();
      await fits(page, ".desk-paper");
      await fits(page, ".home-recent-link");
      await fits(page, ".workspace-rail [data-rail-app]");
      await summary.click();
      await fits(page, ".launcher-link");
      await checkInventory();
      await page.keyboard.press("Escape");
      if (width === 390) {
        await page.locator(".studio-home").evaluate((el) => {
          el.scrollTop = 0;
        });
        await page.screenshot({ path: `${shots}/home-organized-mobile-${theme}.png` });
      }
    }
  }
  assert.deepEqual(errors, []);
  console.log(
    "PASS: home grouping, shortcuts, keyboard links, auxiliary routes, command palette, themes and mobile layout",
  );
} catch (error) {
  console.error("Uncaught page errors:", errors);
  throw error;
} finally {
  await browser.close();
}
