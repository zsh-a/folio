/** Open the real writing tools so checks use the same source mode as users. */
export async function setSource(page, enabled = true) {
  const editor = page.locator(".knowledge-editor");
  if (((await editor.getAttribute("data-source")) === "on") === enabled) return;
  if (enabled) {
    await page.getByRole("button", { name: "更多写作工具", exact: true }).click();
    await page.getByRole("button", { name: "源码", exact: true }).click();
  } else {
    await page.getByRole("button", { name: "编辑", exact: true }).click();
  }
  await page
    .locator(
      enabled ? '.knowledge-editor[data-source="on"]' : ".knowledge-editor:not([data-source])",
    )
    .waitFor();
}

export async function readNote(page) {
  await page.getByRole("button", { name: "更多写作工具", exact: true }).click();
  await page.getByRole("button", { name: "只读阅读", exact: true }).click();
  await page.locator(".knowledge-prose").waitFor();
}

export async function openLibrary(page) {
  if (await page.locator('.knowledge-app[data-page="document"]').count())
    await page.getByRole("button", { name: "返回笔记库", exact: true }).click();
  await page.getByRole("main", { name: "笔记库", exact: true }).waitFor();
}

export async function openTree(page) {
  await openLibrary(page);
  const toggle = page.getByRole("button", { name: "目录视图", exact: true });
  if (!(await page.getByRole("button", { name: "摘要视图", exact: true }).isVisible()))
    await toggle.click();
  await page.getByRole("button", { name: "摘要视图", exact: true }).waitFor();
}

export async function openTabs(page) {
  const tabs = page.getByRole("navigation", { name: "打开的笔记", exact: true });
  const trigger = page.locator('.knowledge-toolbar [aria-label="切换笔记"]');
  if ((await trigger.getAttribute("aria-expanded")) !== "true") await trigger.click();
  await tabs.waitFor();
}
