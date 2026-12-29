// Inlined before styles and modules in every Studio document.
{
  let preference = "system";
  try {
    preference =
      localStorage.getItem("folio/theme") || localStorage.getItem("bcr/theme") || "system";
  } catch {}
  const dark =
    preference === "dark" ||
    (preference !== "light" && matchMedia("(prefers-color-scheme: dark)").matches);
  const root = document.documentElement;
  root.dataset.theme = dark ? "dark" : "light";
  root.classList.toggle("dark", dark);
  root.style.colorScheme = root.dataset.theme;

  // This runs before any stylesheet. Let the shared paper token take over on load.
  const tint = document.createElement("meta");
  tint.name = "theme-color";
  tint.content = dark ? "#161819" : "#f3f5f4";
  document.head.append(tint);
  root.style.backgroundColor = `var(--color-bg, ${tint.content})`;
}
