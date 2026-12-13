import { createSidebar } from "./components/sidebar.js";
import { createTopbar } from "./components/topbar.js";
import { createBottomNav } from "./components/bottom-nav.js";
import { renderDashboard } from "./pages/dashboard.js";
import { renderTasks } from "./pages/tasks.js";
import { renderLearning } from "./pages/learning.js";
import { renderClasses } from "./pages/classes.js";
import { renderProfile } from "./pages/profile.js";
import { renderSettings } from "./pages/settings.js";
import { showToast } from "./components/toast.js";

const pages = {
  dashboard: { title: "Beranda", render: renderDashboard },
  tasks: { title: "Tugas", render: renderTasks },
  learning: { title: "Belajar", render: renderLearning },
  classes: { title: "Kelas", render: renderClasses },
  profile: { title: "Profil", render: renderProfile },
  settings: { title: "Pengaturan", render: renderSettings },
};

let currentPage = "dashboard";

export function navigate(page) {
  if (!pages[page]) return;
  currentPage = page;
  renderShell();
  window.history.replaceState({}, "", `#${page}`);
}

function renderShell() {
  const app = document.querySelector("#app");
  const page = pages[currentPage];
  app.innerHTML = `
    <div class="app-shell">
      ${createSidebar(currentPage)}
      <main class="main-area">
        ${createTopbar(page.title)}
        <div class="page-content" id="page-content"></div>
        ${createBottomNav(currentPage)}
      </main>
    </div>
    <div id="toast-root" aria-live="polite"></div>
  `;
  page.render(document.querySelector("#page-content"));
  document.querySelectorAll("[data-nav]").forEach((el) => {
    el.addEventListener("click", () => navigate(el.dataset.nav));
  });
  document.querySelector("[data-action='quick-add']")?.addEventListener("click", () => {
    showToast("Form tambah tugas akan dibuat pada tahap 2.");
  });
  document.querySelector("[data-action='notifications']")?.addEventListener("click", () => {
    showToast("Notifikasi akan diaktifkan setelah backend terpasang.");
  });
}

export function renderApp() {
  const hashPage = window.location.hash.replace("#", "");
  currentPage = pages[hashPage] ? hashPage : "dashboard";
  renderShell();
}
