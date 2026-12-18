// ponytail: auth via Supabase (bila env terpasang) + fallback localStorage.
// Penyimpanan data masih localStorage per-perangkat; backend data Supabase
// disambungkan bertahap. Bentuk API di bawah dijaga agar komponen tetap aman.
import { createClient } from "@supabase/supabase-js";

const SESSION_KEY = "taskmate_session_v1";
const ACCOUNTS_KEY = "taskmate_accounts_v1";
const STATE_PREFIX = "taskmate_state_";
const AI_USAGE_PREFIX = "taskmate_ai_usage_";

const ENV = (import.meta && import.meta.env) || {};
const SUPABASE_URL = ENV.VITE_SUPABASE_URL;
const SUPABASE_ANON_KEY = ENV.VITE_SUPABASE_ANON_KEY;
const supabase = SUPABASE_URL && SUPABASE_ANON_KEY ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null;
export const isSupabaseEnabled = Boolean(supabase);

// authMode: "supabase" saat sesi Supabase aktif, "local" untuk mode offline/akun lokal.
let authMode = "local";

let cache = { uid: null, state: null };

function translateAuth(msg) {
  const m = String(msg || "").toLowerCase();
  if (m.includes("invalid login")) return "Email atau kata sandi salah.";
  if (m.includes("already registered") || m.includes("user already")) return "Email sudah terdaftar. Silakan masuk.";
  if (m.includes("email not confirmed")) return "Email belum dikonfirmasi. Cek kotak masuk lalu masuk lagi.";
  if (m.includes("at least 6")) return "Kata sandi minimal 6 karakter.";
  return msg || "Autentikasi gagal.";
}

function mirrorSession(session) {
  if (!session?.user) return null;
  const u = session.user;
  const nama = u.user_metadata?.full_name || u.user_metadata?.name || (u.email ? u.email.split("@")[0] : "");
  const appUser = { id: u.id, email: u.email, nama };
  writeJSON(SESSION_KEY, { user: appUser, mode: "supabase" });
  return { user: appUser };
}

function readJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* kuota penyimpanan penuh: abaikan agar UI tidak crash */
  }
}

async function sha256(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(text)));
  return [...new Uint8Array(buf)].map((b) => (b < 16 ? "0" : "") + b.toString(16)).join("");
}

function randomCode(len = 8) {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from({ length: len }, () => chars[Math.floor(Math.random() * chars.length)]).join("");
}

const now = () => new Date().toISOString();

function defaultPengaturan() {
  return {
    font_scale: "normal",
    fokus_menit: 25,
    istirahat_menit: 5,
    target_fokus_jam: 10,
    tingkat_ai: "standar",
    simulasi_ipk: false,
    lencana: true,
  };
}

function defaultProfile(user) {
  return {
    id: user.id,
    nama: user.nama || "",
    email: user.email || "",
    peran: null,
    onboarded_at: null,
    jenjang: null,
    institusi: "",
    kelas_semester: "",
    jurusan_prodi: "",
    tujuan_belajar: [],
    tanggal_lahir: null,
    ortu_email: "",
    pengaturan: defaultPengaturan(),
  };
}

function defaultState(user) {
  return {
    profile: defaultProfile(user),
    tasks: [],
    class_tasks: [],
    classes: [],
    notes: [],
    schedules: [],
    exams: [],
    study_sessions: [],
    flashcards: [],
    flashcard_decks: [{ id: "deck-1", nama: "Kartu Harian", dibuat_pada: now() }],
    ai_jobs: [],
    notifications: [],
    grades: [],
    subjects: [],
    streak: 0,
    last_active_date: null,
  };
}

function stateKey(uid) {
  return STATE_PREFIX + uid;
}

function loadState(uid) {
  const state = readJSON(stateKey(uid), null) || defaultState({ id: uid });
  const base = defaultState({ id: uid });
  for (const k of Object.keys(base)) {
    if (state[k] === undefined) state[k] = base[k];
  }
  state.profile.pengaturan = { ...defaultPengaturan(), ...(state.profile.pengaturan || {}) };
  return state;
}

function ensureState(user) {
  if (!localStorage.getItem(stateKey(user.id))) {
    writeJSON(stateKey(user.id), defaultState(user));
  }
}

function persist() {
  const uid = currentUid() || cache.uid || "local";
  writeJSON(stateKey(uid), cache.state);
  if (supabase && authMode === "supabase") localSeq++;
  schedulePush();
}

// ---------- Sinkron state ke Supabase (profiles.pengaturan.__state) ----------
// shortcut: seluruh state disimpan sebagai satu JSON di kolom jsonb milik profil.
// Cukup untuk sinkron lintas-perangkat satu pengguna (RLS owner-only). Naik level ke
// tabel ternormalisasi per-entitas bila butuh kolaborasi real-time antar user.
let pushTimer = null;
// localSeq/pushedSeq: jaga agar hydrate dari Supabase tidak menimpa perubahan lokal
// yang belum sempat ter-push (race 700ms debounce → UI sempat balik ke status lama).
let localSeq = 0;
let pushedSeq = 0;

function hydrateStateFromProfile(prof) {
  if (!prof || !prof.id) return;
  const uid = prof.id;
  // Ada perubahan lokal yang belum terkirim: pertahankan state lokal, cukup segarkan profil.
  if (cache.uid === uid && cache.state && localSeq > pushedSeq) {
    cache.state.profile = { ...(cache.state.profile || {}), ...prof };
    cache.state.profile.pengaturan = { ...defaultPengaturan(), ...(prof.pengaturan || {}) };
    writeJSON(stateKey(uid), cache.state);
    return;
  }
  if (cache.uid !== uid) { localSeq = 0; pushedSeq = 0; }
  const base = defaultState({ id: uid });
  const stored = prof.pengaturan && prof.pengaturan.__state ? prof.pengaturan.__state : null;
  let state;
  if (stored) {
    state = { ...base, ...stored };
    for (const k of Object.keys(base)) if (state[k] === undefined) state[k] = base[k];
  } else {
    state = cache.uid === uid && cache.state ? cache.state : loadState(uid);
  }
  state.profile = { ...(state.profile || {}), ...prof };
  state.profile.pengaturan = { ...defaultPengaturan(), ...(prof.pengaturan || {}) };
  cache = { uid, state };
  writeJSON(stateKey(uid), state);
}

function schedulePush() {
  if (!supabase || authMode !== "supabase" || !cache.uid || !cache.state) return;
  clearTimeout(pushTimer);
  pushTimer = setTimeout(pushStateToSupabase, 700);
}

function pushStateToSupabase() {
  if (!supabase || authMode !== "supabase" || !cache.uid || !cache.state) return;
  const mySeq = localSeq;
  const state = cache.state;
  const prof = state.profile || {};
  const pengaturan = { ...(prof.pengaturan || {}), __state: { ...state, profile: undefined } };
  supabase
    .from("profiles")
    .update({ pengaturan })
    .eq("id", cache.uid)
    .then(({ error }) => {
      if (error) { console.warn("[store] push state gagal:", error.message); return; }
      pushedSeq = Math.max(pushedSeq, mySeq);
    });
}

export function currentUid() {
  const session = readJSON(SESSION_KEY, null);
  return session?.user?.id || null;
}

// ---------- Sesi & Autentikasi ----------

export async function getSession() {
  console.info("[store] supabase:", Boolean(supabase), "authMode:", authMode);
  if (supabase) {
    try {
      const { data } = await supabase.auth.getSession();
      if (data?.session) {
        authMode = "supabase";
        const mirrored = mirrorSession(data.session);
        try {
          const { data: prof } = await supabase
            .from("profiles")
            .select("*")
            .eq("id", data.session.user.id)
            .single();
          if (prof) hydrateStateFromProfile(prof);
        } catch {
          /* profil belum ada: biarkan default lokal */
        }
        return mirrored;
      }
      // Supabase aktif tapi tidak ada sesi: bersihkan sesi lokal lama supaya kelas
      // ikut disimpan ke Supabase (kalau biarkan, kelas tetap lokal / cross-device gagal).
      const local = readJSON(SESSION_KEY, null);
      if (local && local.mode !== "supabase") {
        console.warn("[store] Sesi lokal lama dihapus. Supabase aktif — silakan masuk lewat Supabase.");
        localStorage.removeItem(SESSION_KEY);
        cache = { uid: null, state: null };
      }
    } catch {
      /* jaringan gagal: pakai cache lokal */
    }
  }
  authMode = "local";
  return readJSON(SESSION_KEY, null);
}

export async function registerWithEmail(email, password, nama) {
  email = String(email).trim().toLowerCase();
  if (!email || !password) throw new Error("Email dan kata sandi wajib diisi.");
  if (String(password).length < 6) throw new Error("Kata sandi minimal 6 karakter.");
  if (supabase) {
    let settled = false;
    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { full_name: String(nama || "").trim() } },
      });
      settled = true;
      if (error) throw new Error(translateAuth(error.message));
      if (!data.session) throw new Error("Pendaftaran berhasil. Cek email untuk konfirmasi, lalu masuk.");
      ensureState({ id: data.user.id });
      cache = { uid: data.user.id, state: null };
      authMode = "supabase";
      return mirrorSession(data.session);
    } catch (err) {
      if (settled) throw err;
      console.warn("[store] Supabase signUp gagal (jaringan), fallback lokal:", err.message);
    }
  }
  const accounts = readJSON(ACCOUNTS_KEY, {});
  if (accounts[email]) throw new Error("Email sudah terdaftar. Silakan masuk.");
  const user = { id: crypto.randomUUID(), email, nama: String(nama || "").trim() };
  accounts[email] = { id: user.id, nama: user.nama, password: await sha256(password) };
  writeJSON(ACCOUNTS_KEY, accounts);
  writeJSON(SESSION_KEY, { user, mode: "local" });
  ensureState(user);
  cache = { uid: user.id, state: null };
  authMode = "local";
  return { user };
}

export async function loginWithEmail(email, password) {
  email = String(email).trim().toLowerCase();
  if (supabase) {
    let settled = false;
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      settled = true;
      if (error) throw new Error(translateAuth(error.message));
      ensureState({ id: data.user.id });
      cache = { uid: data.user.id, state: null };
      authMode = "supabase";
      return mirrorSession(data.session);
    } catch (err) {
      if (settled) throw err;
      console.warn("[store] Supabase login gagal (jaringan), fallback lokal:", err.message);
    }
  }
  const accounts = readJSON(ACCOUNTS_KEY, {});
  const acc = accounts[email];
  if (!acc) throw new Error("Akun tidak ditemukan. Daftar terlebih dahulu.");
  if (acc.password !== (await sha256(password))) throw new Error("Kata sandi salah.");
  const user = { id: acc.id, email, nama: acc.nama || "" };
  writeJSON(SESSION_KEY, { user, mode: "local" });
  ensureState(user);
  cache = { uid: user.id, state: null };
  authMode = "local";
  return { user };
}

export async function loginWithGoogle() {
  if (supabase) {
    try {
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: window.location.origin },
      });
      if (error) throw new Error(translateAuth(error.message));
      if (data?.url) window.location.assign(data.url);
      return { user: null };
    } catch (err) {
      console.warn("[store] Google OAuth gagal, fallback lokal:", err.message);
    }
  }
  // ponytail: mode lokal pakai akun demo persisten.
  const accounts = readJSON(ACCOUNTS_KEY, {});
  const email = "google.demo@taskmate.local";
  let acc = accounts[email];
  if (!acc) {
    acc = { id: crypto.randomUUID(), nama: "Pengguna Google", password: await sha256("google-demo") };
    accounts[email] = acc;
    writeJSON(ACCOUNTS_KEY, accounts);
  }
  const user = { id: acc.id, email, nama: acc.nama };
  writeJSON(SESSION_KEY, { user, mode: "local" });
  ensureState(user);
  cache = { uid: user.id, state: null };
  authMode = "local";
  return { user };
}

export async function resetPassword(email) {
  email = String(email).trim().toLowerCase();
  if (supabase) {
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin });
      if (error) throw new Error(translateAuth(error.message));
      return true;
    } catch (err) {
      console.warn("[store] resetPassword Supabase gagal:", err.message);
    }
  }
  const accounts = readJSON(ACCOUNTS_KEY, {});
  if (!accounts[email]) throw new Error("Email tidak terdaftar.");
  return true;
}

export async function signOutUser() {
  if (supabase) {
    try {
      await supabase.auth.signOut();
    } catch {
      /* abaikan */
    }
  }
  localStorage.removeItem(SESSION_KEY);
  cache = { uid: null, state: null };
  authMode = "local";
}

export async function deleteUserAccount() {
  if (supabase && authMode === "supabase") {
    try {
      await supabase.rpc("hapus_akun");
    } catch (e) {
      console.warn("[store] hapus_akun (Supabase) gagal:", e.message);
    }
  }
  const session = readJSON(SESSION_KEY, null);
  const uid = session?.user?.id;
  if (uid) {
    localStorage.removeItem(stateKey(uid));
    const accounts = readJSON(ACCOUNTS_KEY, {});
    for (const [email, acc] of Object.entries(accounts)) {
      if (acc.id === uid) delete accounts[email];
    }
    writeJSON(ACCOUNTS_KEY, accounts);
  }
  await signOutUser();
}

export async function exportUserData() {
  const state = getLocalState();
  return JSON.parse(JSON.stringify({ diekspor_pada: now(), ...state }));
}

// ---------- Profil ----------

export async function getProfile() {
  if (supabase && authMode === "supabase") {
    try {
      const uid = currentUid();
      if (uid) {
        const { data, error } = await supabase.from("profiles").select("*").eq("id", uid).single();
        if (!error && data) {
          hydrateStateFromProfile(data);
          return data;
        }
      }
    } catch (e) {
      console.warn("[store] getProfile Supabase gagal, fallback lokal:", e.message);
    }
  }
  return getLocalState().profile;
}

export async function updateProfile(partial = {}) {
  if (supabase && authMode === "supabase") {
    let settled = false;
    try {
      const uid = currentUid();
      if (uid) {
        const patch = {};
        for (const k of ["nama","peran","jenjang","institusi","kelas_semester","jurusan_prodi","tujuan_belajar","tanggal_lahir","ortu_email","pengaturan","onboarded_at"]) {
          if (partial[k] !== undefined) patch[k] = partial[k];
        }
        if (patch.tanggal_lahir === "") patch.tanggal_lahir = null;
        const { data, error } = await supabase.from("profiles").update(patch).eq("id", uid).select().single();
        settled = true;
        if (error) throw new Error(error.message);
        const s = readJSON(SESSION_KEY, null);
        if (s?.user && patch.nama !== undefined) {
          s.user.nama = patch.nama;
          writeJSON(SESSION_KEY, s);
        }
        const st = getLocalState();
        st.profile = { ...st.profile, ...data };
        persist();
        return data;
      }
    } catch (err) {
      if (settled) throw err;
      console.warn("[store] updateProfile Supabase gagal (jaringan), fallback lokal:", err.message);
    }
  }
  const state = getLocalState();
  const nextPengaturan = partial.pengaturan
    ? { ...state.profile.pengaturan, ...partial.pengaturan }
    : state.profile.pengaturan;
  state.profile = { ...state.profile, ...partial, pengaturan: nextPengaturan };
  persist();
  const session = readJSON(SESSION_KEY, null);
  if (session?.user && partial.nama !== undefined) {
    session.user.nama = state.profile.nama;
    writeJSON(SESSION_KEY, session);
  }
  return state.profile;
}

export function isUnder13(tanggalLahir) {
  if (!tanggalLahir) return false;
  const dob = new Date(tanggalLahir);
  if (Number.isNaN(dob.getTime())) return false;
  const age = (Date.now() - dob.getTime()) / (365.25 * 24 * 3600 * 1000);
  return age < 13;
}

// ---------- State lokal ----------

export function getLocalState() {
  const uid = currentUid();
  if (!uid) {
    const localState = readJSON(stateKey("local"), null);
    if (localState) {
      cache = { uid: null, state: localState };
      return cache.state;
    }
    return cache.state || (cache = { uid: null, state: defaultState({ id: "guest" }) }).state;
  }
  if (cache.uid !== uid || !cache.state) {
    cache = { uid, state: loadState(uid) };
  }
  return cache.state;
}

export function saveLocalState(nextState) {
  cache.state = nextState;
  persist();
}

// ---------- Tugas ----------

export async function getAllTasks() {
  const state = getLocalState();
  const uid = state.profile?.id;
  const personal = state.tasks.map((t) => ({ ...t }));
  const classTasks = state.class_tasks.map((ct) => {
    const owner = state.classes.find((c) => c.id === ct.kelas_id);
    const done = owner?.member_progress?.[ct.id]?.includes(uid);
    return { ...ct, status: done ? "selesai" : ct.status || "belum_selesai" };
  });
  return [...personal, ...classTasks];
}

function findTaskMutable(id) {
  const state = getLocalState();
  return state.tasks.find((t) => t.id === id) || state.class_tasks.find((t) => t.id === id) || null;
}

export async function saveTask(task) {
  const state = getLocalState();
  const isClass = Boolean(task.kelas_id);
  const targetArray = isClass ? state.class_tasks : state.tasks;
  const normalized = {
    id: task.id || crypto.randomUUID(),
    kelas_id: task.kelas_id || null,
    judul: String(task.judul || "").trim(),
    mapel: (task.mapel || "").trim() || "Umum",
    jenis: task.jenis || "pr",
    deadline: task.deadline || now(),
    prioritas: task.prioritas || "sedang",
    status: task.status || "belum_selesai",
    deskripsi: task.deskripsi || "",
    estimasi_durasi_menit: Number(task.estimasi_durasi_menit) || 45,
    bobot: Number(task.bobot) || 5,
    ulang: task.ulang || null,
    subtasks: Array.isArray(task.subtasks) ? task.subtasks : [],
    attachments: Array.isArray(task.attachments) ? task.attachments : [],
    group_roles: Array.isArray(task.group_roles) ? task.group_roles : [],
    dibuat_pada: task.dibuat_pada || now(),
    diubah_pada: now(),
  };
  const inPersonal = state.tasks.findIndex((t) => t.id === normalized.id);
  const inClass = state.class_tasks.findIndex((t) => t.id === normalized.id);
  if (inPersonal >= 0) state.tasks.splice(inPersonal, 1);
  if (inClass >= 0) state.class_tasks.splice(inClass, 1);
  targetArray.push(normalized);
  if (!task.id) {
    state.notifications.unshift({
      id: crypto.randomUUID(),
      judul: "Pengingat deadline dibuat",
      isi: `${normalized.judul} · ${new Date(normalized.deadline).toLocaleString("id-ID")}`,
      dibuat_pada: now(),
    });
  }
  persist();
  return normalized;
}

export async function updateTaskStatus(id, status) {
  const state = getLocalState();
  const personal = state.tasks.find((t) => t.id === id);
  if (personal) {
    personal.status = status;
    personal.diubah_pada = now();
    if (status === "selesai") updateStreak();
    persist();
    return;
  }
  const ct = state.class_tasks.find((t) => t.id === id);
  if (ct) {
    const owner = state.classes.find((c) => c.id === ct.kelas_id);
    if (owner) {
      owner.member_progress = owner.member_progress || {};
      const list = owner.member_progress[ct.id] || [];
      const uid = state.profile?.id;
      if (status === "selesai") {
        if (!list.includes(uid)) list.push(uid);
      } else {
        const idx = list.indexOf(uid);
        if (idx >= 0) list.splice(idx, 1);
      }
      owner.member_progress[ct.id] = list;
    }
    ct.status = status;
    if (status === "selesai") updateStreak();
    persist();
  }
}

export async function deleteTask(id) {
  const state = getLocalState();
  state.tasks = state.tasks.filter((t) => t.id !== id);
  state.class_tasks = state.class_tasks.filter((t) => t.id !== id);
  state.classes.forEach((c) => {
    if (c.member_progress?.[id]) delete c.member_progress[id];
  });
  persist();
}

export async function toggleSubtask(taskId, subtaskId) {
  const task = findTaskMutable(taskId);
  if (!task) return;
  const sub = (task.subtasks || []).find((s) => s.id === subtaskId);
  if (sub) {
    sub.selesai = !sub.selesai;
    persist();
  }
}

export async function addSubtask(taskId, judul) {
  const task = findTaskMutable(taskId);
  if (!task) return;
  task.subtasks = task.subtasks || [];
  task.subtasks.push({ id: crypto.randomUUID(), judul: String(judul).trim(), selesai: false });
  persist();
}

export async function addAttachment(taskId, { jenis = "tautan", nama, url } = {}) {
  const task = findTaskMutable(taskId);
  if (!task) return;
  task.attachments = task.attachments || [];
  task.attachments.push({ id: crypto.randomUUID(), jenis, nama, url });
  persist();
}

export function computeTaskProgress(task) {
  const subs = task.subtasks || [];
  if (subs.length) {
    return Math.round((subs.filter((s) => s.selesai).length / subs.length) * 100);
  }
  if (task.status === "selesai") return 100;
  if (task.status === "sedang_dikerjakan") return 40;
  return 0;
}

export function isTaskOverdue(task) {
  if (!task?.deadline) return false;
  return task.status !== "selesai" && new Date(task.deadline).getTime() < Date.now();
}

export function computeSmartPriorityScore(task) {
  const hoursLeft = (new Date(task.deadline).getTime() - Date.now()) / 3600000;
  const urgency = Math.max(0, Math.min(1, (168 - Math.min(168, hoursLeft)) / 168));
  const prio = { tinggi: 1, sedang: 0.6, rendah: 0.3 }[task.prioritas] ?? 0.5;
  const bobot = Math.min(1, (Number(task.bobot) || 5) / 10);
  const dur = Math.min(1, (Number(task.estimasi_durasi_menit) || 45) / 180);
  const overdueBoost = isTaskOverdue(task) ? 25 : 0;
  return Math.round(urgency * 50 + prio * 20 + bobot * 20 + dur * 10 + overdueBoost);
}

export async function checkDeadlineConflict(isoDeadline, excludeId = null) {
  const target = new Date(isoDeadline).getTime();
  if (Number.isNaN(target)) return [];
  const tasks = await getAllTasks();
  return tasks.filter((t) => {
    if (t.id === excludeId) return false;
    if (t.status === "selesai") return false;
    return Math.abs(new Date(t.deadline).getTime() - target) <= 24 * 3600 * 1000;
  });
}

export async function suggestWorkDays(isoDeadline) {
  const deadline = new Date(isoDeadline);
  if (Number.isNaN(deadline.getTime())) return [];
  const days = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
  return [0, 1, 2].map((offset) => {
    const d = new Date(Math.max(Date.now(), deadline.getTime() - (offset + 2) * 86400000));
    return { hari: days[d.getDay()], tanggal: d.toISOString().slice(0, 10) };
  });
}

// ---------- Kelas ----------

async function _fetchClassMembers(kelasId) {
  try {
    const { data: mems } = await supabase.rpc("anggota_kelas", { p_kelas: kelasId });
    return (mems || []).map((m) => ({ user_id: m.user_id, nama: m.nama, peran_di_kelas: m.peran_di_kelas }));
  } catch {
    return [];
  }
}

async function _loadClassesFromSupabase() {
  const uid = currentUid();
  if (!uid) return [];
  const st = getLocalState();
  const { data: memberships, error: memErr } = await supabase.from("class_members").select("kelas_id, peran_di_kelas").eq("user_id", uid);
  if (memErr) throw new Error(memErr.message);
  const kelasIds = (memberships || []).map((m) => m.kelas_id);
  let kelasRows = [];
  if (kelasIds.length) {
    const { data, error } = await supabase.from("classes").select("*").in("id", kelasIds);
    if (error) throw new Error(error.message);
    kelasRows = data || [];
  }
  const results = [];
  for (const k of kelasRows) {
    const members = await _fetchClassMembers(k.id);
    results.push({
      id: k.id,
      nama: k.nama,
      deskripsi: k.deskripsi,
      kode_kelas: k.kode_kelas,
      dibuat_oleh: k.pembuat,
      dibuat_pada: k.dibuat_pada || k.diubah_pada,
      members,
      member_progress: (st.classes || []).find((c) => c.id === k.id)?.member_progress || {},
    });
  }
  st.classes = results;
  persist();
  return st.classes;
}

export async function getClassesData() {
  if (supabase && authMode === "supabase") {
    return await _loadClassesFromSupabase();
  }
  return getLocalState().classes;
}

export async function createClass({ nama, deskripsi } = {}) {
  if (supabase && authMode === "supabase") {
    const uid = currentUid();
    if (!uid) throw new Error("Belum login.");
    const { data, error } = await supabase.from("classes").insert({ nama: String(nama || "").trim(), deskripsi: String(deskripsi || "").trim(), pembuat: uid }).select().single();
    if (error) throw new Error(error.message.includes("adalah_pengurus_akun") ? "Hanya pengurus yang boleh membuat kelas." : error.message);
    const clsRow = data;
    const members = await _fetchClassMembers(clsRow.id);
    const cls = { id: clsRow.id, nama: clsRow.nama, deskripsi: clsRow.deskripsi, kode_kelas: clsRow.kode_kelas, dibuat_oleh: clsRow.pembuat, dibuat_pada: clsRow.dibuat_pada || clsRow.diubah_pada, members, member_progress: {} };
    const st = getLocalState();
    st.classes = st.classes.filter((c) => c.id !== cls.id);
    st.classes.push(cls);
    persist();
    return cls;
  }

  const state = getLocalState();
  const cls = {
    id: crypto.randomUUID(),
    nama: String(nama || "").trim(),
    deskripsi: String(deskripsi || "").trim(),
    kode_kelas: randomCode(8),
    dibuat_oleh: state.profile?.id,
    dibuat_pada: now(),
    members: [{ user_id: state.profile?.id, nama: state.profile?.nama || "Saya", peran_di_kelas: "pengurus" }],
    member_progress: {},
  };
  state.classes.push(cls);
  persist();
  return cls;
}

export async function joinClassByCode(kode) {
  if (supabase && authMode === "supabase") {
    const uid = currentUid();
    if (!uid) throw new Error("Belum login.");
    const code = String(kode || "").trim().toUpperCase();
    const { data: kelasId, error } = await supabase.rpc("gabung_kelas", { p_kode: code });
    if (error) throw new Error(error.message.includes("kode_kelas_tidak_valid") ? "Kode kelas tidak ditemukan." : error.message.includes("belum_login") ? "Belum login." : error.message);
    const { data: clsRow } = await supabase.from("classes").select("*").eq("id", kelasId).single();
    if (!clsRow) throw new Error("Kelas tidak ditemukan setelah bergabung.");
    const members = await _fetchClassMembers(clsRow.id);
    const cls = { id: clsRow.id, nama: clsRow.nama, deskripsi: clsRow.deskripsi, kode_kelas: clsRow.kode_kelas, dibuat_oleh: clsRow.pembuat, dibuat_pada: clsRow.dibuat_pada || clsRow.diubah_pada, members, member_progress: {} };
    const st = getLocalState();
    if (!st.classes.find((c) => c.id === cls.id)) st.classes.push(cls);
    persist();
    return cls;
  }

  const state = getLocalState();
  const code = String(kode || "").trim().toUpperCase();
  const cls = state.classes.find((c) => c.kode_kelas === code);
  if (!cls) throw new Error("Kode kelas tidak ditemukan.");
  if (!cls.members.some((m) => m.user_id === state.profile?.id)) {
    cls.members.push({ user_id: state.profile?.id, nama: state.profile?.nama || "Anggota", peran_di_kelas: "anggota" });
    persist();
  }
  return cls;
}

export async function rotateClassCode(classId) {
  if (supabase && authMode === "supabase") {
    const uid = currentUid();
    if (!uid) throw new Error("Belum login.");
    const { data: kode, error } = await supabase.rpc("ganti_kode_kelas", { p_kelas: classId });
    if (error) throw new Error(error.message.includes("akses_ditolak") ? "Hanya pengurus yang boleh mengganti kode." : error.message);
    const st = getLocalState();
    const cls = st.classes.find((c) => c.id === classId);
    if (cls) cls.kode_kelas = kode;
    persist();
    return kode;
  }

  const state = getLocalState();
  const cls = state.classes.find((c) => c.id === classId);
  if (!cls) throw new Error("Kelas tidak ditemukan.");
  cls.kode_kelas = randomCode(8);
  persist();
  return cls.kode_kelas;
}

export async function updateClassMemberRole(classId, userId, role) {
  const state = getLocalState();
  const cls = state.classes.find((c) => c.id === classId);
  if (!cls) return;

  if (supabase && authMode === "supabase") {
    const uid = currentUid();
    if (!uid) throw new Error("Belum login.");
    const query = role === "kick"
      ? supabase.from("class_members").delete().eq("kelas_id", classId).eq("user_id", userId)
      : supabase.from("class_members").update({ peran_di_kelas: role }).eq("kelas_id", classId).eq("user_id", userId);
    const { error } = await query;
    if (error) throw new Error(error.message.includes("akses_ditolak") ? "Hanya pengurus yang boleh mengubah anggota." : error.message);
  }

  if (role === "kick") {
    cls.members = cls.members.filter((m) => m.user_id !== userId);
    Object.values(cls.member_progress || {}).forEach((list) => {
      const idx = list.indexOf(userId);
      if (idx >= 0) list.splice(idx, 1);
    });
  } else {
    const member = cls.members.find((m) => m.user_id === userId);
    if (member) member.peran_di_kelas = role;
  }
  persist();
}

// ---------- Mapel & Belajar ----------

export async function getSubjects() {
  const state = getLocalState();
  const names = new Set();
  [...state.tasks, ...state.class_tasks].forEach((t) => t.mapel && names.add(t.mapel));
  state.grades.forEach((g) => g.mapel && names.add(g.mapel));
  (state.subjects || []).forEach((s) => s.nama && names.add(s.nama));
  return [...names].map((nama) => ({ nama }));
}

export async function ensureSubject(mapel, sks) {
  const state = getLocalState();
  const nama = String(mapel || "").trim();
  if (!nama) return;
  state.subjects = state.subjects || [];
  const found = state.subjects.find((s) => s.nama === nama);
  if (found) {
    if (sks) found.sks = Number(sks);
  } else {
    state.subjects.push({ id: crypto.randomUUID(), nama, sks: Number(sks) || 2 });
  }
  persist();
}

export async function recordFocusSession({ task_id = null, durasiDetik = 0 } = {}) {
  const state = getLocalState();
  state.study_sessions = state.study_sessions || [];
  state.study_sessions.push({
    id: crypto.randomUUID(),
    task_id,
    durasi: Number(durasiDetik) || 0,
    dimulai_pada: now(),
  });
  persist();
}

export function calculateStudyStreak(sessions = []) {
  if (!sessions.length) return 0;
  const dayKey = (d) => {
    const m = d.getMonth() + 1;
    const day = d.getDate();
    return d.getFullYear() + "-" + (m < 10 ? "0" : "") + m + "-" + (day < 10 ? "0" : "") + day;
  };
  const days = new Set(sessions.map((s) => dayKey(new Date(s.dimulai_pada || s.dibuat_pada || Date.now()))));
  let streak = 0;
  const cursor = new Date();
  cursor.setHours(0, 0, 0, 0);
  if (!days.has(dayKey(cursor))) cursor.setDate(cursor.getDate() - 1);
  while (days.has(dayKey(cursor))) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export function updateStreak() {
  const st = getLocalState();
  const today = new Date().toDateString();
  const lastActive = st.last_active_date;

  if (lastActive === today) return st.streak;

  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);

  if (lastActive === yesterday.toDateString()) {
    st.streak = (st.streak || 0) + 1;
  } else {
    st.streak = 1;
  }

  st.last_active_date = today;
  saveLocalState(st);
  return st.streak;
}

export function getStreak() {
  return (getLocalState().streak || 0);
}

export function nilaiKeMutu(nilai) {
  const n = Number(nilai) || 0;
  if (n >= 85) return 4.0;
  if (n >= 80) return 3.7;
  if (n >= 75) return 3.3;
  if (n >= 70) return 3.0;
  if (n >= 65) return 2.7;
  if (n >= 60) return 2.3;
  if (n >= 55) return 2.0;
  if (n >= 50) return 1.7;
  if (n >= 40) return 1.0;
  return 0;
}

export async function reviewFlashcard(cardId, rating) {
  const state = getLocalState();
  const card = state.flashcards.find((c) => c.id === cardId);
  if (!card) return;
  const r = Number(rating) || 3;
  if (r < 3) {
    card.pengulangan = 0;
    card.interval_hari = 1;
  } else {
    card.pengulangan = (card.pengulangan || 0) + 1;
    if (card.pengulangan === 1) card.interval_hari = 1;
    else if (card.pengulangan === 2) card.interval_hari = 3;
    else card.interval_hari = Math.round((card.interval_hari || 1) * (card.faktor_mudah || 2.5));
    const ef = (card.faktor_mudah || 2.5) + (0.1 - (5 - r) * (0.08 + (5 - r) * 0.02));
    card.faktor_mudah = Math.max(1.3, Math.round(ef * 100) / 100);
  }
  card.tingkat_hafal = Math.max(0, Math.min(5, Math.round(r)));
  card.jadwal_ulang = new Date(Date.now() + (card.interval_hari || 1) * 86400000).toISOString();
  persist();
}

// ---------- Kuota AI (dipakai ai.js) ----------

export function aiUsageKey() {
  return AI_USAGE_PREFIX + new Date().toISOString().slice(0, 10);
}

export const AI_DAILY_QUOTA = 10;

// ---------- Upload materi ke Storage + buat ai_job ----------
export async function uploadMateri(file) {
  if (!supabase) throw new Error("Supabase belum tersedia. Unggah file materi hanya bisa lewat mode online.");
  const uid = currentUid();
  if (!uid) throw new Error("Login dulu.");
  const fileExt = (file.name || "").split(".").pop()?.toLowerCase() || "";
  const fileName = `${uid}/${crypto.randomUUID()}.${fileExt}`;
  const { data, error } = await supabase.storage.from("materi").upload(fileName, file, {
    cacheControl: "3600",
    upsert: false,
  });
  if (error) throw error;
  return { path: data.path, fullPath: data.fullPath };
}

export async function createAiJob({ jenis, tingkat, judul, hasil = null, sumberPath = null, status = "antre" }) {
  if (!supabase) throw new Error("Supabase belum tersedia.");
  const uid = currentUid();
  if (!uid) throw new Error("Login dulu.");
  const { data, error } = await supabase.from("ai_jobs").insert({
    user_id: uid,
    jenis,
    tingkat,
    judul,
    sumber_path: sumberPath,
    hasil,
    status,
    dibuat_pada: new Date().toISOString(),
  }).select().single();
  if (error) throw error;
  return data;
}

export async function getAiJobs() {
  if (!supabase) return getLocalState().ai_jobs || [];
  const uid = currentUid();
  if (!uid) return [];
  const { data, error } = await supabase.from("ai_jobs").select("*").eq("user_id", uid).order("dibuat_pada", { ascending: false });
  if (error) return [];
  return data || [];
}
