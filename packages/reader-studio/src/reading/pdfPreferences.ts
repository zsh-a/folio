import type { PdfMode, ReaderSettings } from "../state/model";
import { reader, getReaderState } from "../state/store";
import { clamp } from "./readerPresentation";

export const pdfZoomSteps: readonly number[] = [0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4];

type BookSettings = NonNullable<ReaderSettings["books"]>[string];

function updateView(change: BookSettings, center?: number) {
  window.dispatchEvent(new Event("folio-reader-capture-progress"));
  const { activeBookId: id, settings, progressByBook } = getReaderState();
  if (!id) return;
  const locator = progressByBook[id]?.locator;
  reader.setSettings({
    books: { ...settings.books, [id]: { ...settings.books?.[id], ...change } },
  });
  if (!locator) return;
  reader.seekLocator(
    center === undefined
      ? locator
      : {
          ...locator,
          pageAnchor: { x: center, y: locator.pageAnchor?.y ?? locator.progression },
        },
  );
}

export function setPdfMode(pdfMode: PdfMode) {
  updateView({ pdfMode });
}

export function setPdfZoom(value: number | "width" | "page", center?: number) {
  updateView(
    {
      pdfMode: "original",
      pdfZoomMode: typeof value === "number" ? "custom" : value,
      ...(typeof value === "number" ? { pdfZoom: clamp(value, 0.1, 4) } : {}),
    },
    center,
  );
}
