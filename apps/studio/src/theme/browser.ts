import { localStore } from "@folio/browser-storage";
import { createThemeStore, THEME_KEY } from "./store";

const media = window.matchMedia("(prefers-color-scheme: dark)");
export const themeStore = createThemeStore({
  read: () => localStore.getItem(THEME_KEY),
  write: (value) => localStore.setItem(THEME_KEY, value),
  systemDark: () => media.matches,
  apply: (resolved) => {
    const root = document.documentElement;
    root.dataset.theme = resolved;
    root.classList.toggle("dark", resolved === "dark");
    root.style.colorScheme = resolved;
    const tint = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (tint) {
      const paper = getComputedStyle(root).getPropertyValue("--color-bg").trim();
      if (paper) tint.content = paper;
    }
  },
});
const systemChanged = () => themeStore.systemChanged();
const storageChanged = (event: StorageEvent) => {
  if (event.key === THEME_KEY || event.key === null) themeStore.storageChanged();
};
media.addEventListener("change", systemChanged);
window.addEventListener("storage", storageChanged);
if (import.meta.hot)
  import.meta.hot.dispose(() => {
    media.removeEventListener("change", systemChanged);
    window.removeEventListener("storage", storageChanged);
  });
