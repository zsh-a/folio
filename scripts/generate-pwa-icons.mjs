/* Rasterize the existing SVG icon family for install surfaces requiring PNG. */
import { readFile, writeFile } from "node:fs/promises";
import { chromium } from "playwright";
import { createElement } from "../apps/studio/node_modules/react/index.js";
import { renderToStaticMarkup } from "../apps/studio/node_modules/react-dom/server.node.js";
import {
  Blocks,
  Globe2,
  Film,
  BookImage,
  FileText,
  Database,
  FilePlus2,
  Shapes,
} from "../apps/studio/node_modules/lucide-react/dist/cjs/lucide-react.js";
const icons = {
  studio: Blocks,
  markets: Globe2,
  media: Film,
  manga: BookImage,
  documents: FileText,
  data: Database,
  docgen: FilePlus2,
  diagram: Shapes,
};
const directory = "apps/studio/public/icons";
const drawings = new Map([
  // The same two folds as WorkspaceNavigation's rail mark, inset for maskable icons.
  [
    "workspace",
    '<svg width="96" height="96" viewBox="0 0 32 32" fill="#fff"><path d="M4 8 27 3v6L10 13v14l-6 2Z"/><path d="m13 15 13-3v6l-13 3z" opacity=".72"/></svg>',
  ],
]);
for (const [name, icon] of Object.entries(icons)) {
  drawings.set(
    name,
    renderToStaticMarkup(
      createElement(icon, { width: 96, height: 96, color: "#fff", strokeWidth: 1.6 }),
    ),
  );
}
for (const [key, drawing] of drawings) {
  await writeFile(
    `${directory}/${key}-icon.svg`,
    `<svg xmlns="http://www.w3.org/2000/svg" width="192" height="192" viewBox="0 0 192 192"><rect width="192" height="192" rx="42" fill="#08745d"/><g transform="translate(48 48)">${drawing}</g></svg>\n`,
  );
}
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  for (const key of [...drawings.keys(), "reader", "knowledge"]) {
    const svg = await readFile(
      `${directory}/${key}-icon${["reader", "knowledge"].includes(key) ? "-192" : ""}.svg`,
      "utf8",
    );
    // Reader and Knowledge keep SVGs for both manifest sizes as well as the PNGs.
    if (key === "reader" || key === "knowledge") {
      await writeFile(
        `${directory}/${key}-icon-512.svg`,
        svg.replace(
          '<svg xmlns="http://www.w3.org/2000/svg" width="192" height="192"',
          '<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512"',
        ),
      );
    }
    for (const size of [192, 512]) {
      await page.setViewportSize({ width: size, height: size });
      await page.setContent(
        `<style>body{margin:0}body>svg{width:100vw;height:100vh}</style>${svg}`,
      );
      await page.screenshot({ path: `${directory}/${key}-icon-${size}.png`, omitBackground: true });
    }
  }
} finally {
  await browser.close();
}
