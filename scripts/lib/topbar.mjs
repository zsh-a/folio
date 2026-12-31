/** The desktop rail exposes global actions directly. Narrow and focused views use More. */
export async function openTopBar(page) {
  const rail = page.locator(".workspace-rail");
  const launcher = page.locator(".studio-navigation-surface");
  await page.locator(".studio-shell-frame").waitFor();
  // The rail is swapped for the launcher one frame after the viewport narrows.
  await page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
  );
  if (await rail.getByRole("button", { name: "搜索与命令", exact: true }).isVisible()) return rail;
  if (await launcher.isVisible()) return launcher;
  // A focused writing surface makes room for the software keyboard.
  await page.evaluate(() => document.activeElement?.blur());
  await page.getByRole("button", { name: "展开工作区导航", exact: true }).click();
  await launcher.waitFor();
  return launcher;
}

export async function closeTopBar(page) {
  const settings = page.locator(".studio-settings[data-open]");
  if (await settings.isVisible())
    await settings.getByRole("button", { name: "关闭设置", exact: true }).click();
  const collapse = page.getByRole("button", { name: "收起工作区导航", exact: true });
  if (await collapse.isVisible()) {
    await collapse.click();
    await page.locator(".studio-navigation-surface").waitFor({ state: "hidden" });
  }
}

export async function openWorkspaceOptions(page) {
  const panel = page.locator(".studio-settings[data-open]");
  if (!(await panel.isVisible())) {
    const nav = await openTopBar(page);
    await nav.getByRole("button", { name: "工作区选项", exact: true }).click();
  }
  await panel.waitFor();
  return panel;
}

export async function runWorkspaceCommand(page, title) {
  const palette = page.locator(".studio-command-palette");
  if (!(await palette.isVisible())) {
    await closeTopBar(page);
    await page.keyboard.press("Control+k");
  }
  await palette.getByRole("combobox", { name: "搜索命令", exact: true }).fill("> " + title);
  await palette.locator("[data-command-id]").click();
  await palette.waitFor({ state: "hidden" });
}

/** Leave the collections view; the search view has no switch of its own. */
export async function showSearch(page) {
  const back = page.getByRole("button", { name: "工作区搜索", exact: true });
  const field = page.getByRole("combobox", { name: "全局搜索", exact: true });
  await back.or(field).first().waitFor();
  if (await back.isVisible()) await back.click();
  await field.waitFor();
}

/** The shortcut belongs to the page again only after a previous panel has faded out. */
export async function openGlobalSearch(page) {
  await page.locator(".studio-command-center").waitFor({ state: "hidden" });
  await page.keyboard.press("Control+Shift+f");
  await page.getByRole("dialog", { name: "全局搜索", exact: true }).waitFor();
}
