import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { launchEphemeralBrowser, ensureShots } from "./lib/browser.mjs";
import { openWorkspaceOptions, closeTopBar } from "./lib/topbar.mjs";
import { readNote } from "./lib/knowledge-source.mjs";

const origin = new URL(process.env.BASE_URL ?? "http://localhost:5199").origin;
const browser = await launchEphemeralBrowser({ headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  permissions: ["clipboard-read", "clipboard-write"],
});
const page = await context.newPage(),
  errors = [],
  failedRequests = [],
  requests = [];
page.setDefaultTimeout(30000);
await page.emulateMedia({ reducedMotion: "reduce" });
page.on("pageerror", (error) => errors.push(error.message));
page.on("request", (request) => requests.push(request.url()));
page.on("requestfailed", (request) =>
  failedRequests.push({ url: request.url(), reason: request.failure()?.errorText }),
);
const shots = ensureShots();
async function menu(name) {
  await page.getByRole("button", { name: "画布操作", exact: true }).click();
  const popup = page.getByRole("menu", { name: "画布操作", exact: true });
  await popup.getByRole("menuitem", { name, exact: true }).click();
  await popup.waitFor({ state: "hidden" });
}
async function checkActionMenu(mobile = false) {
  const trigger = page.getByRole("button", { name: "画布操作", exact: true });
  await trigger.focus();
  await trigger.press("ArrowDown");
  const popup = page.getByRole("menu", { name: "画布操作", exact: true });
  await popup.waitFor();
  const box = await popup.boundingBox();
  assert.ok(box.width <= 260, "commands use the shared compact menu width");
  assert.ok(box.x >= 0 && box.x + box.width <= page.viewportSize().width + 1);
  assert.ok(box.y >= 0 && box.y + box.height <= page.viewportSize().height + 1);
  for (const item of await popup.getByRole("menuitem").all()) {
    const aligned = await item.evaluate((element) => {
      const icon = element.querySelector("svg").getBoundingClientRect();
      const text = [...element.childNodes].find(
        (node) => node.nodeType === Node.TEXT_NODE && node.textContent.trim(),
      );
      const range = document.createRange();
      range.selectNode(text);
      const label = range.getBoundingClientRect();
      return Math.abs(icon.y + icon.height / 2 - label.y - label.height / 2) < 3;
    });
    assert.ok(aligned, `menu icon and label must share a row: ${await item.textContent()}`);
    assert.ok((await item.boundingBox()).height >= (mobile ? 44 : 32));
  }
  await popup.press("End");
  assert.ok(
    await popup
      .getByRole("menuitem", { name: "删除画布", exact: true })
      .evaluate((element) => element === document.activeElement),
    "End navigates to the final command",
  );
  await page.screenshot({ path: `${shots}/diagram-actions-${page.viewportSize().width}.png` });
  await page.keyboard.press("Escape");
  await popup.waitFor({ state: "hidden" });
  assert.ok(await trigger.evaluate((element) => element === document.activeElement));
}
async function exported(name = "下载可编辑文件") {
  const pending = page.waitForEvent("download");
  await menu(name);
  const download = await pending;
  return { download, bytes: await readFile(await download.path()) };
}
async function drawing() {
  return JSON.parse((await exported()).bytes.toString());
}
async function saved() {
  await page.locator(".diagram-save-state").filter({ hasText: "已保存" }).waitFor();
}
async function drawRectangle(x, y) {
  await page.getByTestId("toolbar-rectangle").locator("..").click();
  assert(
    await page.evaluate(
      ([x, y]) => document.elementFromPoint(x, y) instanceof HTMLCanvasElement,
      [x, y],
    ),
  );
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 110, y + 64, { steps: 8 });
  await page.mouse.up();
  await page.getByTestId("toolbar-selection").locator("..").click();
  await saved();
}
try {
  await page.goto(`${origin}/diagram`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "系统架构", exact: false }).waitFor();
  // The start page is a content page: a heading, no empty toolbar above it.
  await page.getByRole("heading", { name: "画布", exact: true }).waitFor();
  assert.equal(await page.locator(".ui-app-toolbar").count(), 0);
  assert.equal(await page.locator(".studio-navigation-surface").isVisible(), false);
  await page.screenshot({ path: `${shots}/diagram-welcome.png` });
  await page.getByRole("button", { name: "Mermaid", exact: true }).click();
  const composer = page.getByRole("dialog", { name: "从 Mermaid 新建" });
  const source = composer.getByLabel("Mermaid 代码");
  await source.fill("");
  assert(await composer.getByRole("button", { name: "创建画布" }).isDisabled());
  await source.fill("flowchart LR\n A[草稿] --> B[预览]");
  await composer.getByRole("img", { name: "画布预览" }).waitFor();
  await composer.getByRole("button", { name: "取消" }).click();
  assert.equal(
    await page.locator(".diagram-index .diagram-list button").count(),
    0,
    "cancelling a preview must not leave a blank document",
  );
  await page.getByRole("button", { name: "系统架构", exact: false }).click();
  await page.locator(".excalidraw").waitFor();
  await saved();
  await checkActionMenu();
  const originalUrl = page.url(),
    original = await drawing();
  assert.equal(original.type, "excalidraw");
  assert.ok(
    original.elements.some(
      (element) => element.type === "text" && element.originalText.includes("本地存储"),
    ),
  );
  assert.ok(
    original.elements
      .filter((element) => element.type === "arrow")
      .every((edge) => edge.startBinding && edge.endBinding),
  );
  assert.equal(new URL(page.url()).pathname, "/diagram");
  assert.equal(
    (
      await page.request.get(
        `${origin}/diagram-assets/fonts/Liberation/LiberationSans-Regular.woff2`,
      )
    ).status(),
    200,
    "fonts are available on the same origin",
  );
  assert.equal(
    requests.some((url) => url.includes("esm.run")),
    false,
    "no font CDN",
  );

  await page.getByLabel("画布名称", { exact: true }).fill("浏览器架构研究");
  await page.getByLabel("画布名称", { exact: true }).press("Enter");
  await saved();
  // Keep pointer coordinates relative to the drawing surface, clear of both sidebars.
  const canvas = await page.locator(".diagram-canvas").boundingBox();
  const x = canvas.x + 300,
    y = canvas.y + 600;
  await drawRectangle(x, y);
  const beforeMove = await drawing(),
    beforeMoveIds = new Set(original.elements.map((element) => element.id));
  const toMove = beforeMove.elements.find(
    (element) => element.type === "rectangle" && !beforeMoveIds.has(element.id),
  );
  await page.mouse.click(x + 25, y);
  await page.keyboard.press("ArrowRight");
  await saved();
  const manual = await drawing(),
    originalIds = new Set(original.elements.map((element) => element.id));
  const manualShape = manual.elements.find(
    (element) => element.type === "rectangle" && !originalIds.has(element.id),
  );
  assert.ok(manualShape, "native manual drawing is saved");
  assert.ok(manualShape.x > toMove.x, "editing an existing native element is saved");
  await page.screenshot({ path: `${shots}/diagram-editor-light.png` });
  await page.mouse.click(x + 25, y);
  await page.getByText("整理选中", { exact: true }).waitFor();
  // The selected rectangle must not export other nodes, even after changing format.
  await page.getByRole("button", { name: "导出图片", exact: true }).click();
  const previewDialog = page.getByRole("dialog", { name: "导出图片" });
  assert.equal(
    await previewDialog.getByRole("button", { name: "仅选中" }).getAttribute("aria-pressed"),
    "true",
  );
  await previewDialog.getByLabel("导出文件名").fill("单个节点");
  await previewDialog.getByRole("button", { name: "SVG", exact: true }).click();
  await previewDialog.getByRole("checkbox", { name: "透明背景", exact: true }).check();
  const pendingExport = page.waitForEvent("download");
  await previewDialog.getByRole("button", { name: "下载 SVG" }).click();
  const exportedSelection = await pendingExport;
  assert.equal(exportedSelection.suggestedFilename(), "单个节点.svg");
  const single = await readFile(await exportedSelection.path(), "utf8");
  assert(single.includes("<svg") && !single.includes("本地存储"));
  await previewDialog.waitFor({ state: "hidden" });
  await drawRectangle(x + 240, y);
  const visibleCount = async () => (await drawing()).elements.filter((el) => !el.isDeleted).length;
  const withRectangle = await visibleCount();
  assert.equal(withRectangle, manual.elements.filter((el) => !el.isDeleted).length + 1);
  await page.mouse.click(x + 50, y + 90);
  await page.keyboard.press("Control+z");
  await saved();
  assert.equal(await visibleCount(), withRectangle - 1);
  await page.mouse.click(x + 50, y + 90);
  await page.keyboard.press("Control+Shift+z");
  await saved();
  assert.equal(await visibleCount(), withRectangle);

  await page.getByRole("button", { name: "从 Mermaid 插入", exact: true }).click();
  const code = page.getByRole("dialog", { name: "从 Mermaid 插入", exact: true });
  await code.getByLabel("Mermaid 代码").fill("flowchart LR\n  A[接收请求] --> B[读取缓存]");
  const preview = code.getByRole("img", { name: "画布预览" });
  await preview.waitFor();
  await preview.evaluate((image) => image.decode());
  await code.getByRole("button", { name: "插入图形", exact: true }).click();
  await code.waitFor({ state: "hidden" });
  await saved();
  const withMermaid = await drawing();
  assert.ok(
    withMermaid.elements.some(
      (element) => element.type === "text" && element.originalText === "读取缓存",
    ),
  );
  assert.ok(withMermaid.elements.some((element) => element.id === manualShape.id));

  const svg = (await exported("导出 SVG")).bytes.toString();
  assert.ok(svg.includes("<svg"));
  assert.ok(svg.includes("浏览器"));
  const png = (await exported("导出 PNG")).bytes;
  assert.equal(png.subarray(1, 4).toString(), "PNG");
  await menu("复制笔记引用");
  const reference = await page.evaluate(() => navigator.clipboard.readText());
  assert.ok(reference.includes("[浏览器架构研究](/diagram?diagram="));

  await page.reload({ waitUntil: "networkidle" });
  await page.locator(".excalidraw").waitFor();
  await saved();
  assert.equal(await page.getByLabel("画布名称").inputValue(), "浏览器架构研究");
  assert.equal(page.url(), originalUrl);
  const restored = await drawing();
  assert.ok(restored.elements.some((element) => element.id === "persist"));
  assert.ok(restored.elements.some((element) => element.id === manualShape.id));
  assert.equal(restored.elements.find((element) => element.id === manualShape.id).x, manualShape.x);

  // The Studio shell has a project lease. Use a separate same-origin writer fixture
  // to verify the drawing domain's durable version guard independently of that lease.
  const second = await context.newPage();
  second.on("pageerror", (error) => errors.push(error.message));
  await second.route("**/diagram-window-fixture", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: "<!doctype html><title>Drawing storage fixture</title>",
    }),
  );
  await second.goto(`${origin}/diagram-window-fixture`);
  await second.evaluate(async (id) => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open("folio-diagrams", 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await navigator.locks.request(
      "bcr-diagrams-write",
      () =>
        new Promise((resolve, reject) => {
          const transaction = db.transaction("records", "readwrite"),
            records = transaction.objectStore("records");
          const documentKey = `workspace/diagrams/${id}.v1`,
            indexKey = "workspace/diagrams.index.v1";
          const documentRequest = records.get(documentKey),
            indexRequest = records.get(indexKey);
          indexRequest.onsuccess = () => {
            const document = JSON.parse(documentRequest.result),
              index = JSON.parse(indexRequest.result);
            document.title = "其他窗口保存";
            document.revision = crypto.randomUUID();
            document.updatedAt = Date.now();
            index.items = index.items.map((item) =>
              item.id === id
                ? {
                    ...item,
                    title: document.title,
                    revision: document.revision,
                    updatedAt: document.updatedAt,
                  }
                : item,
            );
            records.put(JSON.stringify(document), documentKey);
            records.put(JSON.stringify(index), indexKey);
          };
          transaction.oncomplete = () => resolve();
          transaction.onabort = () => reject(transaction.error);
        }),
    );
    db.close();
  }, new URL(originalUrl).searchParams.get("diagram"));
  // A legacy writer holds only its old lock until the window closes.
  await second.evaluate(
    () =>
      new Promise((ready) => {
        void navigator.locks.request("bcr-diagrams-write", () => new Promise(() => ready()));
      }),
  );
  await page.getByLabel("画布名称").fill("过期窗口的修改");
  await page.getByLabel("画布名称").press("Enter");
  await page.waitForFunction(async () => {
    const { held, pending } = await navigator.locks.query();
    return (
      held.some((lock) => lock.name === "folio-diagrams-write") &&
      pending.some((lock) => lock.name === "bcr-diagrams-write")
    );
  });
  await second.close();
  await page.getByRole("alert").filter({ hasText: "其他窗口" }).waitFor();
  page.once("dialog", (dialog) => dialog.accept());
  await page.reload({ waitUntil: "networkidle" });
  await page.locator(".excalidraw").waitFor();
  await saved();
  assert.equal(await page.getByLabel("画布名称").inputValue(), "其他窗口保存");

  await openWorkspaceOptions(page);
  await page.getByRole("radio", { name: "深色", exact: true }).check();
  await page.keyboard.press("Escape");
  await closeTopBar(page);
  await page.locator(".excalidraw.theme--dark").waitFor();
  await page.screenshot({ path: `${shots}/diagram-editor-dark.png` });
  for (const [width, height] of [
    [320, 720],
    [390, 844],
    [812, 375],
  ]) {
    await page.setViewportSize({ width, height });
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      "no horizontal page overflow",
    );
    assert.ok(
      await page.locator(".diagram-canvas").evaluate((element) => element.clientHeight > 100),
    );
    await checkActionMenu(width <= 720);
    if (width <= 720) {
      for (const name of ["我的画布", "画布操作"]) {
        const target = await page.getByRole("button", { name, exact: true }).boundingBox();
        assert.ok(target.width >= 44 && target.height >= 44, `${name} has a touch target`);
      }
      assert.ok((await page.getByLabel("画布名称", { exact: true }).boundingBox()).width >= 70);
      await menu("从 Mermaid 插入");
    } else {
      await page.getByRole("button", { name: "从 Mermaid 插入", exact: true }).click();
    }
    const box = await page
      .getByRole("dialog", { name: "从 Mermaid 插入", exact: true })
      .boundingBox();
    assert.ok(box.x >= 0 && box.x + box.width <= width + 1 && box.y >= 0, "dialog fits viewport");
    await page.screenshot({ path: `${shots}/diagram-mobile-${width}.png` });
    await page.keyboard.press("Escape");
    await page
      .getByRole("dialog", { name: "从 Mermaid 插入", exact: true })
      .waitFor({ state: "hidden" });
  }
  await page.setViewportSize({ width: 1440, height: 900 });

  // Import makes a separate drawing, keeping the original file and its embedded attachments.
  const importedScene = structuredClone(withMermaid);
  const importedArrow = importedScene.elements.find((element) => element.id === "persist"),
    importedLabel = importedScene.elements.find((element) => element.id === "label-persist");
  importedArrow.strokeColor = "#a04c32";
  importedArrow.strokeWidth = 3;
  importedLabel.id = "custom-bound-label";
  importedArrow.boundElements = importedArrow.boundElements.map((bound) =>
    bound.type === "text" ? { ...bound, id: importedLabel.id } : bound,
  );
  await page.locator('.diagram-app > input[type="file"]').setInputFiles({
    name: "导入画布.excalidraw",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(importedScene)),
  });
  await page.getByLabel("画布名称").filter({ visible: true }).waitFor();
  await page.waitForFunction(
    () => document.querySelector('[aria-label="画布名称"]')?.value === "导入画布",
  );
  assert.notEqual(page.url(), originalUrl);
  assert.ok((await drawing()).elements.some((element) => element.id === "persist"));
  await page.getByRole("button", { name: "我的画布", exact: true }).click();
  assert.ok(
    await page
      .getByRole("dialog", { name: "我的画布", exact: true })
      .getByRole("button", { name: /其他窗口保存/ })
      .isVisible(),
  );
  await page.keyboard.press("Escape");
  await page.getByRole("dialog", { name: "我的画布", exact: true }).waitFor({ state: "hidden" });

  await page.keyboard.press("Alt+0");
  await page.locator(".studio-home").waitFor();
  await page.keyboard.press("Control+k");
  const palette = page.getByRole("dialog", { name: "命令面板", exact: true });
  await palette.getByRole("option", { name: /^打开 笔记/ }).click();
  await page.getByRole("button", { name: "新建笔记", exact: true }).click();
  await page.locator(".knowledge-app .cm-content").fill(reference);
  const noteUrl = page.url();
  await page
    .locator('.knowledge-app [data-link-target^="/diagram?"]')
    .click({ modifiers: ["Control"] });
  await page.waitForURL(originalUrl);
  assert.equal(context.pages().length, 1, "a note reference stays in the existing workspace");
  await page.goBack();
  await page.waitForURL(noteUrl);
  await readNote(page);
  await page.getByRole("link", { name: "浏览器架构研究", exact: true }).click();
  await page.waitForURL(originalUrl);
  assert.equal(context.pages().length, 1);
  assert.deepEqual(errors, []);
  console.log(
    "diagram PASSED: native drawing, undo/redo, Mermaid, exports, local fonts, refresh, conflict guards, note references and responsive dialogs",
  );
} catch (error) {
  console.error("Failed requests:", failedRequests.slice(-12));
  console.error((await page.locator("body").innerText()).slice(-10000));
  await page.screenshot({ path: `${shots}/diagram-failure.png` });
  throw error;
} finally {
  await browser.close();
}
