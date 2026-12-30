import assert from "node:assert/strict";
import { ensureShots, launchEphemeralBrowser } from "./lib/browser.mjs";
const url = new URL(process.env.BASE_URL ?? "http://127.0.0.1:5206/");
url.pathname = "/markets";
url.search = "";
const browser = await launchEphemeralBrowser({ headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage(),
  errors = [],
  shots = ensureShots();

page.on("pageerror", (e) => errors.push(e.message));
// Deterministic offline quotes exercise labelled fallback and don't depend on market hours.
await context.route("**/*", async (route) => {
  const request = new URL(route.request().url());
  if (/eastmoney|sina|sinajs|gtimg|qq\.com|xueqiu/u.test(request.hostname)) await route.abort();
  else await route.continue();
});
try {
  await page.addInitScript(() => {
    if (!localStorage.getItem("folio.market-atlas.watchlist.v2"))
      localStorage.setItem("bcr.market-atlas.watchlist.v1", JSON.stringify(["CN:SSE:000300"]));
  });
  await page.goto(url.toString(), { waitUntil: "networkidle" });
  await page.locator(".ma-pulse .ma-timeseries svg").waitFor();
  assert.deepEqual(
    await page.evaluate(() => [
      localStorage.getItem("bcr.market-atlas.watchlist.v1"),
      JSON.parse(localStorage.getItem("folio.market-atlas.watchlist.v2")).groups[0].instrumentIds,
    ]),
    [null, ["CN:SSE:000300"]],
  );
  assert.equal(await page.locator(".ma-quote-card").count(), 0);
  await page.getByRole("button", { name: "查看演示", exact: true }).click();
  await page.locator(".ma-overview-summary").waitFor();
  assert.equal(await page.locator(".ma-view-nav button").count(), 4);
  assert((await page.locator(".ma-header").boundingBox()).height <= 64);
  assert.equal(
    await page.locator(".ma-candle-chart").count(),
    0,
    "Overview must not render the detailed candlestick chart",
  );
  assert.equal(await page.locator("[data-dividend-ledger]").count(), 0);
  assert((await page.locator(".ma-data-stamp.demo").count()) > 0, "Demo source must be explicit");
  await page.getByRole("button", { name: "添加对比", exact: true }).click();
  await page.getByLabel("查找对比标的", { exact: true }).fill("300");
  await page.keyboard.press("Enter");
  await page.locator(".ma-focus .ma-legend").getByText("沪深300").waitFor();
  assert.equal(await page.locator(".ma-focus .ma-legend > span").count(), 2);
  await page.getByRole("button", { name: "移除对比", exact: true }).click();
  await page.locator(".ma-tape-list > button[aria-pressed]").first().click();
  assert.match(await page.locator(".ma-open-detail").innerText(), /沪深300/);
  await page.locator(".ma-quote-main").first().click();
  await page.locator(".ma-focus .ma-timeseries").press("Home");
  await page
    .locator(".ma-range-result small")
    .filter({ hasText: /^\d{4}-\d{2}-\d{2}$/ })
    .waitFor();
  const sort = page.locator(".ma-quote-columns button");
  const changes = () =>
    page
      .locator(".ma-quote-main em")
      .evaluateAll((nodes) => nodes.map((node) => Number.parseFloat(node.textContent)));
  const original = await changes();
  await sort.click();
  assert.deepEqual(
    await changes(),
    original.toSorted((a, b) => b - a),
  );
  await sort.click();
  assert.deepEqual(
    await changes(),
    original.toSorted((a, b) => a - b),
  );
  await sort.click();
  assert.deepEqual(await changes(), original);
  // An Escape inside the group picker must not also dismiss the detail sheet.
  await page.getByRole("button", { name: "查看详情", exact: true }).click();
  const targetGroup = page.getByRole("combobox", { name: "目标自选分组" });
  await targetGroup.click();
  const groupList = page.getByRole("listbox", { name: "目标自选分组" });
  await groupList.waitFor();
  await page.keyboard.press("Escape");
  await groupList.waitFor({ state: "hidden" });
  assert(await targetGroup.evaluate((node) => node === document.activeElement));
  await page.keyboard.press("Escape");
  await targetGroup.waitFor({ state: "hidden" });
  await page.getByRole("button", { name: "行业洞察", exact: true }).click();
  assert.equal(new URL(page.url()).searchParams.get("view"), "sectors");
  assert.equal(
    await page.locator(".ma-sector-map button:disabled").count(),
    0,
    "Industry exploration must not depend on a leader",
  );
  await page.locator(".ma-sector-map button").first().click();
  await page.locator(".ma-sector-detail[data-open]").waitFor();
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.emulateMedia({ colorScheme: "light" });
  await page.getByRole("button", { name: "自选", exact: true }).click();
  await page.getByRole("button", { name: "新建分组", exact: true }).click();
  await page.getByLabel("分组名称", { exact: true }).fill("行业研究");
  await page.getByRole("button", { name: "创建", exact: true }).click();
  await page.getByRole("heading", { name: "开始整理你的研究标的", exact: true }).waitFor();
  await page.getByRole("button", { name: "观察台", exact: true }).click();
  await page.locator(".ma-quote-card .ma-card-star").first().click();
  await page.locator(".ma-quote-main").nth(1).click();
  assert.equal(await page.locator(".ma-quote-main").nth(1).getAttribute("aria-pressed"), "true");
  await page.getByRole("button", { name: "查看详情" }).click();
  await page.locator(".ma-stock-detail[data-open]").waitFor();
  await page.locator(".ma-candle-chart").waitFor();
  await page.locator(".ma-stock-detail").evaluate(async (el) => {
    await Promise.all(el.getAnimations().map((a) => a.finished));
  });
  const dialogBox = await page.locator(".ma-stock-detail").boundingBox();
  assert(
    dialogBox.x > 100 && Math.abs(dialogBox.x + dialogBox.width - 1440) < 2,
    "Stock detail must use right drawer",
  );
  assert.equal(await page.getByRole("button", { name: /SMA/ }).count(), 0);
  await page.getByRole("button", { name: /^MA5/ }).click();
  await page.getByRole("button", { name: "收盘线" }).click();
  const plotLength = async (selector) =>
    (await page.locator(selector).getAttribute("points")).trim().split(/\s+/).length;
  assert.equal(await plotLength("polyline.ma-avg-5"), (await plotLength(".ma-close-line")) - 4);
  const average = page.locator(".ma-indicators small");
  await page.locator(".ma-candle-chart").press("Home");
  assert.equal(await average.innerText(), "—");
  await page.locator(".ma-candle-chart").press("End");
  const last = Number((await average.innerText()).replaceAll(",", ""));
  await page.getByRole("button", { name: "明细", exact: true }).click();
  const closes = await page
    .locator(".ma-history-grid td:first-of-type")
    .evaluateAll((cells) =>
      cells.slice(0, 5).map((cell) => Number(cell.textContent.replaceAll(",", ""))),
    );
  assert.equal(closes.length, 5);
  assert(
    Math.abs(last - closes.reduce((sum, n) => sum + n, 0) / 5) <= 0.06,
    "MA5 must use the last five trading closes",
  );
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "自选", exact: true }).click();
  assert.equal(await page.locator(".ma-watch-rows > div").count(), 1);
  await page.reload({ waitUntil: "networkidle" });
  await page.getByRole("button", { name: "查看演示", exact: true }).click();
  await page.locator(".ma-watch-rows > div").waitFor();
  assert.equal(await page.locator(".ma-watch-rows > div").count(), 1, "Watchlists still persist");
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
      false,
    );
    const bounds = await page.locator(".ma-header").boundingBox();
    assert(bounds.height <= 110);
    await page.getByRole("button", { name: "行业", exact: true }).click();
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
      false,
    );
    await page.getByRole("button", { name: "自选", exact: true }).click();
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
      false,
    );
  }
  const more = page.getByRole("button", { name: "更多自选操作" });
  await more.waitFor();
  const rows = page.locator(".ma-watch-rows");
  assert.equal(await rows.getByRole("checkbox").count(), 0);
  assert.equal(await rows.getByRole("button", { name: /移除自选|上移/ }).count(), 0);
  assert((await rows.boundingBox()).y < 192, "The list must precede management tools on mobile");
  await page.getByRole("button", { name: "添加证券" }).click();
  await page.getByLabel("搜索证券", { exact: true }).fill("沪深");
  await page
    .getByRole("option", { name: /沪深300/ })
    .first()
    .click();
  await page.getByRole("button", { name: "加入自选", exact: true }).click();
  await page.locator(".market-atlas[data-detail] .ma-stock-page").waitFor();
  assert.equal(await page.locator(".ma-stock-detail[data-open]").count(), 0);
  await page.getByRole("button", { name: "返回市场" }).click();
  await page.locator(".market-atlas[data-detail]").waitFor({ state: "detached" });
  await more.click();
  await page.locator(".ma-watch-tools.ui-dialog-sheet[data-open]").waitFor();
  await page.getByRole("button", { name: "对比证券" }).click();
  const checks = rows.getByRole("checkbox");
  assert.equal(await checks.count(), 2);
  await checks.first().uncheck();
  const batch = page.getByRole("group", { name: "对比操作" });
  const bar = await batch.boundingBox();
  assert(
    bar.width + bar.x <= 320 && bar.y + bar.height <= 844,
    "Batch actions stay within the viewport",
  );
  await page.setViewportSize({ width: 880, height: 844 });
  await page.getByRole("button", { name: "保存对比组合", exact: true }).waitFor();
  assert(!(await checks.first().isChecked()));
  await page.setViewportSize({ width: 320, height: 844 });
  await batch.waitFor();
  assert(!(await checks.first().isChecked()), "Selection survives layout changes");
  await page.getByRole("button", { name: "完成", exact: true }).click();
  await more.click();
  await page.getByRole("button", { name: "新建分组", exact: true }).click();
  const draft = page.getByLabel("分组名称", { exact: true });
  await draft.fill("观察组");
  for (const [width, placement] of [
    [880, "drawer"],
    [1440, "popover"],
    [320, "sheet"],
  ]) {
    await page.setViewportSize({ width, height: 844 });
    await page.locator(".ma-group-dialog.ui-dialog-" + placement).waitFor();
    assert.equal(await draft.inputValue(), "观察组");
  }
  await page.getByRole("button", { name: "取消", exact: true }).click();
  await page.screenshot({ path: `${shots}/market-mobile.png`, fullPage: true });
  await page.setViewportSize({ width: 1440, height: 1000 });
  assert.deepEqual(errors, []);
  console.log(
    "Market architecture browser verification passed: navigation, sectors, lazy details, retained watchlists, reload and mobile.",
  );
} catch (error) {
  console.error(
    "Market test failed at",
    page.url(),
    "body:",
    await page.locator("body").innerText(),
    "page errors:",
    errors,
  );
  throw error;
} finally {
  await context.close();
  await browser.close();
}
