import { openLibrary } from "./lib/knowledge-source.mjs";
import assert from "node:assert/strict";
import { launchEphemeralBrowser, collectPageErrors, ensureShots } from "./lib/browser.mjs";
import { openWorkspaceOptions, closeTopBar } from "./lib/topbar.mjs";

const origin = new URL(process.env.BASE_URL ?? "http://localhost:5199").origin;
const shots = ensureShots();
const browser = await launchEphemeralBrowser({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.setDefaultTimeout(15_000);
await page.emulateMedia({ reducedMotion: "reduce" });
const errors = collectPageErrors(page);
const title = () => page.getByLabel("笔记标题", { exact: true });
const search = () => page.getByLabel("筛选笔记列表", { exact: true });
const list = () => page.getByRole("navigation", { name: "笔记列表", exact: true });
const results = () => list().locator(".knowledge-result");
const scope = () => page.getByRole("group", { name: "笔记范围", exact: true });
const noteInfo = () => page.getByRole("dialog", { name: "笔记信息", exact: true });
async function action(name) {
  await page.getByRole("button", { name: "更多操作", exact: true }).click();
  const item = page.getByRole("menuitem", { name, exact: true });
  if (name === "新建集合")
    await page.getByRole("menuitem", { name: "笔记库管理", exact: true }).click();
  await item.click();
}
async function create(name, body) {
  const previous = page.url();
  await page.getByRole("button", { name: "新建笔记", exact: true }).click();
  await page.waitForURL((url) => url.href !== previous);
  await title().fill(name);
  await page.getByLabel("笔记正文", { exact: true }).fill(body);
}
async function workspaceTheme(value) {
  await openWorkspaceOptions(page);
  await page.getByRole("radio", { name: value === "dark" ? "深色" : "浅色", exact: true }).check();
  await page.keyboard.press("Escape");
  await closeTopBar(page);
}
async function fits() {
  assert(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
    "resource layout does not overflow horizontally",
  );
  const toolbar = await page.locator(".knowledge-toolbar").boundingBox();
  const viewportWidth = await page.evaluate(() => innerWidth);
  const maxToolbarHeight = viewportWidth <= 720 ? 112 : 57;
  assert(
    toolbar.height <= maxToolbarHeight,
    `Knowledge toolbar stays compact at ${viewportWidth}px (${Math.round(toolbar.height)}px tall)`,
  );
}

try {
  await page.goto(`${origin}/knowledge`);
  await create("Alpha", "# Overview\n\nA body match for needle.");
  await create("needle", "# Exact title\n\nTitle matches outrank body matches.");
  await create("Zeta", "# Last visited\n\nA recent note.");
  assert.equal(await page.locator("aside.knowledge-context:visible").count(), 0);
  await openLibrary(page);
  assert(!(await title().isVisible()), "library is a destination, not a second sidebar");
  // Filter rows must retain their natural size when the panel becomes a tall drawer.
  await page.setViewportSize({ width: 820, height: 860 });
  await page.getByRole("button", { name: "筛选笔记", exact: true }).click();
  const filters = page.getByRole("dialog", { name: "筛选笔记", exact: true });
  await filters.waitFor();
  assert.equal(await filters.getAttribute("data-presentation"), "drawer");
  const heading = await filters.locator(".ui-dialog-title").boundingBox();
  const frame = await filters.boundingBox();
  for (const name of ["筛选笔记集合", "筛选标签"]) {
    const field = await filters.getByRole("combobox", { name, exact: true }).boundingBox();
    assert(field.height <= 48 && field.height >= 30, name + " has control height");
    assert(
      Math.abs(heading.x - field.x) < 2 && frame.width - field.width >= 24,
      name + " aligns with header",
    );
  }
  const activity = await filters.locator(".kn-activity").boundingBox();
  const actions = await filters.locator(".kn-filter-actions").boundingBox();
  assert(actions.y + actions.height - activity.y < 280, "filter actions follow the activity chart");
  await page.setViewportSize({ width: 844, height: 390 });
  await filters.locator(".kn-activity:not([open])").waitFor();
  const view = filters.getByRole("button", { name: /^查看 /u });
  const box = await view.boundingBox();
  assert(box.y + box.height <= 390, "results are visible in landscape");
  await view.click();
  await filters.waitFor({ state: "hidden" });
  await page.setViewportSize({ width: 1440, height: 900 });
  await search().fill("needle");
  await results().nth(1).waitFor();
  assert.equal(await results().first().getAttribute("aria-label"), "needle");
  assert.equal(await results().nth(1).getAttribute("aria-label"), "Alpha");
  assert.equal(await results().nth(1).locator("mark").innerText(), "needle");
  const input = await search().boundingBox();
  assert(
    input.width >= 110,
    "search remains usable when scope, query and clear controls are present",
  );
  await results().first().focus();
  await page.keyboard.press("End");
  assert.equal(
    await results()
      .nth(1)
      .evaluate((el) => el === document.activeElement),
    true,
  );
  await page.keyboard.press("Enter");
  await page.waitForFunction(
    () => document.querySelector('[aria-label="笔记标题"]')?.value === "Alpha",
  );
  await openLibrary(page);
  assert.equal(await search().inputValue(), "needle");
  await search().press("Escape");
  assert.equal(await search().inputValue(), "");
  await scope().getByRole("button", { name: "最近", exact: true }).click();
  await results().first().waitFor();
  assert.equal(await results().first().getAttribute("aria-label"), "Alpha");
  await scope().getByRole("button", { name: "收藏", exact: true }).click();
  await page.getByText("还没有收藏笔记", { exact: true }).waitFor();
  await search().fill("unmatched");
  await search().press("Escape");
  assert.equal(
    await scope().getByRole("button", { name: "收藏", exact: true }).getAttribute("aria-pressed"),
    "true",
  );
  await scope().getByRole("button", { name: "全部", exact: true }).click();
  await action("新建集合");
  await page.getByLabel("新知识集合名称", { exact: true }).fill("Research");
  await page.getByRole("button", { name: "创建集合", exact: true }).click();
  const collection = page.getByRole("button", { name: "取消集合筛选", exact: true });
  await collection.waitFor();
  assert.equal((await collection.innerText()).trim(), "Research");
  await search().fill("missing");
  await page
    .locator(".knowledge-list-empty-actions")
    .getByRole("button", { name: "清除搜索", exact: true })
    .click();
  assert.equal(
    (await collection.innerText()).trim(),
    "Research",
    "clearing query preserves collection scope",
  );
  assert(await search().evaluate((el) => el === document.activeElement));
  await collection.click();
  await list().getByRole("button", { name: "Alpha", exact: true }).click();
  await page.getByRole("button", { name: "编辑笔记属性", exact: true }).click();
  await page.getByRole("button", { name: "添加标签", exact: true }).click();
  await page.getByLabel("笔记标签", { exact: true }).fill("Modern");
  await page.getByLabel("笔记标签", { exact: true }).press("Enter");
  await page
    .locator("aside.knowledge-context")
    .getByRole("button", { name: "关闭笔记信息", exact: true })
    .click();
  await page.getByRole("button", { name: "编辑笔记属性", exact: true }).click();
  await page.getByRole("button", { name: "移除标签 Modern", exact: true }).waitFor();
  await page.getByRole("button", { name: "收起上下文栏", exact: true }).click();
  await action("专注模式");
  await page.locator('.knowledge-app[data-focus-mode="on"]').waitFor();
  assert(!(await page.locator(".knowledge-library").isVisible()));
  await page.keyboard.press("Escape");
  await page.locator('.knowledge-app[data-focus-mode="on"]').waitFor({ state: "hidden" });
  for (const theme of ["light", "dark"]) {
    await workspaceTheme(theme);
    await fits();
    await page.screenshot({ path: `${shots}/resource-knowledge-${theme}.png` });
  }
  for (const width of [320, 390, 812]) {
    await page.setViewportSize({ width, height: 844 });
    await page
      .locator(`.workspace-view[data-layout="${width <= 720 ? "compact" : "medium"}"]`)
      .waitFor();
    await fits();
    if (width <= 720) {
      await openLibrary(page);
      await search().fill("needle");
      assert(await page.locator(".knowledge-main").evaluate((el) => el.inert));
      await search().press("Escape");
      await list().getByRole("button", { name: "Alpha", exact: true }).click();
      await title().waitFor();
      assert(await page.locator(".knowledge-library").evaluate((el) => el.inert));
    }
    if (width <= 720) {
      await page.getByRole("button", { name: "大纲、链接与属性", exact: true }).click();
    } else await page.getByRole("button", { name: "展开上下文栏", exact: true }).click();
    await noteInfo().waitFor();
    assert(await noteInfo().evaluate((el) => el.matches("[data-open][aria-modal=true]")));
    assert.equal(
      await noteInfo().getAttribute("data-presentation"),
      width <= 720 ? "sheet" : "drawer",
    );
    await noteInfo()
      .getByRole("group", { name: "笔记信息视图" })
      .getByRole("button", { name: /^大纲/u })
      .click();
    await noteInfo().getByRole("button", { name: "Overview", exact: true }).click();
    await noteInfo().waitFor({ state: "hidden" });
    await page.screenshot({ path: `${shots}/resource-knowledge-${width}.png` });
  }

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${origin}/reader`);
  await page.locator(".reader-toolbar").waitFor();
  await page.getByRole("button", { name: "打开书库", exact: true }).click();
  const books = page.locator(".reader-library-quick");
  const bookSearch = books.getByLabel("筛选书名或作者", { exact: true });
  await bookSearch.fill("unmatched-reader-fixture");
  await books
    .locator(".reader-library-empty")
    .getByRole("button", { name: "清除搜索", exact: true })
    .click();
  assert.equal(await bookSearch.inputValue(), "");
  assert(await bookSearch.evaluate((el) => el === document.activeElement));
  await books.getByRole("button", { name: "收起书库", exact: true }).click();
  for (const theme of ["light", "dark"]) {
    await workspaceTheme(theme);
    for (const paper of ["夜间", "纸张"]) {
      await page.getByRole("button", { name: "打开阅读设置" }).click();
      await page
        .getByRole("group", { name: "阅读主题" })
        .getByRole("button", { name: paper, exact: true })
        .click();
      await page.getByRole("button", { name: "关闭阅读设置" }).click();
      await page.getByRole("button", { name: "打开书库", exact: true }).click();
      await books.waitFor();
      const colors = await page.evaluate(() => {
        const token = (selector, name) =>
          getComputedStyle(document.querySelector(selector)).getPropertyValue(name).trim();
        return {
          workspace: document.documentElement.dataset.theme,
          reader: document.querySelector(".reader-studio").dataset.readTheme,
          chrome: [
            ".reader-toolbar",
            ".reader-reading-scroll",
            ".reader-mobile-nav",
            ".reader-sidebar",
          ].map((selector) => token(selector, "--color-text")),
          text: token(".reader-studio", "--read-text"),
          accent: token(".reader-studio", "--read-accent"),
          shelf: token(".reader-shelf-open", "--color-accent"),
        };
      });
      assert.equal(colors.workspace, theme);
      assert.equal(colors.reader, paper === "夜间" ? "night" : "paper");
      assert(colors.chrome.every((color) => color && color === colors.text));
      assert.equal(colors.shelf, colors.accent, "shelf text and surface share one palette");
      await books.getByRole("button", { name: "收起书库", exact: true }).click();
    }
  }
  await page.goto(`${origin}/diagram`);
  await page.getByRole("button", { name: "我的图表", exact: true }).click();
  const diagrams = page.getByRole("dialog", { name: "我的图表", exact: true });
  const drawingSearch = diagrams.getByLabel("搜索图表", { exact: true });
  await drawingSearch.fill("unmatched-diagram-fixture");
  // Keep the same query, caret and field when switching overlay layouts.
  await drawingSearch.evaluate((input) => input.setSelectionRange(3, 7));
  for (const [width, height, placement] of [
    [1440, 900, "popover"],
    [930, 744, "drawer"],
    [390, 844, "sheet"],
    [812, 375, "drawer"],
    [1366, 768, "popover"],
  ]) {
    await page.setViewportSize({ width, height });
    await page.locator(`.diagram-library[data-presentation="${placement}"]`).waitFor();
    const bounds = await diagrams.boundingBox();
    assert(
      bounds.x >= 0 &&
        bounds.y >= 0 &&
        bounds.x + bounds.width <= width + 1 &&
        bounds.y + bounds.height <= height + 1,
    );
    assert(
      await diagrams.evaluate(
        (el, mode) =>
          el.matches(
            mode === "popover"
              ? "[data-open]:not([aria-modal=true])"
              : "[data-open][aria-modal=true]",
          ),
        placement,
      ),
    );
    assert.equal(await drawingSearch.inputValue(), "unmatched-diagram-fixture");
    assert.deepEqual(
      await drawingSearch.evaluate((el) => [
        document.activeElement === el,
        el.selectionStart,
        el.selectionEnd,
      ]),
      [true, 3, 7],
    );
  }
  await diagrams
    .locator(".diagram-library-empty")
    .getByRole("button", { name: "清除搜索", exact: true })
    .click();
  assert.equal(await drawingSearch.inputValue(), "");
  assert(await drawingSearch.evaluate((el) => el === document.activeElement));
  await page.keyboard.press("Escape");
  await diagrams.waitFor({ state: "hidden" });
  assert(
    await page
      .getByRole("button", { name: "我的图表", exact: true })
      .evaluate((el) => el === document.activeElement),
  );
  assert.deepEqual(errors, []);
  console.log(
    "PASS: compact resources, ranked search, recent order, scoped clearing, properties, narrow context drawers and Reader theme boundaries",
  );
} finally {
  await browser.close();
}
