import { selectChoice } from "./choice.mjs";

export async function showPdfTools(page) {
  if (await page.locator(".reader-studio.mobile-chrome-hidden").count()) {
    await page.keyboard.press("Escape");
  }
  await page.locator(".reader-toolbar").waitFor({ state: "visible" });
}

export async function choosePdfZoom(page, zoom) {
  await showPdfTools(page);
  await page.getByRole("button", { name: "打开阅读设置", exact: true }).click();
  await page.getByRole("button", { name: "原版阅读", exact: true }).click();
  const trigger = page.getByRole("combobox", { name: "PDF 缩放" });
  if ((await trigger.getAttribute("data-value")) !== zoom) await selectChoice(trigger, zoom);
  await page.getByRole("button", { name: "关闭阅读设置" }).click();
  await page.locator(".reader-settings-sheet").waitFor({ state: "hidden" });
}

export async function jumpPdf(page, number) {
  await showPdfTools(page);
  await page.getByRole("button", { name: "调整阅读进度", exact: true }).click();
  const input = page.getByRole("textbox", { name: "PDF 页面标签或页序" });
  await input.fill(String(number));
  await input.press("Enter");
  await input.waitFor({ state: "hidden" });
  await page
    .locator(`.reader-pdf-view[data-page="${number}"] .reader-pdf-page.is-active .is-ready`)
    .waitFor();
}
