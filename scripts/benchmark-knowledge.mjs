// Production assets, synthetic documents and a fresh storage partition per
// sample. Gate the amount of work; report timings rather than asserting CPU speed.
import { openWritingTools } from "./lib/knowledge-source.mjs";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { startPwaServer } from "./lib/pwa-server.mjs";

const rich =
  "# 研究记录\n\n中文测试 **重点** 与 [[note|别名]] [资源](https://example.com)\n\n- [ ] 待办事项\n\n```js\nconst value = 42;\n```\n\n";
const plain = "这是一段普通的中文文字，用于测量长文输入。\n\n";
const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
const button = (page, name) => page.getByRole("button", { name, exact: true });
const frame = (page) =>
  page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );

async function measureReading(page) {
  await openWritingTools(page);
  await page.evaluate(() => {
    window.slow = [];
    document.addEventListener(
      "click",
      () => {
        window.start = performance.now();
      },
      { capture: true, once: true },
    );
  });
  await button(page, "只读阅读").click();
  await page
    .locator(".knowledge-prose :is(h1,p,pre,li):not([data-reading-pending])")
    .first()
    .waitFor();
  await frame(page);
  return page.evaluate(() => ({
    readMs: Math.round(performance.now() - window.start),
    nodes: document.querySelectorAll(".knowledge-prose *").length,
    longestMs: Math.round(Math.max(0, ...window.slow)),
  }));
}

// The word count and reading view use the same analysis snapshot. Don't
// mistake the cost of a cold parse or an unfinished autosave for a mode switch.
async function waitForSnapshot(page, previous = "") {
  const count = await page.waitForFunction((previous) => {
    const text = document.querySelector(".knowledge-document-stats > span")?.textContent;
    const saved = !Object.keys(localStorage).some((key) =>
      key.startsWith("folio/knowledge-draft/"),
    );
    return saved && text && text !== previous && text;
  }, previous);
  return count.jsonValue();
}

async function checkResizeAtEnd(page) {
  // With the outline open, switching to compact mode also replaces the
  // sidebar with a sheet. Both reflows must preserve the same reading anchor.
  await button(page, "展开上下文栏").click();
  const viewport = page.locator(".knowledge-content").first();
  await viewport.evaluate((el) => (el.scrollTop = el.scrollHeight));
  await frame(page);
  await page.setViewportSize({ width: 390, height: 844 });
  const sheet = page.getByRole("dialog", { name: "笔记信息", exact: true });
  await sheet.waitFor();
  await page.keyboard.press("Escape");
  await sheet.waitFor({ state: "hidden" });
  await frame(page);
  const remaining = await viewport.evaluate(
    (el) => el.scrollHeight - el.scrollTop - el.clientHeight,
  );
  assert(remaining < 32, `mobile reflow lost the end of the note by ${remaining}px`);
  assert((await page.locator(".knowledge-prose").textContent()).includes("xxxxxxxxx"));
}

async function measureNote(page, size, paragraph) {
  await button(page, "新建笔记").first().click();
  await page.getByLabel("笔记正文", { exact: true }).waitFor();
  const text = paragraph.repeat(Math.ceil(size / paragraph.length)).slice(0, size);
  await page.evaluate((text) => {
    const view = document.querySelector(".cm-content").cmTile?.root?.view;
    if (!view) throw Error("Cannot locate CodeMirror view");
    window.slow = [];
    new PerformanceObserver((list) =>
      window.slow.push(...list.getEntries().map((e) => e.duration)),
    ).observe({ type: "longtask" });
    view.dispatch({
      changes: { from: 0, to: view.state.doc.length, insert: text },
      selection: { anchor: text.length },
      scrollIntoView: true,
    });
    view.focus();
  }, text);
  const initialCount = await waitForSnapshot(page);
  await page.evaluate(() => {
    const view = document.querySelector(".cm-content").cmTile.root.view;
    const dispatch = view.dispatch.bind(view);
    window.durations = [];
    window.writes = [];
    const save = Object.getOwnPropertyDescriptor(Storage.prototype, "setItem").value;
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith("folio/knowledge-draft/")) window.writes.push(value.length);
      return save.call(this, key, value);
    };
    view.dispatch = (...args) => {
      const previous = view.state.doc,
        t = performance.now();
      const result = dispatch(...args);
      if (previous !== view.state.doc) window.durations.push(performance.now() - t);
      return result;
    };
  });
  for (let i = 0; i < 9; i++) {
    await page.keyboard.type("x");
    await frame(page);
  }
  const { durations, writes, length } = await page.evaluate(() => ({
    durations: window.durations,
    writes: window.writes,
    length: document.querySelector(".cm-content").cmTile.root.view.state.doc.length,
  }));
  assert.equal(length, size + 9);
  assert.equal(durations.length, 9);
  assert(writes.length >= 9, "each transaction needs a recovery write");
  if (size >= 50000) assert(median(writes) < 1024, "ordinary input rewrote a long draft");
  await waitForSnapshot(page, initialCount);
  const read = await measureReading(page);
  if (size >= 50000) {
    assert(read.nodes < 1500, "reading mounted the entire Markdown tree");
    const viewport = page.locator(".knowledge-content").first();
    await viewport.evaluate((el) => (el.scrollTop = 0));
    await page.locator(".knowledge-reading-slice[data-index='0']").waitFor();
    await viewport.evaluate((el) => (el.scrollTop = el.scrollHeight));
    await page.waitForFunction(() =>
      document.querySelector(".knowledge-prose")?.textContent.includes("xxxxxxxxx"),
    );
    assert((await page.locator(".knowledge-prose *").count()) < 1500);
  }
  await button(page, "编辑").click();
  await page.getByLabel("笔记正文", { exact: true }).waitFor();
  const repeat = await measureReading(page);
  if (paragraph === plain) await checkResizeAtEnd(page);
  console.log({
    kind: paragraph === rich ? "rich" : "plain",
    size,
    transactionMs: +median(durations).toFixed(2),
    draftCodeUnits: median(writes),
    ...read,
    reopenMs: repeat.readMs,
  });
}

async function measureSuggestions(page) {
  const results = await page.evaluate(async () => {
    const manifest = await (await fetch("/build-manifest.json")).json();
    const asset = manifest["knowledge-analysis-workers"].assets.find((path) =>
      path.includes("relations.worker"),
    );
    if (!asset) throw Error("missing offline relationship worker");
    const worker = new Worker("/" + asset, { type: "module" });
    const records = Array.from({ length: 3000 }, (_, i) => ({
      id: "nt-" + i,
      title: "实测文档" + i,
      body: (
        "这是第" +
        i +
        "篇。" +
        "今天研究的是市场流动性变化、成交量和风险分配的关联。\n\n".repeat(100)
      ).slice(0, 2000),
      tags: ["市场"],
      updatedAt: 3000 - i,
    }));
    const send = async (payload) => {
      const result = new Promise((resolve, reject) => {
        worker.onmessage = (e) => resolve(e.data);
        worker.onerror = () => reject(Error("relationship worker failed"));
      });
      const start = performance.now();
      worker.postMessage({ active: "nt-0", removed: [], ...payload });
      const dispatchMs = performance.now() - start;
      const response = await result;
      return {
        dispatchMs: +dispatchMs.toFixed(2),
        totalMs: +(performance.now() - start).toFixed(2),
        mentions: response.mentions.length,
        related: response.related.length,
      };
    };
    try {
      const cold = await send({
        records,
        order: records.map((n) => n.id),
        references: records.map((n) => ({
          id: n.id,
          targets: [],
          ranges: [{ from: 0, to: 2000 }],
        })),
      });
      const next = { ...records[1], body: "提及实测文档0。" };
      const update = await send({
        records: [next],
        references: [{ id: next.id, targets: [], ranges: [{ from: 0, to: next.body.length }] }],
      });
      return { cold, update };
    } finally {
      worker.terminate();
    }
  });
  assert.equal(results.cold.related, 5);
  assert.equal(results.update.mentions, 1);
  console.log("relationships", results);
}
const server = await startPwaServer();
const browser = await chromium.launch({ args: ["--disable-gpu"] });
try {
  const errors = [];
  for (const [size, body] of [
    [2000, rich],
    [50000, rich],
    [150000, rich],
    [400000, rich],
    [150000, plain],
  ]) {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 940 },
      serviceWorkers: "block",
    });
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(server.origin + "/knowledge");
    await measureNote(page, size, body);
    if (size === 2000) await measureSuggestions(page);
    await page.close();
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  await server.close();
}
