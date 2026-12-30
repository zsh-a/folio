// Measure a production build without depending on a particular machine's clock speed.
// Gate structural work, not timings: delayed paint on a loaded CI host is not a rescan.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { requireFrom } from "./lib/paths.mjs";
import { pdfFixture } from "./lib/reader-pdf-fixture.mjs";
import { startPwaServer } from "./lib/pwa-server.mjs";

const { ZipWriter, BlobWriter, TextReader } = requireFrom("reader")("@zip.js/zip.js");
const count = 1500;

async function chapters() {
  const zip = new ZipWriter(new BlobWriter());
  const add = (name, body) => zip.add(name, new TextReader(body), { level: 0 });
  const ids = Array.from({ length: count }, (_, i) => i + 1);
  await add("mimetype", "application/epub+zip");
  await add(
    "META-INF/container.xml",
    '<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="b.opf" media-type="application/oebps-package+xml"/></rootfiles></container>',
  );
  const manifest = ids
    .map((i) => `<item id="p${i}" href="${i}.xhtml" media-type="application/xhtml+xml"/>`)
    .join("");
  const spine = ids.map((i) => `<itemref idref="p${i}"/>`).join("");
  await add(
    "b.opf",
    `<package xmlns="http://www.idpf.org/2007/opf" version="3.0"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>comic demo</dc:title></metadata><manifest><item id="im" href="a.svg" media-type="image/svg+xml"/>${manifest}</manifest><spine>${spine}</spine></package>`,
  );
  // One shared image isolates the cost of opening and parsing each chapter.
  await add(
    "a.svg",
    '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="900"><rect width="500" height="600" fill="#555"/></svg>',
  );
  for (const i of ids)
    await add(
      `${i}.xhtml`,
      `<html xmlns="http://www.w3.org/1999/xhtml"><head><title>Page ${i}</title></head><body><img src="a.svg"/></body></html>`,
    );
  return Buffer.from(await (await zip.close()).arrayBuffer());
}

async function measureEpub(page) {
  const buffer = await chapters();
  const upload = page.getByLabel("导入阅读文件", { exact: true });
  const measure = async () => {
    await page.waitForFunction(() => window.firstImage > 0);
    return page.evaluate(() => ({ ms: window.firstImage, parses: window.parseCount }));
  };
  await upload.setInputFiles({ name: "comic.epub", mimeType: "application/epub+zip", buffer });
  const cold = await measure();
  const preview = await page.evaluate(() => window.opening);
  assert(
    preview && preview.parses < count && preview.ms < cold.ms,
    "opening page precedes full EPUB indexing",
  );
  await page.locator(".reader-import-progress").waitFor({ state: "hidden" });
  await page.reload();
  const warm = await measure();
  console.log("EPUB", { bytes: buffer.length, preview, cold, warm });
  assert(cold.parses >= count, "fixture did not exercise XHTML parsing");
  assert(warm.parses < 10, "reopening a valid EPUB index must not parse every chapter");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "浏览漫画页", exact: true }).click();
  await page.getByRole("spinbutton", { name: "跳到页码" }).fill(String(count));
  await page.getByRole("button", { name: "跳转", exact: true }).click();
  await page.locator(`[data-comic-index="${count - 1}"] img`).waitFor();
}

async function measureSearch(page) {
  const box = page.getByLabel("在书库中搜索", { exact: true });
  const search = async (query, total) => {
    const started = await page.evaluate(() => {
      window.textRequests = 0;
      return performance.now();
    });
    if (query) await box.fill(query);
    else await page.getByRole("button", { name: "加载更多搜索结果", exact: true }).click();
    await page.waitForFunction(
      ({ query, total }) => {
        const hits = document.querySelectorAll(".reader-search-result");
        return hits.length === total && (total > 1 || hits[0].textContent.includes(query));
      },
      { query, total },
    );
    const result = await page.evaluate(
      (started) => ({ ms: Math.round(performance.now() - started), requests: window.textRequests }),
      started,
    );
    console.log("PDF", query || "next", total, result);
    return result.requests;
  };
  await page.keyboard.press("Control+f");
  await box.waitFor();
  assert(
    (await search("Readable page 1500", 1)) > count / 2,
    "fixture did not exercise PDF text extraction",
  );
  assert.equal(await search("Readable page 1499", 1), 0, "search must reuse extracted text");
  await search("Readable page", 80);
  for (const n of [160, 240, 320]) assert.equal(await search("", n), 0);
  await page.reload();
  await page.locator(".reader-pdf-page.is-active .is-ready").waitFor();
  if (!(await box.isVisible())) await page.keyboard.press("Control+f");
  await box.waitFor();
  assert(
    (await search("Readable page 1498", 1)) < 10,
    "reopening a book must reuse its text index",
  );
}

async function measureStrip(page) {
  const click = (name) => page.getByRole("button", { name, exact: true }).click();
  await click("更多阅读操作");
  await page.getByRole("menuitemcheckbox", { name: "漫画模式", exact: true }).click();
  await page.locator(".reader-comic-viewport").waitFor();
  await page.keyboard.press("Escape");
  await click("打开漫画画面设置");
  await click("条漫");
  await click("关闭漫画画面设置");
  await page.locator(".reader-comic-settings-sheet").waitFor({ state: "hidden" });
  await page.keyboard.press("f");
  await page.waitForLoadState("networkidle");
  const stats = await page.evaluate(async () => {
    const root = document.querySelector(".reader-comic-viewport");
    let peak = 0,
      maxMounted = 0;
    const delays = [];
    let previous = performance.now();
    for (const delta of [24, 120, 24]) {
      for (let i = 0; i < 120; i++) {
        await new Promise(requestAnimationFrame);
        const now = performance.now();
        delays.push(now - previous);
        previous = now;
        const canvases = [...root.querySelectorAll(".reader-comic-frame canvas")];
        maxMounted = Math.max(maxMounted, canvases.length);
        peak = Math.max(
          peak,
          canvases.reduce((sum, c) => sum + c.width * c.height * 4, 0),
        );
        root.scrollTop += delta;
      }
    }
    delays.sort((a, b) => a - b);
    return { maxMounted, peakMiB: peak / 1048576, p95ms: delays[Math.floor(delays.length * 0.95)] };
  });
  await page.waitForFunction(() => {
    const visible = document.elementFromPoint(150, 410)?.closest("[data-comic-index]");
    return (
      Number(visible?.dataset.comicIndex) > 30 && visible.querySelector("canvas")?.width >= 780
    );
  });
  console.log("PDF strip", stats);
  assert(stats.maxMounted > 0 && stats.maxMounted <= 10, "page window must stay bounded");
  assert(stats.peakMiB <= 36, "mounted canvas RGBA budget exceeded");
}

async function instrument(page) {
  await page.addInitScript(() => {
    window.parseCount = 0;
    window.textRequests = 0;
    const parse = Object.getOwnPropertyDescriptor(DOMParser.prototype, "parseFromString").value;
    DOMParser.prototype.parseFromString = function (...args) {
      window.parseCount++;
      return parse.apply(this, args);
    };
    for (const type of [Worker, MessagePort]) {
      const post = Object.getOwnPropertyDescriptor(type.prototype, "postMessage").value;
      type.prototype.postMessage = function (msg, ...rest) {
        if (msg?.action === "GetTextContent") window.textRequests++;
        return post.call(this, msg, ...rest);
      };
    }
    document.addEventListener(
      "change",
      (event) => {
        if (event.target.type === "file") {
          window.start = performance.now();
          window.parseCount = 0;
        }
      },
      true,
    );
    document.addEventListener(
      "load",
      (event) => {
        if (event.target.matches?.(".reader-epub-opening img") && !window.opening)
          window.opening = {
            ms: Math.round(performance.now() - window.start),
            parses: window.parseCount,
          };
        if (event.target.matches?.(".reader-comic-frame img") && !window.firstImage)
          window.firstImage = Math.round(performance.now() - (window.start ?? 0));
      },
      true,
    );
  });
}

const server = await startPwaServer();
const browser = await chromium.launch({ args: ["--disable-gpu"] });
try {
  const errors = [];
  for (const run of [measureEpub, measureSearch, measureStrip]) {
    const mobile = run !== measureSearch;
    const page = await browser.newPage({
      viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 820 },
      deviceScaleFactor: mobile ? 2 : 1,
      hasTouch: mobile,
    });
    page.on("pageerror", (error) => errors.push(error.message));
    await instrument(page);
    await page.goto(server.origin + "/pwa/reader/");
    await page.locator(".reader-reading-scroll").waitFor();
    await page.waitForLoadState("networkidle");
    if (run !== measureEpub) {
      await page.getByLabel("导入阅读文件", { exact: true }).setInputFiles({
        name: "synthetic.pdf",
        mimeType: "application/pdf",
        buffer: pdfFixture(count),
      });
      await page.locator(".reader-pdf-page.is-active .is-ready").waitFor();
    }
    await run(page);
    await page.close();
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  await server.close();
}
