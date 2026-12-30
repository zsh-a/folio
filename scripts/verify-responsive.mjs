import { openLibrary, readNote } from "./lib/knowledge-source.mjs";
import { openActionMenu, openStudioPanel } from "./lib/app-controls.mjs";
import { closeTopBar, openTopBar, openWorkspaceOptions } from "./lib/topbar.mjs";
/* 响应式验证：三档语义断点 + 容器降级 + 矮窗/安全区 + reduced-motion。
 *
 * BASE_URL 语义与其他走查脚本一致（verify-ci 注入 dev server 地址）。
 * 断言分 6 组，逐组输出 PASS/FAIL；任一组失败进程退出码非 0。
 * 容器阈值用「元素样式注入 + 真实布局宽度」触发：--w-context-override 令牌与
 * 工作区容器的实际宽度
 * 直接驱动布局宽度，dock-panel / ui-body 改写容器自身 width，均需实测宽度
 * 跨过阈值后才断言降级形态，避免空断言。 */
import assert from "node:assert/strict";
import { chromium } from "playwright";

const origin = new URL(process.env.BASE_URL ?? "http://localhost:5199").origin;
const browser = await chromium.launch({ args: ["--disable-dev-shm-usage"] });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));

const BP_MD = 720; // --bp-md 45em
const BP_LG = 1100; // --bp-lg 68.75em

const results = [];
async function group(name, run) {
  try {
    await run();
    results.push([name, "PASS"]);
    console.log(`PASS: ${name}`);
  } catch (error) {
    results.push([name, "FAIL"]);
    process.exitCode = 1;
    console.error(
      `FAIL: ${name}\n  ${String(error.message ?? error)
        .split("\n")
        .join("\n  ")}`,
    );
  }
}

const settle = (ms = 320) => page.waitForTimeout(ms);

async function noHScroll(label) {
  const size = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  assert(
    size.scrollWidth <= size.innerWidth + 1,
    `${label}: 横向溢出 scrollWidth=${size.scrollWidth} > innerWidth=${size.innerWidth}`,
  );
}

async function topbarFits(label) {
  if (
    (await page.locator('.knowledge-app[data-page="document"]').isVisible()) &&
    page.viewportSize().width <= BP_MD
  ) {
    assert(!(await page.locator(".workspace-rail").isVisible()), "正文只保留文档工具栏");
    const back = page.getByRole("button", { name: "返回笔记库", exact: true });
    await back.click({ trial: true });
    return;
  }
  const bar = await openTopBar(page);
  const bounds = await bar.evaluate((el) => ({
    width: el.scrollWidth,
    available: el.clientWidth,
    height: el.getBoundingClientRect().height,
    viewport: innerHeight,
  }));
  assert(bounds.width <= bounds.available + 1, label + ": navigation horizontal overflow");
  assert(bounds.height <= bounds.viewport + 1, label + ": navigation vertical overflow");
  await closeTopBar(page);
}

function parseDurationMs(value) {
  return Math.max(
    ...value
      .split(",")
      .map((part) => {
        const trimmed = part.trim();
        const amount = Number.parseFloat(trimmed);
        return trimmed.endsWith("ms") ? amount : amount * 1000;
      })
      .concat(0),
  );
}

/* ---------- 准备：一篇带标题层级的笔记（大纲/缩进探针需要 data-depth 项） ---------- */

let noteId;
{
  await page.goto(`${origin}/knowledge`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "新建笔记", exact: true }).first().click();
  await page.waitForURL((url) => url.searchParams.get("note") !== null);
  noteId = new URL(page.url()).searchParams.get("note");
  await page.getByLabel("笔记标题", { exact: true }).fill("响应式验证笔记");
  await page
    .getByLabel("笔记正文", { exact: true })
    .fill(
      [
        "# 一级标题",
        "开头段落。响应式布局必须在任何等效视口下不产生横向滚动，且核心功能始终可达。",
        "",
        "## 二级标题 A",
        "二级内容。".repeat(20),
        "",
        "### 三级标题",
        "三级内容。",
        "",
        "## 二级标题 B",
        "结尾段落。",
      ].join("\n"),
    );
  await page
    .locator('[data-testid="knowledge-status"] .knowledge-status-line')
    .filter({ hasText: /^(已保存|已同步)/u })
    .waitFor({ timeout: 20_000 });
}
const knowledgeUrl = `${origin}/knowledge?note=${noteId}`;
async function openKnowledge() {
  await page.goto(knowledgeUrl, { waitUntil: "networkidle" });
  await page.locator(".knowledge-app").waitFor({ timeout: 20_000 });
  await page.getByLabel("笔记标题", { exact: true }).waitFor({ timeout: 20_000 });
  await settle(200);
}

async function openRestore() {
  if (page.url() !== knowledgeUrl) await openKnowledge();
  const actions = await openActionMenu(page, "更多操作");
  await actions.getByRole("menuitem", { name: "笔记库管理", exact: true }).click();
  await actions.getByRole("menuitem", { name: "恢复 ZIP 备份", exact: true }).click();
  await page.getByRole("dialog", { name: "恢复备份", exact: true }).waitFor();
}

/* ---------- 1. 320px reflow（WCAG 1.4.10） ---------- */

await group("1. 320px reflow（WCAG 1.4.10，禁双向滚动）", async () => {
  await page.setViewportSize({ width: 320, height: 256 });
  for (const [name, url] of [
    ["knowledge", knowledgeUrl],
    ["studio", `${origin}/studio`],
    ["home", `${origin}/`],
  ]) {
    await page.goto(url, { waitUntil: "networkidle" });
    await settle(300);
    await noHScroll(`320×256 ${name}`);
    await topbarFits(`320×256 ${name}`);
  }

  // 单行工具栏的次要操作仍可达，面板在矮窗内独立滚动。
  const options = await openWorkspaceOptions(page);
  assert(await options.getByRole("radio", { name: "浅色", exact: true }).isVisible());
  await options.evaluate((el) =>
    Promise.allSettled(el.getAnimations().map((effect) => effect.finished)),
  );
  const optionsBox = await options.boundingBox();
  assert(
    optionsBox &&
      optionsBox.x >= 0 &&
      optionsBox.x + optionsBox.width <= 321 &&
      optionsBox.y + optionsBox.height <= 257,
  );
  await options.getByRole("button", { name: "打开命令面板", exact: true }).click();
  await page.getByRole("dialog", { name: "命令面板", exact: true }).waitFor();
  await page.keyboard.press("Escape");
  await page.getByRole("dialog", { name: "命令面板", exact: true }).waitFor({ state: "hidden" });
  assert(
    await page
      .getByRole("button", { name: "展开工作区导航", exact: true })
      .evaluate((el) => el === document.activeElement),
  );

  // 对话框打开态
  await openKnowledge();
  await page.keyboard.press("Control+o");
  await page.locator("[role=dialog].knowledge-switcher").waitFor({ state: "visible" });
  await settle(250);
  await noHScroll("320×256 knowledge 对话框打开");
  await page.keyboard.press("Escape");
  await page.locator("[role=dialog].knowledge-switcher").waitFor({ state: "hidden" });

  // 窄屏笔记列表与工作区抽屉
  await page.getByRole("button", { name: "返回笔记库", exact: true }).click();
  await page.locator(".knowledge-app[data-page=library]").waitFor();
  await settle(300);
  await noHScroll("320×256 knowledge 列表打开");
  await page.getByRole("button", { name: "响应式验证笔记", exact: true }).click();
  await settle(300);

  await page.goto(`${origin}/studio`, { waitUntil: "networkidle" });
  await page.locator(".studio-dock-shell").waitFor({ timeout: 20_000 });
  await page.getByRole("button", { name: "打开工作区面板", exact: true }).click();
  const panels = page.getByRole("dialog", { name: "工作区面板", exact: true });
  await panels.waitFor();
  assert(await panels.evaluate((element) => element.matches("[data-open][aria-modal=true]")));
  await settle(300);
  await noHScroll("320×256 studio 面板抽屉打开");
  await page.keyboard.press("Escape");
  await settle(250);
  await noHScroll("320×256 studio 面板抽屉关闭");
});

/* ---------- 2. 400% 缩放等效（320px 视口 + 根字号 64px） ---------- */

await group("2. 400% 缩放等效（320px + root 64px 核心功能可达）", async () => {
  await page.setViewportSize({ width: 320, height: 256 });
  await openKnowledge();
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "64px";
  });
  await settle(250);

  // 新建统一从工具栏菜单进入，窄屏与放大字号下仍可操作。
  const actions = await openActionMenu(page, "更多操作");
  await actions.getByRole("menuitem", { name: "笔记库管理", exact: true }).click();
  const create = actions.getByRole("menuitem", { name: "新建笔记", exact: true });
  const createBox = await create.boundingBox();
  assert(createBox !== null && createBox.x >= -1 && createBox.x + createBox.width <= 321);
  await create.click();
  await page.waitForURL((url) => url.searchParams.get("note") !== noteId);

  // 搜索从列表页全局导航进入，正文专注显示。
  await openLibrary(page);
  await openTopBar(page);
  const search = page.getByRole("button", { name: "打开全局搜索" });
  await search.click();
  await page.locator("[role=dialog].studio-search-dialog").waitFor({ state: "visible" });
  await settle(200);
  await noHScroll("320px/64px 搜索对话框");
  await page.keyboard.press("Escape");
  await page.locator("[role=dialog].studio-search-dialog").waitFor({ state: "hidden" });

  // 窄屏也能直接切换编辑和阅读；源码从写作工具进入。
  await openKnowledge();
  const edit = page.getByRole("button", { name: "编辑", exact: true });
  await readNote(page);
  await page.locator(".knowledge-prose").waitFor({ state: "visible" });
  await edit.click();
  await page.getByLabel("笔记正文").waitFor({ state: "visible" });
  await page.locator(".knowledge-prose").waitFor({ state: "detached" });
  await page.getByRole("button", { name: "更多写作工具" }).click();
  const menu = page.locator(".knowledge-tools-menu");
  assert.equal(await menu.getByRole("button", { name: /^(编辑|阅读)$/u }).count(), 0);
  await menu.getByRole("button", { name: "源码", exact: true }).click();
  await page.locator('.knowledge-editor[data-source="on"]').waitFor();
  await edit.click();
  await page.locator(".knowledge-editor:not([data-source])").waitFor();

  // 文本不溢出
  await noHScroll("320px/64px knowledge");
  await topbarFits("320px/64px knowledge");
  for (const url of [`${origin}/studio`, `${origin}/`]) {
    await page.goto(url, { waitUntil: "networkidle" });
    await settle(300);
    await noHScroll(`320px/64px ${url}`);
  }
  await page.evaluate(() => {
    document.documentElement.style.removeProperty("font-size");
  });
});

/* ---------- 3. 连续拉伸探针（320→1920→320 + 三态切换） ---------- */

async function threeState(width) {
  const state = await page.evaluate(() => ({
    available: document.querySelector(".workspace-view").clientWidth,
  }));
  assert(await page.getByRole("button", { name: "返回笔记库", exact: true }).isVisible());
  assert(!(await page.locator(".knowledge-library").isVisible()), "笔记正文不与目录并排显示");
  assert(await page.locator(".knowledge-library").evaluate((el) => el.inert));
  assert(
    !(await page.locator(".knowledge-document > .knowledge-context").isVisible()),
    "上下文默认按需展开",
  );
  if (state.available <= BP_MD) {
    await page.getByRole("button", { name: "大纲、链接与属性", exact: true }).click();
  } else await page.getByRole("button", { name: "展开上下文栏", exact: true }).click();
  if (state.available < BP_LG) {
    const info = page.getByRole("dialog", { name: "笔记信息", exact: true });
    await info.waitFor();
    assert(await info.evaluate((element) => element.matches("[data-open][aria-modal=true]")));
    await noHScroll(`${width}px 笔记信息抽屉`);
    await page.keyboard.press("Escape");
    await info.waitFor({ state: "hidden" });
  } else {
    await page.locator(".knowledge-document > .knowledge-context").waitFor();
    await page.getByRole("button", { name: "收起上下文栏", exact: true }).click();
    await page.locator(".knowledge-document > .knowledge-context").waitFor({ state: "hidden" });
  }
}

await group("3. 连续拉伸 320→1920→320（无溢出 + 三态正确切换）", async () => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openKnowledge();
  const widths = [320, 520, 700, 760, 960, 1200, 1500, 1920];
  for (const width of [...widths, ...[...widths].reverse()]) {
    await page.setViewportSize({ width, height: 900 });
    await settle(320);
    await noHScroll(`拉伸 ${width}px`);
    await topbarFits(`拉伸 ${width}px`);
    await threeState(width);
  }

  // 列表占满工作区，返回时保留同一篇文档和筛选条件。
  await page.setViewportSize({ width: 520, height: 900 });
  const main = page.locator(".knowledge-main");
  const library = page.getByRole("main", { name: "笔记库" });
  const toggle = page.getByRole("button", { name: "返回笔记库", exact: true });
  await toggle.click();
  await library.waitFor();
  assert(!(await main.isVisible()));
  assert(Math.abs((await library.boundingBox()).width - 520) <= 1);
  const search = library.getByLabel("筛选笔记列表", { exact: true });
  await search.fill("响应式");
  await page.getByRole("button", { name: "响应式验证笔记", exact: true }).click();
  await main.waitFor();
  assert.equal(await page.getByLabel("笔记标题", { exact: true }).inputValue(), "响应式验证笔记");
  await toggle.click();
  assert.equal(await search.inputValue(), "响应式");
  await search.fill("");
  await page.getByRole("button", { name: "响应式验证笔记", exact: true }).click();
  await page.setViewportSize({ width: 1440, height: 1000 });
  await settle(320);
});

/* ---------- 4. 容器查询断言（真实布局宽度跨阈值） ---------- */

await group("4. 笔记列表与容器查询（kb-rail/kb-main/dock-panel/ui-body）", async () => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await openKnowledge();

  // 同一视口改变内部宽度，验证列表和行尾操作。
  await openLibrary(page);
  for (const width of [320, 760]) {
    await page.locator(".workspace-view").evaluate((el, w) => {
      el.style.flex = "0 0 " + w + "px";
    }, width);
    await page
      .locator(`.workspace-view[data-layout="${width === 320 ? "compact" : "medium"}"]`)
      .waitFor();
    const row = page.locator(".knowledge-result").first();
    assert(await row.evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
    await page.getByRole("button", { name: "笔记操作：响应式验证笔记" }).click({ trial: true });
  }
  await page.locator(".workspace-view").evaluate((el) => el.style.removeProperty("flex"));
  await page.getByRole("button", { name: "响应式验证笔记", exact: true }).click();
  await page.locator(".workspace-view[data-layout=expanded]").waitFor();
  // 信息面板按需展开：窄容器隐藏视图计数，大纲缩进减半。
  await page.getByRole("button", { name: "展开上下文栏", exact: true }).click();
  await page
    .getByRole("group", { name: "笔记信息视图", exact: true })
    .getByRole("button", { name: /^大纲/u })
    .click();
  const railProbe = () =>
    page.evaluate(() => {
      const rail = document.querySelector(".knowledge-document > .knowledge-context");
      return {
        width: rail.getBoundingClientRect().width,
        counts: [...rail.querySelectorAll(".ui-resource-views > button > span")].map(
          (span) => getComputedStyle(span).display,
        ),
        indent: [...rail.querySelectorAll("button[data-depth]")].map((button) => [
          Number(button.dataset.depth),
          Number.parseFloat(getComputedStyle(button).paddingLeft),
        ]),
      };
    });
  // 右栏宽度链条（--context-width）在 .knowledge-document 上解析，注入点必须与
  // PanelResizer 的写入目标一致：写到右栏的布局父级，而不是右栏自身。
  const setRailWidth = (width) =>
    page.evaluate((value) => {
      const doc = document.querySelector(".knowledge-document");
      if (value === null) doc.style.removeProperty("--w-context-override");
      else doc.style.setProperty("--w-context-override", value);
    }, width);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await settle(250);
  await setRailWidth("300px");
  await settle(320);
  const railWide = await railProbe();
  assert(railWide.width >= 220, `kb-rail 基线宽度应 ≥220（${railWide.width}）`);
  assert(
    railWide.counts.length > 0 && railWide.counts.every((display) => display !== "none"),
    "kb-rail 基线应显示小节计数",
  );
  const deepIndents = railWide.indent.filter(([depth]) => depth >= 2);
  assert(deepIndents.length > 0, "大纲应有二级以上条目（缩进探针）");
  await setRailWidth("160px");
  await settle(320);
  const railNarrow = await railProbe();
  assert(railNarrow.width < 180, `kb-rail 探针应跨过 180 阈值（${railNarrow.width}）`);
  assert(
    railNarrow.counts.every((display) => display === "none"),
    "kb-rail<180 应隐藏小节计数",
  );
  for (const [depth, indent] of railNarrow.indent) {
    if (depth < 2) continue;
    const baseline = railWide.indent.find(([d]) => d === depth)?.[1];
    assert.equal(indent, baseline / 2, `kb-rail<180 大纲 depth=${depth} 缩进应减半`);
  }
  await setRailWidth(null);
  await settle(320);
  await page.getByRole("button", { name: "收起上下文栏", exact: true }).click();
  await page.locator(".knowledge-document > .knowledge-context").waitFor({ state: "hidden" });

  // 保持桌面视口，将工作区缩至手机宽度，编辑器不应重挂载。
  const editor = await page.getByLabel("笔记正文", { exact: true }).elementHandle();
  for (const [size, layout] of [
    [930, "medium"],
    [390, "compact"],
    [1200, "expanded"],
  ]) {
    await page.locator(".workspace-view").evaluate((el, w) => {
      el.style.flex = "0 0 " + w + "px";
    }, size);
    await page.locator(`.knowledge-app[data-layout="${layout}"]`).waitFor();
    assert(await editor.evaluate((el) => el.isConnected));
    assert(
      await page
        .locator(".knowledge-toolbar")
        .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    );
  }
  await page.locator(".workspace-view").evaluate((el) => el.style.removeProperty("flex"));
  await readNote(page);
  await page.getByRole("button", { name: "编辑", exact: true }).click();
  await page.getByLabel("笔记正文").waitFor({ state: "visible" });
  await page.locator(".knowledge-prose").waitFor({ state: "detached" });

  // dock-panel < 420：面板按钮 icon-only（同一视口内宽/窄容器对照）
  await page.goto(`${origin}/studio`, { waitUntil: "networkidle" });
  await page.locator(".studio-dock-shell").waitFor({ timeout: 20_000 });
  await page.keyboard.press("Escape");
  await openStudioPanel(page, "存储");
  await openStudioPanel(page, "控制台");
  await settle(400);
  const dockProbe = () =>
    page.evaluate(() =>
      [...document.querySelectorAll(".studio-dock .dv-content-container")].map((container) => ({
        text: container.textContent.trim().slice(0, 12),
        width: container.getBoundingClientRect().width,
        buttons: [...container.querySelectorAll("button:has(> svg)")].map((button) => ({
          label: (button.getAttribute("aria-label") ?? button.textContent ?? "")
            .trim()
            .slice(0, 10),
          font: getComputedStyle(button).fontSize,
        })),
      })),
    );
  const dock = await dockProbe();
  const armed = dock.filter((box) => box.buttons.length > 0);
  const narrow = armed.filter((box) => box.width < 420);
  const wide = armed.filter((box) => box.width >= 420);
  assert(narrow.length > 0, "应存在窄 dock-panel（按钮降级探针）");
  assert(wide.length > 0, "应存在宽 dock-panel（按钮未降级对照）");
  for (const box of narrow)
    for (const button of box.buttons)
      assert.equal(button.font, "0px", `dock-panel<420（${box.text}）${button.label} 应 icon-only`);
  for (const box of wide)
    for (const button of box.buttons)
      assert.notEqual(
        button.font,
        "0px",
        `dock-panel≥420（${box.text}）${button.label} 应保留文字`,
      );
  // 容器拉宽 → 降级解除（真实布局宽度跨阈值）
  const widened = await page.evaluate(async () => {
    const target = [...document.querySelectorAll(".studio-dock .dv-content-container")].find(
      (container) => container.getBoundingClientRect().width < 420,
    );
    target.style.width = "520px";
    await new Promise((resolve) => setTimeout(resolve, 200));
    const state = {
      width: target.getBoundingClientRect().width,
      buttons: [...target.querySelectorAll("button:has(> svg)")].map(
        (button) => getComputedStyle(button).fontSize,
      ),
    };
    target.style.removeProperty("width");
    return state;
  });
  assert(widened.width >= 420, `dock-panel 探针应跨过 420 阈值（${widened.width}）`);
  assert(
    widened.buttons.length > 0 && widened.buttons.every((size) => size !== "0px"),
    "dock-panel≥420 后按钮文字应恢复",
  );

  // ui-body < 400：表单 label 上置堆叠
  await openRestore();
  const bodyProbe = (width) =>
    page.evaluate(async (value) => {
      const body = document.querySelector("[role=dialog][data-open] .ui-dialog-body");
      const label = body.querySelector(
        "label:has(> input:not([type=radio], [type=checkbox]), > .ui-choice, > textarea)",
      );
      if (value !== null) body.style.width = value;
      await new Promise((resolve) => setTimeout(resolve, 150));
      const state = {
        width: body.getBoundingClientRect().width,
        display: getComputedStyle(label).display,
        direction: getComputedStyle(label).flexDirection,
      };
      body.style.removeProperty("width");
      return state;
    }, width);
  const bodyWide = await bodyProbe(null);
  assert(bodyWide.width >= 400, `ui-body 基线宽度应 ≥400（${bodyWide.width}）`);
  assert.notEqual(bodyWide.direction, "column", "ui-body 基线 label 应保持行内布局");
  const bodyNarrow = await bodyProbe("300px");
  assert(bodyNarrow.width < 400, `ui-body 探针应跨过 400 阈值（${bodyNarrow.width}）`);
  assert.equal(bodyNarrow.display, "flex", "ui-body<400 label 应变为堆叠容器");
  assert.equal(bodyNarrow.direction, "column", "ui-body<400 label 应上置堆叠");
  await page.keyboard.press("Escape");
  await page.getByRole("dialog", { name: "恢复备份" }).waitFor({ state: "hidden" });
});

/* ---------- 5. 矮窗与安全区 ---------- */

await group("5. 矮窗（1440×480）全屏 sheet + 安全区 max() 兜底", async () => {
  await openRestore();
  await page.setViewportSize({ width: 1440, height: 480 });
  await settle(350);
  const sheet = await page.evaluate(() => {
    const dialog = document.querySelector("[role=dialog][data-open].ui-dialog");
    const rect = dialog.getBoundingClientRect();
    const body = dialog.querySelector(".ui-dialog-body");
    return {
      rect: {
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height: rect.height,
        bottom: rect.bottom,
        right: rect.right,
      },
      bodyPaddingBottom: Number.parseFloat(getComputedStyle(body).paddingBottom),
      bodyOverflowY: getComputedStyle(body).overflowY,
    };
  });
  assert(sheet.rect.x >= -1, `sheet 不应左溢出（x=${sheet.rect.x}）`);
  assert(sheet.rect.right <= 1440 + 1, `sheet 不应右溢出（right=${sheet.rect.right}）`);
  assert(sheet.rect.width >= 1440 - 2, `矮窗对话框应全宽（width=${sheet.rect.width}）`);
  assert(
    sheet.rect.height >= 450 && sheet.rect.height <= 480,
    `sheet 高度应占满矮窗（height=${sheet.rect.height}）`,
  );
  assert(
    sheet.rect.bottom <= 480 + 1 && sheet.rect.bottom >= 480 - 4,
    `sheet 应底对齐（bottom=${sheet.rect.bottom}）`,
  );
  assert(
    ["auto", "scroll"].includes(sheet.bodyOverflowY),
    `sheet 内容应可滚动（overflow-y=${sheet.bodyOverflowY}）`,
  );
  assert(
    sheet.bodyPaddingBottom >= 20,
    `对话框体应保留安全区 max() 下限（${sheet.bodyPaddingBottom}px）`,
  );
  await noHScroll("1440×480 对话框 sheet");
  await page.keyboard.press("Escape");
  await page.getByRole("dialog", { name: "恢复备份" }).waitFor({ state: "hidden" });
  await topbarFits("1440×480");

  // 安全区：env() 在桌面为 0，max() 应退到令牌下限（断言 padding 存在）
  await page.setViewportSize({ width: 320, height: 800 });
  await settle(350);
  await page.getByRole("button", { name: "返回笔记库", exact: true }).click();
  await page.locator(".knowledge-library").waitFor();
  const safe = await page.evaluate(() => {
    const side = document.querySelector(".knowledge-library");
    const toolbar = document.querySelector(".knowledge-toolbar");
    const px = (value) => Number.parseFloat(value);
    return {
      sideBottom: px(getComputedStyle(side).paddingBottom),
      sideLeft: px(getComputedStyle(side).paddingLeft),
      toolbarLeft: px(getComputedStyle(toolbar).paddingLeft),
      toolbarRight: px(getComputedStyle(toolbar).paddingRight),
    };
  });
  assert(safe.sideBottom >= 12, `侧栏 padding-bottom 应有安全区兜底（${safe.sideBottom}px）`);
  assert(safe.sideLeft >= 16, `侧栏 padding-left 应有安全区兜底（${safe.sideLeft}px）`);
  assert(
    safe.toolbarLeft >= 8 && safe.toolbarRight >= 8,
    `单行工具栏左右应有间距兜底（${safe.toolbarLeft}/${safe.toolbarRight}px）`,
  );
  await noHScroll("320×800 安全区检查");
  await page.getByRole("button", { name: "响应式验证笔记", exact: true }).click();
  await page.locator(".knowledge-library").waitFor({ state: "hidden" });
});

/* ---------- 6. reduced-motion：形态过渡直达终端 ---------- */

await group("6. reduced-motion：形态过渡 duration ≤ 0.01ms 且直达终端", async () => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await openKnowledge();
  await page.getByRole("button", { name: "展开上下文栏", exact: true }).click();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await settle(150);
  const durations = await page.evaluate(() => {
    const targets = {
      sidebar: document.querySelector(".knowledge-library"),
      rail: document.querySelector(".knowledge-document > .knowledge-context"),
      toolbar: document.querySelector(".knowledge-toolbar"),
      toolsMenu: document.querySelector(".knowledge-tools-menu"),
    };
    return Object.fromEntries(
      Object.entries(targets).map(([name, element]) => [
        name,
        getComputedStyle(element).transitionDuration,
      ]),
    );
  });
  for (const [name, value] of Object.entries(durations)) {
    assert(
      parseDurationMs(value) <= 0.011,
      `${name} reduced-motion 过渡应终止于 0.01ms（${value}）`,
    );
  }
  // 跨断点不等过渡：形态应直接落位
  await page.setViewportSize({ width: 1024, height: 800 });
  await settle(60);
  let state = await page.evaluate(() => ({
    rail: document.querySelector(".knowledge-document > .knowledge-context")
      ? getComputedStyle(document.querySelector(".knowledge-document > .knowledge-context")).display
      : "none",
    drawer: !!document.querySelector(".knowledge-context-drawer[data-open]"),
  }));
  assert.equal(state.rail, "none", "reduced-motion 跨 bp-lg 应直达终端（右栏收起）");
  assert.equal(state.drawer, true, "已打开的笔记信息应随窗口变窄切换为抽屉");
  await openKnowledge();
  assert(
    !(await page.locator(".knowledge-context-drawer").isVisible()),
    "重新进入窄屏时桌面右栏偏好不应自动打开抽屉",
  );
  await page.getByRole("button", { name: "展开上下文栏", exact: true }).click();
  const info = page.getByRole("dialog", { name: "笔记信息", exact: true });
  assert(
    await info.evaluate((el) => el.matches("[data-open][aria-modal=true]")),
    "按需打开笔记信息应显示模态抽屉",
  );
  await page.setViewportSize({ width: 1440, height: 1000 });
  await settle(60);
  state = await page.evaluate(() => ({
    rail: getComputedStyle(document.querySelector(".knowledge-document > .knowledge-context"))
      .display,
    drawer: !!document.querySelector(".knowledge-context-drawer[data-open]"),
  }));
  assert.notEqual(state.rail, "none", "reduced-motion 回跨 bp-lg 应直达终端（右栏显示）");
  assert.equal(state.drawer, false, "reduced-motion 回跨 bp-lg 应直达终端（信息抽屉收起）");
  await page.getByRole("button", { name: "收起上下文栏", exact: true }).click();

  await page.goto(`${origin}/studio`, { waitUntil: "networkidle" });
  await page.locator(".studio-dock-shell").waitFor({ timeout: 20_000 });
  const drawerDurations = await page.evaluate(() => [
    getComputedStyle(document.querySelector(".studio-mobile-panel-surface")).transitionDuration,
  ]);
  for (const value of drawerDurations) {
    assert(parseDurationMs(value) <= 0.011, `工作区抽屉 reduced-motion 过渡应终止（${value}）`);
  }
  await page.emulateMedia({ media: null, reducedMotion: "no-preference" });
});

assert.deepEqual(errors, [], "页面不应有未捕获异常");

const failed = results.filter(([, status]) => status === "FAIL").length;
console.log(
  failed === 0
    ? `responsive verification PASSED（6 组断言全绿）`
    : `responsive verification FAILED（${failed}/6 组失败）`,
);
await browser.close();
