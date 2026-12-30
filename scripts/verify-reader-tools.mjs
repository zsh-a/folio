import { selectChoice } from "./lib/choice.mjs";
import { libraryTool } from "./lib/reader-library.mjs";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";

const browser = await chromium.launch({ headless: true });
const base = new URL("/reader", process.env.BASE_URL ?? "http://localhost:5199").toString();
const directory = await mkdtemp(join(tmpdir(), "folio-reader-backup-test-"));
const errors = [];
try {
  const context = await browser.newContext({
    viewport: { width: 320, height: 812 },
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(base);
  await page.locator(".reader-reading-scroll").waitFor();
  const paragraphs = Array.from(
    { length: 40 },
    (_, i) =>
      `<p>${i % 10 === 0 ? "needle " : ""}Paragraph ${i}. ${"Quiet reading with stable positions. ".repeat(12)}</p>`,
  ).join("");
  await page.getByLabel("导入阅读文件", { exact: true }).setInputFiles({
    name: "search-journey.html",
    mimeType: "text/html",
    buffer: Buffer.from(
      `<html><head><title>Search Journey</title></head><body>${paragraphs}</body></html>`,
    ),
  });
  await page.getByRole("heading", { name: "Search Journey", exact: true }).waitFor();
  await page.waitForTimeout(1000);
  const scroll = page.locator(".reader-reading-scroll");
  await scroll.evaluate((element) => {
    element.scrollTop = 500;
  });
  await page.waitForTimeout(300);
  const before = await scroll.evaluate((element) => element.scrollTop);
  await page.keyboard.press("Control+f");
  await page.getByLabel("在书库中搜索", { exact: true }).fill("needle");
  await page.waitForFunction(() => document.querySelectorAll(".reader-search-result").length === 4);
  await page.locator(".reader-search-result").last().click();
  await page.waitForTimeout(500);
  assert(
    (await scroll.evaluate((element) => element.scrollTop)) > before + 1000,
    "last occurrence landed on first occurrence",
  );
  await page.getByRole("button", { name: "退出搜索导航", exact: true }).click();
  await page.getByRole("button", { name: "调整阅读进度", exact: true }).click();
  await page
    .getByRole("dialog", { name: "阅读进度", exact: true })
    .getByRole("button", { name: "返回原处", exact: true })
    .click();
  await page.waitForTimeout(400);
  assert(
    Math.abs((await scroll.evaluate((element) => element.scrollTop)) - before) < 180,
    "jump history lost reading position",
  );
  await page.getByRole("button", { name: "调整阅读进度", exact: true }).click();
  await page.getByRole("button", { name: "查看跳转历史", exact: true }).click();
  await page.getByRole("button", { name: "前进到跳转位置", exact: true }).click();
  await page.waitForTimeout(400);
  assert((await scroll.evaluate((element) => element.scrollTop)) > before + 1000);

  await page
    .getByLabel("导入阅读文件", { exact: true })
    .setInputFiles({ name: "selectable.pdf", mimeType: "application/pdf", buffer: pdfFixture(12) });
  await page.locator(".reader-pdf-canvas-shell.is-ready").first().waitFor();
  const pdfControls = page.locator(".reader-pdf-tools");
  const pdfControlsBounds = await pdfControls.boundingBox();
  assert(pdfControlsBounds.height <= 56, "mobile PDF controls wrap into multiple rows");
  assert.equal(
    await page.getByRole("button", { name: "PDF 下一页", exact: true }).count(),
    0,
    "PDF repeats the reading footer's navigation",
  );
  const first = page.locator(".reader-pdf-page").first();
  await first
    .locator(".reader-pdf-text-layer")
    .getByText("Readable page 1", { exact: true })
    .waitFor();
  assert.match(await first.locator(".reader-pdf-text-layer").innerText(), /Readable page 1/);
  const selected = await first.locator(".reader-pdf-text-layer").evaluate((element) => {
    const selection = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(element);
    selection.removeAllRanges();
    selection.addRange(range);
    return selection.toString();
  });
  assert.match(selected, /Readable page 1/);
  await page.evaluate(() => window.getSelection().removeAllRanges());
  await page.getByRole("spinbutton", { name: "PDF 页码" }).fill("8");
  await page.getByRole("spinbutton", { name: "PDF 页码" }).press("Enter");
  await page.waitForTimeout(500);
  await page.locator(".reader-pdf-page").nth(7).locator(".is-ready").waitFor();
  await page.waitForFunction(() => {
    const page = document.querySelectorAll(".reader-pdf-page")[7];
    const controls = document.querySelector(".reader-pdf-tools");
    return page.getBoundingClientRect().top >= controls.getBoundingClientRect().bottom;
  });
  const widthBefore = await page
    .locator(".reader-pdf-page")
    .nth(7)
    .evaluate((element) => element.clientWidth);
  await selectChoice(page.getByRole("combobox", { name: "PDF 缩放" }), "2");
  await page.locator(".reader-pdf-page").nth(7).locator(".is-ready").waitFor();
  await page.waitForTimeout(300);
  const widthAfter = await page
    .locator(".reader-pdf-page")
    .nth(7)
    .evaluate((element) => element.clientWidth);
  assert(widthAfter > widthBefore * 1.9, "PDF zoom did not enlarge the page");
  await scroll.evaluate((element) => {
    element.scrollLeft = 120;
  });
  await page.waitForTimeout(150);
  const pannedTools = await page.locator(".reader-pdf-tools").boundingBox();
  assert(
    pannedTools && pannedTools.x >= 0 && pannedTools.x < 32,
    "horizontal pan hid PDF controls",
  );
  assert.equal(
    await page.getByRole("spinbutton", { name: "PDF 页码" }).inputValue(),
    "8",
    "zoom changed current page",
  );
  await selectChoice(page.getByRole("combobox", { name: "PDF 缩放" }), "1");
  await page.getByRole("spinbutton", { name: "PDF 页码" }).fill("12");
  await page.getByRole("spinbutton", { name: "PDF 页码" }).press("Enter");
  const rotated = page.locator(".reader-pdf-page").nth(11);
  await rotated.locator(".is-ready").waitFor();
  const rotationBounds = await rotated.evaluate((element) => {
    const canvas = element.querySelector("canvas").getBoundingClientRect();
    const text = element.querySelector(".reader-pdf-text-layer").getBoundingClientRect();
    return {
      dx: Math.abs(canvas.x - text.x),
      dy: Math.abs(canvas.y - text.y),
      dw: Math.abs(canvas.width - text.width),
      dh: Math.abs(canvas.height - text.height),
    };
  });
  assert(
    Object.values(rotationBounds).every((delta) => delta < 2),
    "rotated PDF text layer is misaligned",
  );
  await page.getByRole("spinbutton", { name: "PDF 页码" }).fill("6");
  await page.getByRole("spinbutton", { name: "PDF 页码" }).press("Enter");
  await page.locator(".reader-pdf-page").nth(5).locator(".is-ready").waitFor();
  await page.keyboard.press("Control+f");
  await page.getByLabel("在书库中搜索", { exact: true }).fill("Readable page 8");
  await page.waitForFunction(() => document.querySelectorAll(".reader-search-result").length === 1);
  await page.locator(".reader-search-result").click();
  await page.locator(".reader-pdf-text-layer mark.is-current").waitFor();
  await page.locator(".reader-search-layer").waitFor({ state: "hidden" });
  assert.equal(
    await page.locator(".reader-pdf-text-layer mark.is-current").textContent(),
    "Readable page 8",
  );
  await page.locator(".reader-import-progress").waitFor({ state: "hidden" });
  // Search navigation and PDF rendering can still adjust the sticky layout.
  // Compare against the actual mobile chrome, allowing subpixel rounding.
  await page.waitForFunction(() => {
    const tools = document.querySelector(".reader-pdf-tools")?.getBoundingClientRect();
    const chrome = document.querySelector(".reader-toolbar")?.getBoundingClientRect();
    return (
      tools &&
      chrome &&
      tools.top >= chrome.bottom - 1 &&
      tools.top < chrome.bottom + 64 &&
      tools.bottom <= innerHeight
    );
  });
  await page.getByRole("spinbutton", { name: "PDF 页码" }).click({ trial: true });
  await page.screenshot({ path: join(directory, "pdf-mobile.png") });
  const toolbar = await page.locator(".reader-pdf-tools").boundingBox();
  const chrome = await page.locator(".reader-toolbar").boundingBox();
  assert(
    toolbar !== null &&
      chrome !== null &&
      toolbar.y >= chrome.y + chrome.height - 1 &&
      toolbar.y < chrome.y + chrome.height + 64,
    `PDF toolbar must stay reachable below mobile chrome: ${JSON.stringify({ toolbar, chrome })}`,
  );

  await page.getByRole("button", { name: "退出搜索导航", exact: true }).click();
  await page.getByRole("button", { name: "调整阅读进度", exact: true }).click();
  await page
    .getByRole("dialog", { name: "阅读进度", exact: true })
    .getByRole("button", { name: "返回原处", exact: true })
    .click();
  await page.waitForTimeout(500);
  assert.equal(
    await page.getByRole("spinbutton", { name: "PDF 页码" }).inputValue(),
    "6",
    "PDF history was overridden by the old search match",
  );
  await page.getByRole("button", { name: "调整阅读进度", exact: true }).click();
  await page.getByRole("button", { name: "查看跳转历史", exact: true }).click();
  await page.getByRole("button", { name: "前进到跳转位置", exact: true }).click();
  await page.waitForTimeout(500);
  assert.equal(await page.getByRole("spinbutton", { name: "PDF 页码" }).inputValue(), "8");
  await page.getByRole("button", { name: "打开书库", exact: true }).click();
  await libraryTool(page, "备份与恢复");
  await page.getByRole("button", { name: "生成完整备份", exact: true }).click();
  const link = page.locator(".reader-data-download");
  await link.waitFor();
  const downloadPromise = page.waitForEvent("download");
  await link.click();
  const download = await downloadPromise;
  const archive = join(directory, "backup.zip");
  await download.saveAs(archive);
  await page.getByLabel("选择 Reader 备份", { exact: true }).setInputFiles(archive);
  await page
    .getByRole("heading", { name: "新增 0 本 · 合并 0 本 · 保留 3 本", exact: true })
    .waitFor();
  await page.screenshot({ path: join(directory, "backup-mobile.png") });
  assert(await page.getByRole("button", { name: "确认合并恢复", exact: true }).isDisabled());

  const restoredContext = await browser.newContext({
    viewport: { width: 375, height: 812 },
    isMobile: true,
  });
  const restored = await restoredContext.newPage();
  restored.on("pageerror", (error) => errors.push(error.message));
  await restored.goto(base);
  await restored.locator(".reader-reading-scroll").waitFor();
  await restored.getByRole("button", { name: "打开书库", exact: true }).click();
  await libraryTool(restored, "备份与恢复");
  await restored.getByLabel("选择 Reader 备份", { exact: true }).setInputFiles(archive);
  await restored
    .getByRole("heading", { name: "新增 2 本 · 合并 0 本 · 保留 1 本", exact: true })
    .waitFor();
  await restored.getByRole("button", { name: "确认合并恢复", exact: true }).click();
  await restored.getByText(/^恢复完成，已新增 2 本读物，合并 0 本已有读物/u).waitFor();
  await restored.getByRole("button", { name: "关闭备份与恢复", exact: true }).click();
  await restored.locator(".reader-book-row").filter({ hasText: "selectable" }).click();
  await restored.locator(".reader-pdf-canvas-shell.is-ready").first().waitFor();
  await restored.reload();
  await restored.locator(".reader-pdf-canvas-shell.is-ready").first().waitFor();
  assert.match(
    await restored
      .locator(".reader-pdf-text-layer")
      .allTextContents()
      .then((parts) => parts.join("")),
    /Readable page/,
  );
  await restored.setViewportSize({ width: 812, height: 375 });
  await restored.emulateMedia({ reducedMotion: "reduce" });
  await selectChoice(restored.getByRole("combobox", { name: "PDF 缩放" }), "page");
  await selectChoice(restored.getByRole("combobox", { name: "PDF 缩放" }), "1.5");
  await restored.waitForTimeout(1100);
  await restored.reload();
  await restored.getByRole("combobox", { name: "PDF 缩放" }).waitFor();
  assert.equal(
    await restored.getByRole("combobox", { name: "PDF 缩放" }).getAttribute("data-value"),
    "1.5",
    "per-book PDF zoom did not survive reload",
  );
  await verifyLargePdf(browser);
  assert.deepEqual(errors, []);
  console.log(
    "reader tools verification PASSED: occurrence search, return/forward, PDF text selection and zoom, verified ZIP backup, deduplication, independent restore and reload",
  );
} finally {
  await browser.close();
  if (process.env.KEEP_READER_SCREENSHOTS === "1") console.log(`Reader screenshots: ${directory}`);
  else await rm(directory, { recursive: true, force: true });
}

async function verifyLargePdf(browser) {
  const desktop = await browser.newPage({ viewport: { width: 1280, height: 820 } });
  desktop.on("pageerror", (error) => errors.push(error.message));
  await desktop.goto(base);
  await desktop.locator(".reader-reading-scroll").waitFor();
  // A large unrelated object between page data and the cross reference table
  // must not be read by PDF.js just to reach a page.
  await desktop.evaluate(() => {
    window.pdfReads = [];
    File.prototype.slice = function (...args) {
      const blob = Blob.prototype.slice.apply(this, args);
      if (this.name === "long-reader.pdf") window.pdfReads.push(blob.size);
      return blob;
    };
  });
  const buffer = pdfFixture(1500, 8 * 1024 * 1024);
  await desktop.getByLabel("导入阅读文件", { exact: true }).setInputFiles({
    name: "long-reader.pdf",
    mimeType: "application/pdf",
    buffer,
  });
  const number = desktop.getByRole("spinbutton", { name: "PDF 页码", exact: true });
  const pageAt = (i) => desktop.locator(`.reader-pdf-page[data-reader-section="page-${i}"]`);
  await pageAt(1).locator(".is-ready").waitFor();
  await desktop.locator(".reader-pdf-tools").waitFor();
  const reads = await desktop.evaluate(() => window.pdfReads);
  assert(
    reads.length >= 2 && reads.reduce((sum, n) => sum + n, 0) < buffer.length / 2,
    "read disjoint ranges without the unused payload",
  );
  for (const target of [1499, 1500, 1, 825]) {
    await number.fill(String(target));
    await number.press("Enter");
    const current = pageAt(target);
    await current.locator(".is-ready").waitFor();
    await current.getByText(`Readable page ${target}`, { exact: true }).waitFor();
    assert(
      await current.evaluate(
        (el) =>
          el.getBoundingClientRect().top < innerHeight && el.getBoundingClientRect().bottom > 0,
      ),
    );
    assert(
      (await desktop.locator(".reader-pdf-page").count()) <= 12,
      "page window stays bounded across distant jumps",
    );
  }
  await desktop.setViewportSize({ width: 390, height: 844 });
  await desktop.waitForFunction(
    () =>
      document.querySelector(".reader-pdf-page.is-active .reader-pdf-canvas")?.clientWidth < 390,
  );
  assert.equal(await number.inputValue(), "825");
  await desktop.reload();
  await pageAt(825).locator(".is-ready").waitFor();
  assert.equal(await number.inputValue(), "825");
  await verifyPdfComic(desktop, number);
  await desktop.close();
}

async function verifyPdfComic(page, number) {
  const button = (name) => page.getByRole("button", { name, exact: true });
  const toggle = async () => {
    await button("更多阅读操作").click();
    await page.getByRole("menuitemcheckbox", { name: "漫画模式", exact: true }).click();
  };
  await toggle();
  const frame = (i) => page.locator(`[data-comic-index="${i - 1}"] canvas`);
  await frame(825).waitFor();
  await page.locator(".reader-comic-session.mobile-chrome-hidden").waitFor();
  await page.keyboard.press("Escape");
  await button("打开漫画画面设置").click();
  await button("条漫").click();
  await button("关闭漫画画面设置").click();
  await button("浏览漫画页").click();
  await page.getByRole("spinbutton", { name: "跳到页码" }).fill("1250");
  await button("跳转").click();
  await frame(1250).waitFor();
  await page.waitForFunction(() => {
    const el = document.querySelector('[data-comic-index="1249"] canvas');
    return el?.width > 0 && Math.abs(el.getBoundingClientRect().top) < 2;
  });
  assert(
    await frame(1250).evaluate((el) => {
      const rect = el.getBoundingClientRect();
      const next = document.querySelector('[data-comic-index="1250"]').getBoundingClientRect();
      return Math.abs(next.top - rect.bottom) < 1;
    }),
    "vertical strip has no gutters",
  );
  assert((await page.locator("[data-comic-index]").count()) <= 12, "bounded comic page window");
  await toggle();
  await page.locator('.reader-pdf-page[data-reader-section="page-1250"] .is-ready').waitFor();
  assert.equal(await number.inputValue(), "1250", "PDF and comic view share a locator");
}

function pdfFixture(count, padding = 0) {
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Kids [${Array.from({ length: count }, (_, i) => `${4 + i * 2} 0 R`).join(" ")}] /Count ${count} >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  for (let i = 0; i < count; i++) {
    const stream = `BT /F1 20 Tf 30 700 Td (Readable page ${i + 1}) Tj 0 -300 Td (A second line for selection) Tj ET`;
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 500 750] ${i === count - 1 ? "/Rotate 90" : ""} /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + i * 2} 0 R >>`,
      `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    );
  }
  if (padding) objects.push(`<< /Length ${padding} >>\nstream\n${" ".repeat(padding)}\nendstream`);
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  for (const [i, object] of objects.entries()) {
    offsets.push(Buffer.byteLength(pdf));
    pdf += `${i + 1} 0 obj\n${object}\nendobj\n`;
  }
  const xref = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${offsets.length}\n0000000000 65535 f \n${offsets
    .slice(1)
    .map((n) => `${String(n).padStart(10, "0")} 00000 n \n`)
    .join("")}trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(pdf);
}
