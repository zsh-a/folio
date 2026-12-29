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
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  document.documentElement.classList.toggle("dark", dark);
  document.documentElement.style.colorScheme = dark ? "dark" : "light";
}
