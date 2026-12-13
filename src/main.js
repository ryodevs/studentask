import "./styles/variables.css";
import "./styles/global.css";
import "./styles/components.css";
import "./styles/responsive.css";
import "./styles/features.css";
import "./styles/refine.css";
import { renderApp } from "./app.js";
import { initTheme } from "./utils/theme.js";

initTheme();
renderApp(document.querySelector("#app"));

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  });
}
