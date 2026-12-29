export async function openActionMenu(page, label) {
  const panel = page
    .getByRole("dialog", { name: label, exact: true })
    .or(page.getByRole("menu", { name: label, exact: true }))
    .and(page.locator("[popover]:popover-open, .ui-action-menu-panel[data-open]"));
  if (!(await panel.isVisible()))
    await page.getByRole("button", { name: label, exact: true }).click();
  await panel.waitFor();
  return panel;
}

export async function openStudioPanel(page, name) {
  const tab = page.getByRole("tab", { name, exact: true });
  if (await tab.count()) {
    await tab.click();
    return;
  }
  const menu = await openActionMenu(page, "工作区面板");
  await menu.getByRole("button", { name, exact: true }).click();
  await tab.waitFor();
}

export async function buttonContrast(locator) {
  return locator.evaluate(async (button) => {
    // Compare the actual theme colors, not an intermediate cross-fade frame.
    await Promise.all(button.getAnimations().map((animation) => animation.finished));
    const style = getComputedStyle(button);
    const luminance = (color) =>
      color
        .match(/\d+(?:\.\d+)?/g)
        .slice(0, 3)
        .map((n) => {
          const v = Number(n) / 255;
          return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
        })
        .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
    const fg = luminance(style.color),
      bg = luminance(style.backgroundColor);
    return (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
  });
}
