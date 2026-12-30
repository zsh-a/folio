import assert from "node:assert/strict";
import {
  baseOrigin,
  collectPageErrors,
  ensureShots,
  launchEphemeralBrowser,
} from "./lib/browser.mjs";

const browser = await launchEphemeralBrowser({ headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = collectPageErrors(page);
  const side = page.getByRole("complementary", { name: "侧边笔记", exact: true });
  const toggle = page.getByRole("button", { name: "打开侧边笔记", exact: true });
  const title = side.getByLabel("侧边笔记标题", { exact: true });
  const body = side.getByLabel("侧边笔记正文", { exact: true });
  const target = side.getByLabel("写入笔记", { exact: true });
  const open = side.getByRole("button", { name: /打开笔记/u });
  const shots = ensureShots();
  page.setDefaultTimeout(20000);
  await page.route("**/*", async (route) => {
    if (/eastmoney|sina|sinajs|gtimg|qq\.com|xueqiu/u.test(new URL(route.request().url()).hostname))
      return route.abort();
    return route.continue();
  });
  await page.goto(baseOrigin() + "/reader", { waitUntil: "networkidle" });
  await page.getByLabel("阅读内容").waitFor();
  await toggle.click();
  await side.getByRole("checkbox", { name: "附上来源", exact: true }).waitFor();
  await title.fill("双栏研究");
  await body.fill("第一段来自阅读。");
  await side.getByRole("button", { name: "关闭侧边笔记", exact: true }).click();
  await side.waitFor({ state: "hidden" });
  await page.reload({ waitUntil: "networkidle" });
  await page.getByLabel("阅读内容").waitFor();
  if (!(await side.isVisible())) await toggle.click();
  assert.equal(await body.inputValue(), "第一段来自阅读。");
  await page.screenshot({ path: shots + "/side-notes-reader.png", animations: "disabled" });
  await body.press("Control+Enter");
  await open.waitFor();
  const id = await target.getAttribute("data-note-id");
  assert.ok(id);
  await page.keyboard.press("Alt+1");
  await page.waitForURL(/\/markets(?:\?|$)/u);
  if (!(await side.isVisible())) await toggle.click();
  await side.locator(".side-notes-source").filter({ hasText: "市场概览" }).waitFor();
  assert.equal(await body.inputValue(), "");
  await page.locator(".ma-header").waitFor();
  await body.fill("第二段来自行情。");
  const chooser = page.getByRole("dialog", { name: "选择写入位置", exact: true });
  const search = chooser.getByLabel("查找已有笔记");
  await target.click();
  await search.fill("不存在的标题");
  await chooser.getByText("没有匹配的笔记").waitFor();
  await search.press("Escape");
  assert.equal(await search.inputValue(), "");
  await search.press("Escape");
  await chooser.waitFor({ state: "hidden" });
  assert.equal(await target.getAttribute("data-note-id"), "");
  await target.click();
  await search.fill("双栏");
  await chooser.getByRole("option", { name: /双栏研究/ }).waitFor();
  await page.screenshot({ path: shots + "/side-notes-choose.png", animations: "disabled" });
  await search.press("Enter");
  await chooser.waitFor({ state: "hidden" });
  assert.equal(await target.getAttribute("data-note-id"), id);
  assert.equal(await body.inputValue(), "第二段来自行情。");
  await page.screenshot({ path: shots + "/side-notes-markets.png", animations: "disabled" });
  await side.getByRole("button", { name: "追加到笔记", exact: true }).click();
  await open.click();
  await page.waitForURL(
    (url) => url.pathname === "/knowledge" && url.searchParams.get("note") === id,
  );
  const editor = page.getByLabel("笔记正文", { exact: true });
  await editor.waitFor();
  const text = await editor.evaluate((el) => el.cmTile.root.view.state.doc.toString());
  assert.equal(text, "第一段来自阅读。\n\n第二段来自行情。");
  const sources = page.getByLabel("来源与引用", { exact: true });
  await sources.getByRole("button", { name: /查看全部来源/u }).click();
  assert.ok(await sources.locator('a[href^="/reader?book="]').count());
  assert.ok(await sources.locator('a[href^="/markets"]').count());
  await page.setViewportSize({ width: 390, height: 844 });
  await page.keyboard.press("Alt+1");
  await page.waitForURL(/\/markets(?:\?|$)/u);
  assert.equal(await side.isVisible(), false);
  assert.equal(await toggle.isVisible(), false);
  assert.deepEqual(errors, []);
  console.log(
    "Side notes PASSED: reader draft recovery, market append, both source links and narrow layout",
  );
} finally {
  await browser.close();
}
