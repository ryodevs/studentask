import "./styles/variables.css";
import "./styles/global.css";
import "./styles/components.css";
import "./styles/responsive.css";
import { renderApp } from "./app.js";
import { initTheme } from "./utils/theme.js";

initTheme();
renderApp(document.querySelector("#app"));
