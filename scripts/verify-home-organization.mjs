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
  ["knowledge", "个人知识库"],
  ["diagram", "绘图"],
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
    assert(measurement.height >= 44, `${measurement.text}: touch target too small`);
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
  const cards = page.locator(".home-app-card");
  await cards.first().waitFor();
  assert.deepEqual(
    await cards.evaluateAll((els) => els.map((el) => el.dataset.appId)),
    primary.map(([id]) => id),
  );
  assert.equal(
    await page.getByRole("navigation", { name: "常用应用" }).getByRole("link").count(),
    primary.length,
  );
  assert.equal(await page.locator(".home-tool-link:visible").count(), 0);
  assert((await cards.last().boundingBox()).y + (await cards.last().boundingBox()).height <= 768);
  await fits(page, ".home-app-card");
  await page.screenshot({ path: `${shots}/home-organized-desktop.png` });
  await verifyHomeInteractions(page);

  const links = page.locator(".workspace-rail [data-rail-app]");
  assert.equal(await links.count(), primary.length);
  // Every displayed shortcut must navigate to the app its card advertises.
  for (let index = 0; index < primary.length; index++) {
    const [id] = primary[index];
    assert.equal(await links.nth(index).getAttribute("aria-keyshortcuts"), `Alt+${index + 1}`);
    assert.equal(new URL(await links.nth(index).getAttribute("href"), origin).pathname, `/${id}`);
    await page.keyboard.press(`Alt+Digit${index + 1}`);
    await page.waitForURL((url) => url.pathname === `/${id}`);
    await home(page);
  }

  // Native links support keyboard activation and ordinary browser link actions.
  await page.locator('.workspace-rail [data-rail-app="diagram"]').focus();
  await page.keyboard.press("Enter");
  await page.locator(".diagram-app").waitFor();
  await home(page);

  // Collapsed tools remain discoverable, keyboard accessible and usable.
  const summary = page.locator(".home-more-tools > summary");
  const allApps = page.locator(".home-app-card:visible, .home-tool-link:visible");
  const expectedApps = [...primary, ...auxiliary].map(([id]) => id).sort();
  const checkInventory = async () => {
    assert.deepEqual(
      await allApps.evaluateAll((els) =>
        els.map((el) => el.getAttribute("data-app-id") ?? "").sort((a, b) => a.localeCompare(b)),
      ),
      expectedApps,
    );
  };
  if (await page.locator(".home-more-tools").evaluate((el) => el.open)) await summary.click();
  await summary.focus();
  await page.keyboard.press("Enter");
  await page.locator(".home-tool-link").first().waitFor();
  await checkInventory();
  await page.screenshot({ path: `${shots}/home-organized-tools.png` });
  await page.keyboard.press("Space");
  assert.equal(await page.locator(".home-tool-link:visible").count(), 0);

  for (const [id, , selector] of auxiliary) {
    if (!(await page.locator(".home-more-tools").evaluate((el) => el.open))) await summary.click();
    await page.locator(`.home-tool-link[data-app-id="${id}"]`).click();
    await page.waitForURL((url) => url.pathname === `/${id}`);
    await page.locator(selector).waitFor();
    await home(page);
  }

  // The command palette retains every auxiliary route without bogus number hints.
  for (const [id, title, selector] of auxiliary) {
    await page.keyboard.press("Control+k");
    const palette = page.getByRole("dialog", { name: "命令面板", exact: true });
    await palette.waitFor();
    await palette.getByPlaceholder("输入命令…").fill(`打开 ${title}`);
    const command = palette.locator(`[data-command-id="go-${id}"]`);
    assert.equal(await command.locator("kbd").count(), 0);
    await command.click();
    await page.waitForURL((url) => url.pathname === `/${id}`);
    await page.locator(selector).waitFor();
    await home(page);
  }

  if (await page.locator(".home-more-tools").evaluate((el) => el.open)) await summary.click();

  for (const theme of ["light", "dark"]) {
    await page.setViewportSize({ width: 1366, height: 768 });
    await openWorkspaceOptions(page);
    await page
      .getByRole("radio", { name: theme === "light" ? "浅色" : "深色", exact: true })
      .check();
    await page.keyboard.press("Escape");
    await page.emulateMedia({ reducedMotion: "reduce" });
    for (const width of [1366, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      await fits(page, ".home-app-card");
      await fits(page, ".home-recent-link");
      await fits(page, ".workspace-rail [data-rail-app]");
      await summary.click();
      await fits(page, ".home-tool-link");
      await checkInventory();
      await summary.click();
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
