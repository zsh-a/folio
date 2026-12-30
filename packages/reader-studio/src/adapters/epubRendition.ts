import type { ReaderBook, ReaderSection } from "@folio/reader-core";

export function epubPageSide(properties: string | null): ReaderSection["pageSide"] {
  for (const token of properties?.split(/\s+/u) ?? []) {
    switch (token.replace(/^rendition:/u, "")) {
      case "page-spread-left":
        return "left";
      case "page-spread-right":
        return "right";
      case "page-spread-center":
        return "center";
    }
  }
  return undefined;
}

export function epubRendition(
  layout: string | undefined,
  direction: string | null | undefined,
  spread: string | undefined,
  comic: boolean,
): NonNullable<ReaderBook["rendition"]> {
  return {
    layout: layout === "pre-paginated" ? "pre-paginated" : "reflowable",
    direction: direction === "rtl" ? "rtl" : "ltr",
    spread:
      spread === "none" ? "none" : spread === "both" || spread === "landscape" ? "both" : "auto",
    comic,
  };
}
