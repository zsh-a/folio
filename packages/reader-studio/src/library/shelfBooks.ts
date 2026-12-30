import { readingStatus, type ReaderState } from "../state/model";
import type { ShelfFilter, LibrarySortMode } from "./ShelfOptions";

export function shelfBooks({
  library,
  activeBookId,
  progressByBook,
  full,
  grid,
  managing,
  titleFilter,
  sortMode,
  filter,
  favoritesOnly,
}: Pick<ReaderState, "library" | "activeBookId" | "progressByBook"> & {
  full: boolean;
  grid: boolean;
  managing: boolean;
  titleFilter: string;
  sortMode: LibrarySortMode;
  filter: ShelfFilter;
  favoritesOnly: boolean;
}) {
  const personal = library.filter((b) => !b.tags.includes("DEMO"));
  const sortedLibrary = personal
    .filter(
      (book) =>
        (filter === "all" ||
          (filter === "wanted"
            ? book.shelf?.wanted
            : readingStatus(progressByBook[book.id]?.percentage) === filter)) &&
        (!favoritesOnly || book.favorite) &&
        `${book.title}\n${book.author ?? ""}`
          .toLocaleLowerCase()
          .includes(titleFilter.trim().toLocaleLowerCase()),
    )
    .sort((left, right) => {
      if (sortMode === "title") return left.title.localeCompare(right.title, "zh-CN");
      if (sortMode === "imported") return right.importedAt - left.importedAt;
      if (sortMode === "favorite") {
        const difference = Number(Boolean(right.favorite)) - Number(Boolean(left.favorite));
        if (difference) return difference;
      }
      if (sortMode === "progress") {
        return (
          (progressByBook[right.id]?.percentage ?? 0) - (progressByBook[left.id]?.percentage ?? 0)
        );
      }
      return (
        (progressByBook[right.id]?.updatedAt ?? right.updatedAt) -
        (progressByBook[left.id]?.updatedAt ?? left.updatedAt)
      );
    });
  // Cards above the collection are shortcuts, never a second selection model.
  const browsing =
    full &&
    grid &&
    !managing &&
    !titleFilter.trim() &&
    sortMode === "recent" &&
    filter === "all" &&
    !favoritesOnly;
  const resume = browsing
    ? (sortedLibrary.find((b) => b.id === activeBookId) ??
      sortedLibrary.find((b) => (progressByBook[b.id]?.percentage ?? 0) > 0))
    : undefined;
  const visibleBooks = sortedLibrary.filter((b) => b !== resume);
  return { personal, sortedLibrary, resume, visibleBooks };
}
