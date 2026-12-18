import {
  getClassesData,
  getLocalState,
  saveLocalState,
  createClass,
  joinClassByCode,
  rotateClassCode,
  updateClassMemberRole,
  updateTaskStatus,
} from "../services/store.js";
import { icons } from "../components/icons.js";
import { openTaskFormModal } from "./tasks.js";
import { openModal } from "../components/modal.js";
import { showToast } from "../components/toast.js";

export async function renderClasses(root, { profile, onRefresh } = {}) {
  const classes = await getClassesData();
  const st = getLocalState();
  const uid = profile?.id || st.profile.id;
  const refresh = () => {
    renderClasses(root, { profile, onRefresh });
    if (onRefresh) onRefresh();
  };

  root.innerHTML = `
    <div class="page-heading">
      <div><h1>Kelas kamu</h1><p class="muted">Kelola tugas bersama dalam satu ruang.</p></div>
      <div style="display:flex;gap:8px;">
        <button class="button button-secondary" id="btn-join-top">↗ Gabung</button>
        <button class="button button-primary" id="btn-create-top">＋ Buat</button>
      </div>
    </div>

    <div class="class-actions" style="margin-bottom:18px; display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px;">
      <div class="panel class-action" style="padding: 16px;">
        <h2 style="margin-bottom: 4px;">Buat kelas</h2>
        <p style="font-size: 10px; margin-bottom: 12px;">Mulai ruang kelas baru.</p>
        <button class="button button-full" id="btn-create-card">Buat</button>
      </div>
      <div class="panel class-action" style="padding: 16px;">
        <h2 style="margin-bottom: 4px;">Gabung kelas</h2>
        <p style="font-size: 10px; margin-bottom: 12px;">Pakai kode undangan.</p>
        <button class="button button-full" id="btn-join-card">Gabung</button>
      </div>
    </div>

    ${classes
      .map((cls) => {
        const isPengurus = cls.members?.some((m) => m.user_id === uid && m.peran_di_kelas === "pengurus");
        const cTasks = st.class_tasks.filter((t) => t.kelas_id === cls.id);
        const totalMembers = cls.members?.length || 1;

        return `
        <div class="panel" style="margin-bottom:16px; padding: 16px;">
          <div class="panel-heading">
            <div>
              <div class="muted-small">KODE KELAS: ${cls.kode_kelas} · ${totalMembers} ANGGOTA</div>
              <h2 style="font-size:16px;margin-top:4px;">${cls.nama}</h2>
              <p style="font-size:10px;">${cls.deskripsi || "Ruang kolaborasi tugas kelas."}</p>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button class="button button-secondary" data-copy-code="${cls.kode_kelas}">Salin kode</button>
              ${
                isPengurus
                  ? `<button class="button button-secondary" data-rotate-code="${cls.id}">Ganti kode</button>
                     <button class="button button-primary" data-add-class-task="${cls.id}">＋ Tugas</button>`
                  : ""
              }
            </div>
          </div>

          <div class="task-list">
            ${
              cTasks.length
                ? cTasks
                    .map((t) => {
                      const doneUsers = cls.member_progress?.[t.id] || [];
                      const iDone = doneUsers.includes(uid);
                      return `
                      <div class="task-row" style="align-items:flex-start;">
                        <button class="task-check ${iDone ? "checked" : ""}" data-ct-check="${t.id}" data-done="${iDone ? "1" : "0"}">${iDone ? icons.check(10) : ""}</button>
                        <div class="task-main">
                          <strong>${t.judul}</strong>
                          <span>${t.mapel || "Tugas Kelas"} · Tenggat ${new Date(t.deadline).toLocaleDateString("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
                          ${
                            isPengurus
                              ? `<small class="muted-small">Rekap selesai (Pengurus): <strong>${doneUsers.length} / ${totalMembers} anggota</strong></small>`
                              : ""
                          }
                          ${
                            t.group_roles?.length
                              ? `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px;">
                                  ${t.group_roles
                                    .map(
                                      (r, idx) =>
                                        `<button class="filter-chip ${r.selesai ? "selected" : ""}" data-grole-task="${t.id}" data-grole-idx="${idx}">${r.anggota}: ${r.peran} ${r.selesai ? icons.check(10) : ""}</button>`
                                    )
                                    .join("")}
                                </div>`
                              : ""
                          }
                        </div>
                        ${
                          isPengurus
                            ? `<button class="text-button" data-add-role="${t.id}">＋ Peran kelompok</button>`
                            : ""
                        }
                      </div>`;
                    })
                    .join("")
                : `<p class="muted-small" style="padding-top:10px;">Belum ada tugas kelas.</p>`
            }
          </div>

          ${
            isPengurus
              ? `<div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--border-light);">
                  <div class="muted-small" style="margin-bottom:8px;">KELOLA ANGGOTA (PENGURUS)</div>
                  <div style="display:grid;gap:6px;">
                    ${cls.members
                      .map(
                        (m) => `
                      <div style="display:flex;align-items:center;justify-content:space-between;font-size:11px;">
                        <span>${m.nama} <span class="tm-badge">${m.peran_di_kelas}</span></span>
                        ${
                          m.user_id !== uid
                            ? `<div style="display:flex;gap:6px;">
                                <button class="text-button" data-promote="${cls.id}:${m.user_id}">${m.peran_di_kelas === "pengurus" ? "Jadikan anggota" : "Jadikan pengurus"}</button>
                                <button class="text-button" style="color:var(--red);" data-kick="${cls.id}:${m.user_id}">Keluarkan</button>
                              </div>`
                            : `<small class="muted-small">Anda</small>`
                        }
                      </div>`
                      )
                      .join("")}
                  </div>
                </div>`
              : ""
          }
        </div>`;
      })
      .join("")}
  `;

  const openCreateModal = () =>
    openModal({
      eyebrow: "KELAS BARU",
      title: "Buat ruang kelas",
      bodyHtml: `
        <form class="tm-form" id="create-class-form">
          <div class="tm-field"><label>Nama kelas</label><input class="tm-input" name="nama" required placeholder="Contoh: TRPL 1A — Semester 1" /></div>
          <div class="tm-field"><label>Deskripsi singkat</label><textarea class="tm-textarea" name="deskripsi" placeholder="Info mata kuliah atau aturan kelas..."></textarea></div>
          <button class="button button-primary button-full" type="submit">Buat kelas</button>
        </form>
      `,
      onMount: (body, close) => {
        body.querySelector("#create-class-form").addEventListener("submit", async (e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          try {
            await createClass({ nama: fd.get("nama").trim(), deskripsi: fd.get("deskripsi").trim() });
            close();
            showToast("Kelas berhasil dibuat.");
            refresh();
          } catch (err) {
            showToast(err.message);
          }
        });
      },
    });

  const openJoinModal = () =>
    openModal({
      eyebrow: "GABUNG KELAS",
      title: "Masukkan kode undangan",
      bodyHtml: `
        <form class="tm-form" id="join-class-form">
          <div class="tm-field"><label>Kode kelas (8 karakter)</label><input class="tm-input" name="kode" required maxlength="8" placeholder="Contoh: TRPL1A26" style="text-transform:uppercase;" /></div>
          <button class="button button-primary button-full" type="submit">Gabung sekarang</button>
        </form>
      `,
      onMount: (body, close) => {
        body.querySelector("#join-class-form").addEventListener("submit", async (e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          try {
            await joinClassByCode(fd.get("kode"));
            close();
            showToast("Berhasil bergabung ke kelas.");
            refresh();
          } catch (err) {
            showToast(err.message);
          }
        });
      },
    });

  root.querySelector("#btn-create-top")?.addEventListener("click", openCreateModal);
  root.querySelector("#btn-create-card")?.addEventListener("click", openCreateModal);
  root.querySelector("#btn-join-top")?.addEventListener("click", openJoinModal);
  root.querySelector("#btn-join-card")?.addEventListener("click", openJoinModal);

  root.querySelectorAll("[data-copy-code]").forEach((btn) =>
    btn.addEventListener("click", () => {
      navigator.clipboard?.writeText(btn.dataset.copyCode);
      showToast(`Kode ${btn.dataset.copyCode} disalin.`);
    })
  );
  root.querySelectorAll("[data-rotate-code]").forEach((btn) =>
    btn.addEventListener("click", async () => {
      const code = await rotateClassCode(btn.dataset.rotateCode);
      showToast(`Kode kelas diganti menjadi ${code}.`);
      refresh();
    })
  );
  root.querySelectorAll("[data-add-class-task]").forEach((btn) =>
    btn.addEventListener("click", () => openTaskFormModal(null, refresh, btn.dataset.addClassTask))
  );
  root.querySelectorAll("[data-ct-check]").forEach((btn) =>
    btn.addEventListener("click", async () => {
      const next = btn.dataset.done === "1" ? "belum_selesai" : "selesai";
      await updateTaskStatus(btn.dataset.ctCheck, next);
      showToast(next === "selesai" ? "Tugas kelas ditandai selesai." : "Status dibatalkan.");
      refresh();
    })
  );
  root.querySelectorAll("[data-add-role]").forEach((btn) =>
    btn.addEventListener("click", () => {
      openModal({
        eyebrow: "TUGAS KELOMPOK (R3)",
        title: "Tambah pembagian peran",
        bodyHtml: `
          <form class="tm-form" id="grole-form">
            <div class="tm-field"><label>Nama anggota</label><input class="tm-input" name="anggota" required placeholder="Nama anggota kelompok" /></div>
            <div class="tm-field"><label>Peran / bagian tugas</label><input class="tm-input" name="peran" required placeholder="Contoh: Penyusun BAB 2" /></div>
            <button class="button button-primary button-full" type="submit">Simpan peran</button>
          </form>
        `,
        onMount: (body, close) => {
          body.querySelector("#grole-form").addEventListener("submit", (e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            const cur = getLocalState();
            const ct = cur.class_tasks.find((x) => x.id === btn.dataset.addRole);
            if (ct) {
              ct.group_roles = ct.group_roles || [];
              ct.group_roles.push({ anggota: fd.get("anggota").trim(), peran: fd.get("peran").trim(), selesai: false });
              saveLocalState(cur);
            }
            close();
            refresh();
          });
        },
      });
    })
  );
  root.querySelectorAll("[data-grole-task]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const cur = getLocalState();
      const ct = cur.class_tasks.find((x) => x.id === btn.dataset.groleTask);
      const role = ct?.group_roles?.[Number(btn.dataset.groleIdx)];
      if (role) {
        role.selesai = !role.selesai;
        saveLocalState(cur);
        refresh();
      }
    })
  );
  root.querySelectorAll("[data-promote]").forEach((btn) =>
    btn.addEventListener("click", async () => {
      const [cid, mid] = btn.dataset.promote.split(":");
      const cls = classes.find((c) => c.id === cid);
      const curRole = cls?.members.find((m) => m.user_id === mid)?.peran_di_kelas;
      await updateClassMemberRole(cid, mid, curRole === "pengurus" ? "anggota" : "pengurus");
      showToast("Peran anggota di kelas diperbarui.");
      refresh();
    })
  );
  root.querySelectorAll("[data-kick]").forEach((btn) =>
    btn.addEventListener("click", async () => {
      const [cid, mid] = btn.dataset.kick.split(":");
      await updateClassMemberRole(cid, mid, "kick");
      showToast("Anggota dikeluarkan dari kelas.");
      refresh();
    })
  );
}
