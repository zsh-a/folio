import { openStudioPanel } from "./lib/app-controls.mjs";
import { openWorkspaceOptions } from "./lib/topbar.mjs";
/* Storage plane 走查：容量状态可见，清理命令必须先打开 dry-run 对话框。 */
import { fail, launchVerifyBrowser } from "./lib/browser.mjs";

const base = process.env.BASE_URL ?? "http://localhost:5199/studio";

const browser = await launchVerifyBrowser("studio");
const page = browser.pages()[0] ?? (await browser.newPage());
page.on("pageerror", (error) => fail(`pageerror: ${error.message}`));

await page.goto(base, { waitUntil: "networkidle" });
await page.waitForTimeout(1_500);
// Storage shows real artifact usage with an explicit refresh action.
await openWorkspaceOptions(page);
await page.getByRole("tab", { name: "存储与运行", exact: true }).click();
await page.getByRole("button", { name: "刷新本地文件用量" }).waitFor();
await page
  .getByRole("tabpanel", { name: "存储与运行", exact: true })
  .getByText(/个对象/u)
  .waitFor();
await page.keyboard.press("Escape");
await page.keyboard.press("Escape");
await openStudioPanel(page, "存储");
await page.getByText("Storage Plane").waitFor();

const orphanCreated = await page.evaluate(async () => {
  if (typeof navigator.storage?.getDirectory !== "function") return false;
  const root = await navigator.storage.getDirectory();
  const project = await root.getDirectoryHandle("studio", { create: true });
  const artifacts = await project.getDirectoryHandle("artifacts", { create: true });
  const verify = await artifacts.getDirectoryHandle("verify", { create: true });
  const file = await verify.getFileHandle("cleanup-orphan.bin", { create: true });
  const writable = await file.createWritable();
  await writable.write(new Uint8Array([1, 2, 3, 4]));
  await writable.close();
  return true;
});

await openWorkspaceOptions(page);
await page.getByRole("button", { name: "打开命令面板" }).click();
await page.getByLabel("搜索命令", { exact: true }).fill("清理未追踪 Artifact");
await page.getByRole("option", { name: /清理未使用的本地文件/u }).click();
await page.getByRole("dialog", { name: "清理未使用的本地文件", exact: true }).waitFor();
await page.getByText(/仅清理没有血缘记录/u).waitFor();
if (orphanCreated) {
  // The dialog intentionally caps the visible list at eight items; canonical
  // Manga/Document packages can put the verification orphan after that cap.
  await page.getByText("untracked objects").waitFor();
  await page.getByRole("button", { name: "清理这些对象" }).click();
  await page.getByText("清理完成").waitFor();
  const stillExists = await page.evaluate(async () => {
    try {
      const root = await navigator.storage.getDirectory();
      const project = await root.getDirectoryHandle("studio");
      const artifacts = await project.getDirectoryHandle("artifacts");
      const verify = await artifacts.getDirectoryHandle("verify");
      await verify.getFileHandle("cleanup-orphan.bin");
      return true;
    } catch {
      return false;
    }
  });
  if (stillExists) fail("清理确认后 orphan Artifact 仍然存在");
}

await page.getByRole("button", { name: orphanCreated ? "完成" : "关闭" }).click();
await openWorkspaceOptions(page);
await page.getByRole("button", { name: "打开命令面板" }).click();
await page.getByLabel("搜索命令", { exact: true }).fill("整理过期缓存与历史");
await page.getByRole("option", { name: /整理过期缓存与历史/u }).click();
await page.getByText("缓存与任务历史整理").waitFor();
await page.getByText(/默认保留 30 天缓存/u).waitFor();

await browser.close();
console.log(
  process.exitCode ? "storage cleanup verification FAILED" : "storage cleanup verification PASSED",
);
