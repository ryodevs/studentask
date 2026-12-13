const KEY = "taskmate-theme";
export function getThemePreference() {
  return localStorage.getItem(KEY) || "system";
}
export function setThemePreference(value) {
  localStorage.setItem(KEY, value);
  applyTheme(value);
}
export function applyTheme(preference) {
  const dark = preference === "dark" || (preference === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#15171b" : "#f7f8fa");
}
export function initTheme() {
  const preference = getThemePreference();
  applyTheme(preference);
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
    if (getThemePreference() === "system") applyTheme("system");
  });
}
