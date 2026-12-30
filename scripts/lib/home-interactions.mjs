import assert from "node:assert/strict";

async function selectedIsVisible(list, selector) {
  const bounds = await list.evaluate((el, target) => {
    const row = el.querySelector(target).getBoundingClientRect();
    const container = el.getBoundingClientRect();
    return { top: row.top, bottom: row.bottom, min: container.top, max: container.bottom };
  }, selector);
  assert(bounds.top >= bounds.min - 1 && bounds.bottom <= bounds.max + 1, JSON.stringify(bounds));
}

/** Exercise the shortcuts as a user would, without locator.fill silently fixing focus. */
export async function verifyHomeInteractions(page) {
  await page.getByRole("button", { name: "工作区命令面板" }).click();
  const field = page.getByRole("combobox", { name: "搜索命令", exact: true });
  await page.keyboard.insertText("阅读");
  await page.locator('[data-command-id="go-reader"]').waitFor();
  assert.equal(await field.inputValue(), "阅读");
  await field.fill("@应用 市场");
  await page
    .getByRole("option", { name: /市场/u })
    .first()
    .waitFor();
  await page.getByRole("button", { name: "清空搜索", exact: true }).click();
  assert.equal(await field.inputValue(), "");
  await page.keyboard.press("Escape");
  await field.waitFor({ state: "hidden" });
  await page.keyboard.press("Control+Shift+f");
  const search = page.getByRole("dialog", { name: "全局搜索", exact: true });
  await search.waitFor();
  assert.equal(
    await page.evaluate(() => document.activeElement.getAttribute("aria-label")),
    "全局搜索",
  );
  assert((await search.locator('[role="option"]').first().innerText()).includes("市场"));
  assert.equal(await search.getByRole("button", { name: "保存当前结果" }).count(), 0);
  assert((await search.getByRole("tab").count()) < 5, "empty categories stay collapsed");
  await page.keyboard.insertText("市场");
  assert((await search.locator('[role="option"]').first().innerText()).includes("市场"));
  await page.keyboard.press("Control+a");
  await page.keyboard.insertText("阅读");
  assert((await search.locator('[role="option"]').first().innerText()).includes("阅读器"));
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Backspace");
  for (let index = 0; index < 10; index++) await page.keyboard.press("ArrowDown");
  await selectedIsVisible(search.locator('[role="listbox"]'), "[data-highlighted]");
  await page.keyboard.press("Escape");
  await search.waitFor({ state: "hidden" });

  await page.keyboard.press("Control+k");
  const palette = page.getByRole("dialog", { name: "命令面板", exact: true });
  await palette.waitFor();
  assert.equal(
    await page.evaluate(() => document.activeElement.getAttribute("aria-label")),
    "搜索命令",
  );
  const lastCommand = (await palette.locator("[data-command-index]").count()) - 1;
  assert(lastCommand > 0);
  for (let index = 0; index < lastCommand; index++) await page.keyboard.press("ArrowDown");
  await selectedIsVisible(
    palette.locator(".command-center-list"),
    `[data-command-index="${lastCommand}"]`,
  );
  assert.equal(await palette.locator('[data-command-id="blake3"]').count(), 0);
  const commandQuery = palette.getByRole("combobox", { name: "搜索命令" });
  await commandQuery.fill(">阅读");
  await palette.locator('[data-command-id="go-reader"]').waitFor();
  assert.equal(await palette.locator('[role="option"]:not([data-command-id])').count(), 0);
  await commandQuery.fill("@应用 阅读");
  await palette
    .getByRole("option", { name: /阅读器/u })
    .first()
    .waitFor();
  assert.equal(await palette.locator("[data-command-id]").count(), 0);
  await commandQuery.fill("no-such-command");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  assert(await palette.isVisible(), "Enter with no result keeps the query editable");
  await page.keyboard.press("Control+a");
  await page.keyboard.insertText("Reader");
  await palette.getByRole("combobox").evaluate((el) => {
    el.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true, isComposing: true }),
    );
  });
  assert(await palette.isVisible(), "IME confirmation does not execute a command");
  await page.keyboard.press("Escape");
  await palette.waitFor({ state: "hidden" });

  await page.setViewportSize({ width: 390, height: 844 });
  const home = page.locator(".studio-home");
  const tools = page.getByRole("button", { name: "展开工作区导航", exact: true });
  const studio = page.locator('.launcher-link[data-rail-app="studio"]');
  await tools.click();
  await studio.click();
  await page.locator(".studio-dock-shell").waitFor();
  await page.goBack();
  await home.waitFor();
  assert(!(await studio.isVisible()), "return dismisses temporary tools");
  await tools.click();
  await studio.click();
  await page.locator(".studio-dock-shell").waitFor();
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "导入文件", exact: true }).click();
  await (
    await chooser
  ).setFiles({
    name: "homepage-resume.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("Resume this exact file from the home page."),
  });
  await page.waitForURL((url) => url.pathname === "/studio" && url.searchParams.has("file"));
  const deepLink = new URL(page.url()).pathname + new URL(page.url()).search;
  await page.keyboard.press("Alt+Digit0");
  await home.waitFor();
  const recent = page.locator('[data-recent-app="studio"]');
  await page.waitForFunction(() =>
    document
      .querySelector('[data-recent-app="studio"]')
      ?.textContent.includes("homepage-resume.txt"),
  );
  await page.reload();
  await recent.waitFor();
  assert.equal(await page.locator(".workspace-rail [aria-current=page]").count(), 1);
  await recent.click();
  await page.waitForURL((url) => url.pathname + url.search === deepLink);
  await page.getByText("开发诊断", { exact: true }).waitFor();
  await page.keyboard.press("Alt+Digit0");
  await home.waitFor();
  assert.equal(await page.locator('[data-recent-app="studio"]').count(), 1);
  await page.setViewportSize({ width: 1366, height: 768 });
  console.log(
    "PASS: natural keyboard input, Chinese search, result visibility, IME, disabled commands, home restoration and persisted file resume",
  );
}
