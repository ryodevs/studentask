import { createSidebar } from "./components/sidebar.js";
import { createTopbar } from "./components/topbar.js";
import { createBottomNav } from "./components/bottom-nav.js";
import { renderDashboard } from "./pages/dashboard.js";
import { renderTasks, openTaskFormModal } from "./pages/tasks.js";
import { renderLearning } from "./pages/learning.js";
import { renderClasses } from "./pages/classes.js";
import { renderProfile } from "./pages/profile.js";
import { renderSettings } from "./pages/settings.js";
import { renderAuthScreen, renderOnboardingScreen } from "./components/auth-onboarding.js";
import { openModal } from "./components/modal.js";
import { showToast } from "./components/toast.js";
import { getSession, getProfile, getAllTasks, getLocalState, saveLocalState } from "./services/store.js";

// pages constant - timer/schedule removed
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

function openNotificationsModal(onUpdated) {
  const st = getLocalState();
  openModal({
    eyebrow: "PENGINGAT & AKTIVITAS",
    title: "Notifikasi",
    bodyHtml: `
      <div class="task-list">
        ${
          st.notifications.length
            ? st.notifications
                .map(
                  (n) => `
              <div class="task-row" style="align-items:flex-start;">
                <div class="task-main">
                  <strong>${n.judul}</strong>
                  <span>${n.isi || ""}</span>
                </div>
                <button class="text-button" data-snooze="${n.id}">Tunda 1 jam</button>
              </div>`
                )
                .join("")
            : `<p class="muted-small">Tidak ada notifikasi baru.</p>`
        }
      </div>
    `,
    onMount: (body, close) => {
      st.notifications.forEach((n) => {
        if (!n.dibaca_pada) n.dibaca_pada = new Date().toISOString();
      });
      saveLocalState(st);
      body.querySelectorAll("[data-snooze]").forEach((btn) =>
        btn.addEventListener("click", () => {
          showToast("Pengingat ditunda 1 jam (Snooze aktif).");
          close();
          onUpdated();
        })
      );
    },
  });
}

function openGlobalSearchModal() {
  openModal({
    eyebrow: "PENCARIAN CEPAT",
    title: "Cari tugas atau catatan",
    bodyHtml: `
      <input class="tm-input" id="gs-input" placeholder="Ketik kata kunci..." autofocus />
      <div class="task-list" id="gs-results" style="margin-top:10px;"></div>
    `,
    onMount: async (body, close) => {
      const tasks = await getAllTasks();
      const notes = getLocalState().notes || [];
      const input = body.querySelector("#gs-input");
      const resBox = body.querySelector("#gs-results");

      const update = () => {
        const q = input.value.trim().toLowerCase();
        const hitTasks = tasks.filter((t) => `${t.judul} ${t.mapel || ""}`.toLowerCase().includes(q)).slice(0, 4);
        const hitNotes = notes.filter((n) => `${n.judul} ${n.isi}`.toLowerCase().includes(q)).slice(0, 3);
        resBox.innerHTML =
          hitTasks.map((t) => `<div class="task-row" style="cursor:pointer;" data-go="tasks"><div><strong>[Tugas] ${t.judul}</strong><div class="muted-small">${t.mapel || "Umum"}</div></div></div>`).join("") +
          hitNotes.map((n) => `<div class="task-row" style="cursor:pointer;" data-go="learning"><div><strong>[Catatan] ${n.judul}</strong><div class="muted-small">${n.mapel || "Umum"}</div></div></div>`).join("");
        resBox.querySelectorAll("[data-go]").forEach((el) =>
          el.addEventListener("click", () => {
            close();
            navigate(el.dataset.go);
          })
        );
      };
      update();
      input.addEventListener("input", update);
    },
  });
}

async function renderShell() {
  const app = document.querySelector("#app");
  const session = await getSession();
  if (!session) {
    renderAuthScreen(app, () => renderShell());
    return;
  }

  const profile = await getProfile();
  if (!profile?.peran || !profile?.onboarded_at) {
    renderOnboardingScreen(app, profile || {}, () => renderShell());
    return;
  }

  document.documentElement.dataset.fontScale = profile?.pengaturan?.font_scale || "normal";

  const tasks = await getAllTasks();
  const activeTaskCount = tasks.filter((t) => t.status !== "selesai").length;
  const unreadCount = (getLocalState().notifications || []).filter((n) => !n.dibaca_pada).length;
  const page = pages[currentPage];

  app.innerHTML = `
    <div class="app-shell">
      ${createSidebar(currentPage, { profile, activeTaskCount })}
      <main class="main-area">
        ${createTopbar(page.title, { profile, unreadCount })}
        <div class="page-content" id="page-content"></div>
        ${createBottomNav(currentPage)}
      </main>
    </div>
    <div id="toast-root" aria-live="polite"></div>
  `;

  await page.render(document.querySelector("#page-content"), {
    profile,
    onRefresh: () => renderShell(),
  });

  // Hanya tampilkan tombol tambah tugas jika bukan di dashboard
  const quickAddBtn = document.querySelector("[data-action='quick-add']");
  if (quickAddBtn) {
    if (currentPage === 'dashboard') {
      quickAddBtn.style.visibility = 'hidden';
    } else {
      quickAddBtn.style.visibility = 'visible';
      quickAddBtn.addEventListener("click", () => {
        openTaskFormModal(null, () => renderShell());
      });
    }
  }

  document.querySelectorAll("[data-nav]").forEach((el) => {
    el.addEventListener("click", (e) => {
      e.preventDefault();
      navigate(el.dataset.nav);
    });
  });
  document.querySelector("[data-action='notifications']")?.addEventListener("click", () => {
    openNotificationsModal(() => renderShell());
  });
  document.querySelector("[data-action='global-search']")?.addEventListener("click", openGlobalSearchModal);
  document.querySelector(".menu-toggle")?.addEventListener("click", (e) => {
    console.log("[debug] menu-toggle clicked");
    e.stopPropagation();
    const s = document.querySelector("#sidebar");
    const o = document.querySelector("#sidebar-overlay");
    s?.classList.toggle("open");
    o?.classList.toggle("open");
    console.log("[debug] sidebar open:", s?.classList.contains("open"));
  });
  document.querySelector("#sidebar-overlay")?.addEventListener("click", () => {
    document.querySelector("#sidebar")?.classList.remove("open");
    document.querySelector("#sidebar-overlay")?.classList.remove("open");
  });
}

export function renderApp() {
  const hashPage = window.location.hash.replace("#", "");
  currentPage = pages[hashPage] ? hashPage : "dashboard";
  window.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      openGlobalSearchModal();
    }
  });
  renderShell();
}
