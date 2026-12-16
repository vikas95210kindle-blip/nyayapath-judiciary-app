/* ==========================================================================
   NyayaPath 2.0 — Jharkhand Civil Judge (Jr. Div.) Self-Study Studio
   Apple-Grade UI · 500 Public-Domain MCQs · Visual & Video Lessons
   Cross-City Lifetime Cloud Sync (Samsung S23 + OnePlus Pad + Mac Mini M1 <-> Kolkata)
   ========================================================================== */
(function () {
  "use strict";

  const BANK = window.NYAYA_BANK || { questions: [], summary: {} };
  const AIDS = window.NYAYA_AIDS || {};
  const FEED = window.NYAYA_COACH_FEED || {};

  const PRACTICE_QS = (BANK.questions || []).filter((q) => q.mode === "practice");
  const MOCK1_QS = (BANK.questions || []).filter((q) => q.mode === "mock1");
  const MOCK2_QS = (BANK.questions || []).filter((q) => q.mode === "mock2");

  const STORE_KEY = "nyayapath_state_v2";
  const PREFS_KEY = "nyayapath_prefs_v2";
  const CLOUD_KEY = "nyayapath_cloud_v2";

  const DECKS = [
    { id: "all", label: "All 400" },
    { id: "cpc", label: "CPC" },
    { id: "bnss_crpc", label: "BNSS / CrPC" },
    { id: "bns_ipc", label: "BNS / IPC" },
    { id: "bsa_iea", label: "BSA / IEA" },
    { id: "contract", label: "Contract" },
    { id: "limitation_tpa_sra", label: "Limit · TPA · SRA" },
    { id: "commercial_personal_local", label: "Comm · Personal · Rent" },
    { id: "deep_bare_act_drill", label: "Applied Drill" },
    { id: "english", label: "English" },
    { id: "gk_jharkhand", label: "Const · Jhk GK" },
  ];

  const ICONS = {
    study:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>',
    lessons:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="14" rx="2"/><polygon points="10 8.5 15.5 11 10 13.5 10 8.5"/><path d="M8 21h8"/></svg>',
    mocks:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 1.5"/><path d="M9 2h6"/></svg>',
    progress:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 6-7"/></svg>',
  };

  const TABS = [
    { id: "study", label: "Study", icon: ICONS.study },
    { id: "lessons", label: "Lessons", icon: ICONS.lessons },
    { id: "mocks", label: "Mocks", icon: ICONS.mocks },
    { id: "progress", label: "Progress", icon: ICONS.progress },
  ];

  function detectDeviceLabel() {
    const ua = navigator.userAgent || "";
    if (/Macintosh|Mac OS X/i.test(ua)) return "Mac Mini M1";
    if (/OnePlus|OPD/i.test(ua) || (/Android/i.test(ua) && Math.min(window.innerWidth, window.innerHeight) >= 600)) {
      return "OnePlus Pad";
    }
    if (/SM-S91|Samsung/i.test(ua)) return "Samsung S23";
    if (/Android/i.test(ua)) return "Android Device";
    if (/iPad/i.test(ua)) return "iPad";
    if (/iPhone/i.test(ua)) return "iPhone";
    return "Desktop Browser";
  }

  function getDeviceId() {
    let id = localStorage.getItem("nyayapath_device_id");
    if (!id) {
      id = "dev_" + Math.random().toString(36).slice(2, 10);
      localStorage.setItem("nyayapath_device_id", id);
    }
    return id;
  }

  function defaultState() {
    return {
      attempts: {},
      wrongIds: [],
      bookmarks: [],
      mockHistory: [],
      flashMastered: [],
      mainsDrafts: {},
      doubts: [],
      lessonProgress: {},
      feedbackRatings: {},
      dailyStats: {},
      devices: {},
      lifetimeLog: [],
      streak: { count: 0, lastDate: "" },
      lastActiveAt: null,
    };
  }

  function loadJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      return Object.assign(structuredClone ? structuredClone(fallback) : JSON.parse(JSON.stringify(fallback)), JSON.parse(raw));
    } catch {
      return fallback;
    }
  }

  // Migrate smoothly from v1 state if present
  function initState() {
    const cur = localStorage.getItem(STORE_KEY);
    if (cur) return loadJson(STORE_KEY, defaultState());
    const v1 = localStorage.getItem("nyayapath_state_v1");
    if (v1) {
      try {
        const parsed = JSON.parse(v1);
        const merged = Object.assign(defaultState(), parsed);
        localStorage.setItem(STORE_KEY, JSON.stringify(merged));
        return merged;
      } catch {
        // ignore
      }
    }
    return defaultState();
  }

  let state = initState();
  let prefs = loadJson(PREFS_KEY, {
    theme: "charcoal",
    font: "md",
    deviceLabel: detectDeviceLabel(),
  });
  let cloud = loadJson(CLOUD_KEY, {
    gistId: "",
    token: "",
    sbUrl: "",
    sbKey: "",
    sbSecret: "",
    lastSyncedAt: "",
  });

  // Live coach note (starts from bundled feed, updated from Secret Gist / Supabase)
  let liveCoachNote = FEED.coachNote || null;

  // Ephemeral UI State
  const ui = {
    tab: "study",
    studyMode: "deck", // 'deck' | 'today20' | 'mistakes' | 'bookmarks'
    selectedDeck: "all",
    selectedSection: "ALL",
    qIndex: 0,
    todayQueue: [],
    eliminated: {}, // { qid: [idx1, idx2] }
    showDoubtFor: null,
    lessonsSub: "studio", // 'studio' | 'bridge' | 'flashcards' | 'mains' | 'blueprint'
    bridgeQuery: "",
    bridgeAct: "ALL",
    flashIdx: 0,
    flashFlipped: false,
    activeMock: null, // { id, title, qs, answers, idx, startedAt, durationSec, remainingSec, timer, showOmr }
    mockReview: null,
    syncStatus: "idle", // 'idle' | 'syncing' | 'ok' | 'err'
    syncMessage: "",
    syncTimer: null,
  };

  const DEVICE_ID = getDeviceId();

  function todayStr() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
  }

  function touchStreak() {
    const td = todayStr();
    if (!state.streak) state.streak = { count: 0, lastDate: "" };
    if (state.streak.lastDate === td) return;
    if (state.streak.lastDate) {
      const prev = new Date(state.streak.lastDate + "T00:00:00");
      const now = new Date(td + "T00:00:00");
      const diff = Math.round((now - prev) / 86400000);
      state.streak.count = diff === 1 ? (state.streak.count || 0) + 1 : 1;
    } else {
      state.streak.count = 1;
    }
    state.streak.lastDate = td;
  }

  function logLifetimeEvent(type, ref, detail = "") {
    const now = new Date().toISOString();
    const eid = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    state.lifetimeLog = state.lifetimeLog || [];
    state.lifetimeLog.push({
      eid,
      ts: now,
      device: prefs.deviceLabel || detectDeviceLabel(),
      type,
      ref,
      detail,
    });
    if (state.lifetimeLog.length > 5000) {
      state.lifetimeLog = state.lifetimeLog.slice(-5000);
    }
    state.devices = state.devices || {};
    state.devices[DEVICE_ID] = {
      label: prefs.deviceLabel || detectDeviceLabel(),
      lastSeen: now,
    };
    state.lastActiveAt = now;
  }

  function saveState(scheduleCloud = true) {
    state.devices = state.devices || {};
    state.devices[DEVICE_ID] = {
      label: prefs.deviceLabel || detectDeviceLabel(),
      lastSeen: new Date().toISOString(),
    };
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(state));
    } catch {
      // storage full guard
    }
    updateChromeMetrics();
    if (scheduleCloud && isCloudConfigured()) {
      clearTimeout(ui.syncTimer);
      ui.syncTimer = setTimeout(() => {
        runCloudSync(true);
      }, 3800);
    }
  }

  function savePrefs() {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    applyThemeAndFont();
  }

  function saveCloud() {
    localStorage.setItem(CLOUD_KEY, JSON.stringify(cloud));
    updateSyncIndicators();
  }

  function isCloudConfigured() {
    return Boolean((cloud.gistId && cloud.token) || (cloud.sbUrl && cloud.sbKey));
  }

  function applyThemeAndFont() {
    document.documentElement.setAttribute("data-theme", prefs.theme || "charcoal");
    document.documentElement.setAttribute("data-font", prefs.font || "md");
    const themeColors = { charcoal: "#0e0e10", paper: "#f4efe6", light: "#f5f5f7" };
    const meta = document.getElementById("metaThemeColor");
    if (meta) meta.setAttribute("content", themeColors[prefs.theme] || "#0e0e10");

    document.querySelectorAll("[data-theme-pick]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.themePick === prefs.theme);
    });
    document.querySelectorAll("[data-font-pick]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.fontPick === prefs.font);
    });
  }

  /* ---------------------- Cloud Merge & Sync Engine ---------------------- */
  function mergeRemoteState(remote) {
    const inc = remote?.state ? remote.state : remote;
    if (!inc || typeof inc !== "object") return;

    // Attempts: newest timestamp wins per question
    for (const [qid, val] of Object.entries(inc.attempts || {})) {
      const cur = state.attempts[qid];
      if (!cur || (val.ts || "") > (cur.ts || "")) {
        state.attempts[qid] = val;
      }
    }
    const union = (a, b) => [...new Set([...(a || []), ...(b || [])])];
    // For mistakes/bookmarks: union then prune mistakes solved correctly later
    state.wrongIds = union(state.wrongIds, inc.wrongIds).filter((id) => !state.attempts[id]?.correct);
    state.bookmarks = union(state.bookmarks, inc.bookmarks);
    state.flashMastered = union(state.flashMastered, inc.flashMastered);
    state.mainsDrafts = Object.assign({}, inc.mainsDrafts || {}, state.mainsDrafts || {});
    state.lessonProgress = Object.assign({}, inc.lessonProgress || {}, state.lessonProgress || {});
    state.feedbackRatings = Object.assign({}, inc.feedbackRatings || {}, state.feedbackRatings || {});
    state.devices = Object.assign({}, inc.devices || {}, state.devices || {});

    // Daily stats: take max per day
    state.dailyStats = state.dailyStats || {};
    for (const [day, dVal] of Object.entries(inc.dailyStats || {})) {
      const cur = state.dailyStats[day] || { attempted: 0, correct: 0, mins: 0 };
      state.dailyStats[day] = {
        attempted: Math.max(cur.attempted || 0, dVal.attempted || 0),
        correct: Math.max(cur.correct || 0, dVal.correct || 0),
        mins: Math.max(cur.mins || 0, dVal.mins || 0),
      };
    }

    const mergeArrBy = (a, b, keyFn) => {
      const map = new Map();
      for (const x of a || []) map.set(keyFn(x), x);
      for (const x of b || []) map.set(keyFn(x), x);
      return [...map.values()];
    };
    state.mockHistory = mergeArrBy(state.mockHistory, inc.mockHistory, (x) => x.id);
    state.doubts = mergeArrBy(state.doubts, inc.doubts, (x) => x.id);
    state.lifetimeLog = mergeArrBy(
      state.lifetimeLog,
      inc.lifetimeLog,
      (x) => x.eid || `${x.ts}_${x.type}_${x.ref}`
    )
      .sort((a, b) => String(a.ts || "").localeCompare(String(b.ts || "")))
      .slice(-5000);

    if (inc.streak && (inc.streak.count || 0) > (state.streak?.count || 0)) {
      state.streak = inc.streak;
    }
    if (inc.lastActiveAt && (!state.lastActiveAt || inc.lastActiveAt > state.lastActiveAt)) {
      state.lastActiveAt = inc.lastActiveAt;
    }
  }

  function computeSummaryStats() {
    const entries = Object.entries(state.attempts || {});
    const practiceIds = new Set(PRACTICE_QS.map((q) => q.id));
    const practiceAttempts = entries.filter(([id]) => practiceIds.has(id));
    const totalAttempted = practiceAttempts.length;
    const totalCorrect = practiceAttempts.filter(([, v]) => v.correct).length;
    const acc = totalAttempted ? Math.round((totalCorrect / totalAttempted) * 100) : 0;

    const byDeck = {};
    for (const d of DECKS.filter((x) => x.id !== "all")) {
      const qs = PRACTICE_QS.filter((q) => q.deck === d.id);
      const att = qs.filter((q) => state.attempts[q.id]);
      const ok = att.filter((q) => state.attempts[q.id].correct);
      byDeck[d.id] = {
        label: d.label,
        total: qs.length,
        attempted: att.length,
        correct: ok.length,
        pct: att.length ? Math.round((ok.length / att.length) * 100) : 0,
      };
    }

    const lessonsCompleted = Object.values(state.lessonProgress || {}).filter(
      (v) => v?.viewed || (v?.pct || 0) >= 80
    ).length;

    return {
      totalPracticeBank: PRACTICE_QS.length,
      totalAttempted,
      totalCorrect,
      acc,
      lessonsCompleted,
      lifetimeEventsCount: (state.lifetimeLog || []).length,
      byDeck,
    };
  }

  async function runCloudSync(silent = false) {
    if (!isCloudConfigured()) {
      if (!silent) showToast("Connect a Pairing Code in Progress tab first");
      return false;
    }
    ui.syncStatus = "syncing";
    updateSyncIndicators();

    try {
      // 1. Private GitHub Gist Cloud Sync (Zero-server Ranchi <-> Kolkata bridge)
      if (cloud.gistId && cloud.token) {
        const headers = {
          Accept: "application/vnd.github+json",
          Authorization: "Bearer " + cloud.token.trim(),
        };
        // Pull latest remote first so S23, OnePlus Pad & Mac Mini M1 never clobber each other
        const getRes = await fetch(`https://api.github.com/gists/${cloud.gistId.trim()}`, { headers });
        if (!getRes.ok) throw new Error(`Cloud pull failed (HTTP ${getRes.status})`);
        const gist = await getRes.json();

        const remoteSyncContent = gist?.files?.["rosy-live-sync.json"]?.content;
        if (remoteSyncContent) {
          try {
            mergeRemoteState(JSON.parse(remoteSyncContent));
          } catch {
            // ignore malformed remote
          }
        }
        const remoteCoachContent = gist?.files?.["coach-feed.json"]?.content;
        if (remoteCoachContent) {
          try {
            const parsedFeed = JSON.parse(remoteCoachContent);
            if (parsedFeed?.coachNote) liveCoachNote = parsedFeed.coachNote;
          } catch {
            // ignore
          }
        }

        // Push merged canonical state
        const payload = {
          version: "2.0.0",
          studentLabel: "Rosy (NyayaPath Judiciary)",
          lastSyncedAt: new Date().toISOString(),
          stats: computeSummaryStats(),
          state,
        };
        const patchRes = await fetch(`https://api.github.com/gists/${cloud.gistId.trim()}`, {
          method: "PATCH",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify({
            files: {
              "rosy-live-sync.json": { content: JSON.stringify(payload, null, 2) },
            },
          }),
        });
        if (!patchRes.ok) throw new Error(`Cloud push failed (HTTP ${patchRes.status})`);
      }

      // 2. Optional Supabase Realtime Postgres mirror (if configured in NP-PAIR-)
      if (cloud.sbUrl && cloud.sbKey) {
        const baseUrl = cloud.sbUrl.replace(/\/+$/, "");
        const sbHeaders = {
          apikey: cloud.sbKey,
          Authorization: "Bearer " + cloud.sbKey,
          "Content-Type": "application/json",
          Prefer: "resolution=merge-duplicates",
        };
        if (cloud.sbSecret) sbHeaders["x-nyaya-key"] = cloud.sbSecret;
        const stats = computeSummaryStats();
        await fetch(`${baseUrl}/rest/v1/nyayapath_student_state`, {
          method: "POST",
          headers: sbHeaders,
          body: JSON.stringify({
            student_id: "rosy-jpsc",
            updated_at: new Date().toISOString(),
            last_device: prefs.deviceLabel || detectDeviceLabel(),
            streak_count: state.streak?.count || 0,
            streak_last_date: state.streak?.lastDate || "",
            total_attempted: stats.totalAttempted,
            total_correct: stats.totalCorrect,
            accuracy_pct: stats.acc,
            state_json: state,
          }),
        });
      }

      cloud.lastSyncedAt = new Date().toISOString();
      localStorage.setItem(STORE_KEY, JSON.stringify(state));
      saveCloud();
      ui.syncStatus = "ok";
      ui.syncMessage = "Synced just now";
      updateSyncIndicators();
      if (!silent) showToast("Cloud synced across all devices");
      if (ui.tab === "progress") render();
      return true;
    } catch (err) {
      ui.syncStatus = "err";
      ui.syncMessage = err.message || "Sync offline";
      updateSyncIndicators();
      if (!silent) showToast("Sync paused: " + ui.syncMessage);
      return false;
    }
  }

  function decodePairingCode(raw) {
    const str = String(raw || "").trim();
    if (!str.startsWith("NP-PAIR-")) throw new Error("Pairing code must start with NP-PAIR-");
    let b64 = str.slice(8).replace(/-/g, "+").replace(/_/g, "/");
    while (b64.length % 4) b64 += "=";
    return JSON.parse(atob(b64));
  }

  function buildWhatsAppSyncCode() {
    const compact = {
      v: 2,
      ts: state.lastActiveAt || new Date().toISOString(),
      st: state.streak || { count: 0, lastDate: "" },
      a: Object.fromEntries(
        Object.entries(state.attempts || {}).map(([k, v]) => [
          k,
          [v.correct ? 1 : 0, v.selected, v.attemptsCount || 1, v.ts || ""],
        ])
      ),
      w: state.wrongIds || [],
      b: state.bookmarks || [],
      fm: state.flashMastered || [],
      mh: (state.mockHistory || []).map((m) => ({
        id: m.id,
        t: m.title,
        d: m.date,
        s: m.score,
        tot: m.total,
        p: m.pct,
        sec: m.durationSec,
        sub: m.subjectStats,
      })),
      md: state.mainsDrafts || {},
      db: state.doubts || [],
      lp: state.lessonProgress || {},
      fr: state.feedbackRatings || {},
      ds: state.dailyStats || {},
      dv: state.devices || {},
      ll: (state.lifetimeLog || []).slice(-100),
    };
    const bytes = new TextEncoder().encode(JSON.stringify(compact));
    let bin = "";
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return "RP2J-" + btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  /* ---------------------- Navigation & Chrome ---------------------- */
  function renderNavs() {
    const html = TABS.map(
      (t) =>
        `<button type="button" class="nav-btn ${ui.tab === t.id ? "active" : ""}" data-tab="${t.id}">
          ${t.icon}<span>${t.label}</span>
        </button>`
    ).join("");
    const side = document.getElementById("sideNav");
    const bot = document.getElementById("bottomNav");
    if (side) side.innerHTML = html;
    if (bot) bot.innerHTML = html;

    document.querySelectorAll("[data-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        ui.tab = btn.dataset.tab;
        renderNavs();
        render();
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    });
  }

  function updateChromeMetrics() {
    const stats = computeSummaryStats();
    const s1 = document.getElementById("sideStreak");
    const s2 = document.getElementById("sideCount");
    const mSub = document.getElementById("mobileSub");
    if (s1) s1.textContent = `${state.streak?.count || 0}d streak`;
    if (s2) s2.textContent = `${stats.totalAttempted} / ${stats.totalPracticeBank}`;
    if (mSub) mSub.textContent = `${stats.totalAttempted}/${stats.totalPracticeBank} · ${stats.acc}% acc`;
  }

  function updateSyncIndicators() {
    const paired = isCloudConfigured();
    const cls =
      ui.syncStatus === "syncing"
        ? "busy"
        : ui.syncStatus === "err"
          ? "err"
          : paired
            ? "ok"
            : "";
    const text =
      ui.syncStatus === "syncing"
        ? "Syncing..."
        : ui.syncStatus === "err"
          ? "Offline"
          : paired
            ? "Cloud Live"
            : "Local";

    ["sideSyncDot", "topSyncDot"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.className = "dot " + cls;
    });
    const sl = document.getElementById("sideSyncLabel");
    if (sl) sl.textContent = paired ? `${text} · ${prefs.deviceLabel}` : "Local Mode (Pair Cloud)";
    const tt = document.getElementById("topSyncText");
    if (tt) tt.textContent = text;
  }

  /* ---------------------- Study Pool Helpers ---------------------- */
  function buildToday20Queue() {
    const wrong = PRACTICE_QS.filter((q) => (state.wrongIds || []).includes(q.id));
    const unseen = PRACTICE_QS.filter((q) => !state.attempts[q.id]);
    const seen = PRACTICE_QS.filter((q) => state.attempts[q.id] && !(state.wrongIds || []).includes(q.id));
    const pick = [...wrong.slice(0, 6), ...unseen.slice(0, 14)];
    if (pick.length < 20) {
      for (const q of seen) {
        if (pick.length >= 20) break;
        if (!pick.some((x) => x.id === q.id)) pick.push(q);
      }
    }
    return pick.map((q) => q.id);
  }

  function getActiveStudyQuestions() {
    if (ui.studyMode === "today20") {
      if (!ui.todayQueue.length) ui.todayQueue = buildToday20Queue();
      const map = new Map(PRACTICE_QS.map((q) => [q.id, q]));
      return ui.todayQueue.map((id) => map.get(id)).filter(Boolean);
    }
    if (ui.studyMode === "mistakes") {
      return PRACTICE_QS.filter((q) => (state.wrongIds || []).includes(q.id));
    }
    if (ui.studyMode === "bookmarks") {
      return PRACTICE_QS.filter((q) => (state.bookmarks || []).includes(q.id));
    }
    let pool =
      ui.selectedDeck === "all"
        ? PRACTICE_QS
        : PRACTICE_QS.filter((q) => q.deck === ui.selectedDeck);
    if (ui.selectedSection !== "ALL") {
      pool = pool.filter((q) => (q.sectionGroup || q.subject) === ui.selectedSection);
    }
    return pool;
  }

  function getSectionGroupsForDeck(deckId) {
    const pool = deckId === "all" ? PRACTICE_QS : PRACTICE_QS.filter((q) => q.deck === deckId);
    const counts = new Map();
    for (const q of pool) {
      const g = q.sectionGroup || q.subject || "General";
      counts.set(g, (counts.get(g) || 0) + 1);
    }
    return [...counts.entries()];
  }

  function jumpToDeckPractice(deckId) {
    ui.tab = "study";
    ui.studyMode = "deck";
    ui.selectedDeck = deckId || "all";
    ui.selectedSection = "ALL";
    ui.qIndex = 0;
    renderNavs();
    render();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  /* ---------------------- TAB 1: STUDY VIEW ---------------------- */
  function renderStudy(container) {
    const stats = computeSummaryStats();
    const wrongCount = (state.wrongIds || []).length;
    const bmCount = (state.bookmarks || []).length;
    const pool = getActiveStudyQuestions();
    if (ui.qIndex >= pool.length) ui.qIndex = Math.max(0, pool.length - 1);
    const q = pool[ui.qIndex];
    const groups = getSectionGroupsForDeck(ui.selectedDeck);

    const coachSnippet = liveCoachNote
      ? `<div class="card quiet" style="padding:13px 16px;margin-bottom:14px">
           <div class="card-row">
             <div>
               <div class="eyebrow" style="margin-bottom:2px">Mentor Focus · Kolkata -> Ranchi</div>
               <div style="font-size:13.5px;font-weight:500">${esc(liveCoachNote.headline || "")}</div>
             </div>
             ${
               liveCoachNote.focusDeck
                 ? `<button type="button" class="pill-btn" id="jumpFocusDeck">Open Focus</button>`
                 : ""
             }
           </div>
         </div>`
      : "";

    let cardHtml = "";
    if (!q) {
      cardHtml = `
        <div class="card" style="text-align:center;padding:38px 20px">
          <h2>${ui.studyMode === "mistakes" ? "Mistakes Vault is Clean" : "No questions in this filter"}</h2>
          <p class="lead">${
            ui.studyMode === "mistakes"
              ? "Every previously missed rule has been resolved. Start Today's 20-Q Calm Session or browse a Bare Act section."
              : "Pick another Act or Section Group above to begin."
          }</p>
          <div class="mt-16">
            <button type="button" class="btn primary" id="resetFilterBtn">Start Today's 20-Q Session</button>
          </div>
        </div>`;
    } else {
      const att = state.attempts[q.id];
      const isBookmarked = (state.bookmarks || []).includes(q.id);
      const elim = ui.eliminated[q.id] || [];
      const rating = state.feedbackRatings?.[q.id]?.rating || "";
      const letters = ["A", "B", "C", "D"];

      const optsHtml = q.options
        .map((opt, idx) => {
          let cls = "opt-btn";
          if (!att && elim.includes(idx)) cls += " eliminated";
          if (att) {
            if (idx === q.answerIndex) cls += " correct";
            else if (idx === att.selected && !att.correct) cls += " wrong";
          }
          return `<button type="button" class="${cls}" data-opt="${idx}" ${att ? "disabled" : ""}>
            <span class="opt-letter">${letters[idx]}</span>
            <span>${esc(opt)}</span>
          </button>`;
        })
        .join("");

      const explainHtml = att
        ? `<div class="explain-box">
             <div class="explain-verdict ${att.correct ? "ok" : "err"}">
               <span>${att.correct ? "Correct — Well Reasoned" : `Answer: (${letters[q.answerIndex]})`}</span>
               <span class="muted small">${esc(q.oldLawRef)} → ${esc(q.newLawRef)}</span>
             </div>
             <p class="explain-body">${esc(q.explanation)}</p>
             <div class="hook-line"><strong>Memory Anchor:</strong> ${esc(q.memoryHook)}</div>
             <div class="rate-row">
               <span class="rate-label">Sync feedback to Mentor:</span>
               <div class="rate-btns">
                 <button type="button" class="rate-btn ${rating === "easy" ? "active-easy" : ""}" data-rate="easy">Easy</button>
                 <button type="button" class="rate-btn ${rating === "good" ? "active-good" : ""}" data-rate="good">Good</button>
                 <button type="button" class="rate-btn ${rating === "confusing" ? "active-confusing" : ""}" data-rate="confusing">Confusing</button>
               </div>
             </div>
           </div>`
        : "";

      const doubtBox =
        ui.showDoubtFor === q.id
          ? `<div class="card quiet mt-12" style="margin-bottom:0;padding:14px">
               <div class="small" style="font-weight:600;margin-bottom:6px">Send Question Doubt to Kolkata Mentor</div>
               <textarea class="clean-textarea" id="doubtText" rows="2" placeholder="What part of ${esc(q.newLawRef)} feels unclear?"></textarea>
               <div class="gap-row mt-8">
                 <button type="button" class="btn primary" id="saveDoubtBtn">Log Doubt</button>
                 <button type="button" class="ghost-btn" id="cancelDoubtBtn">Cancel</button>
               </div>
             </div>`
          : "";

      cardHtml = `
        <article class="mcq-card">
          <div class="mcq-top">
            <div class="mcq-meta">
              <span class="meta-tag accent">${esc(q.subject)}</span>
              <span class="meta-tag">${esc(q.sectionGroup || q.topic)}</span>
              <span>${ui.qIndex + 1} of ${pool.length}</span>
            </div>
            <button type="button" class="pill-btn ${isBookmarked ? "active" : ""}" id="bmBtn" title="Bookmark (B)">
              ${isBookmarked ? "Saved" : "Save"}
            </button>
          </div>

          <p class="mcq-stem">${esc(q.question)}</p>

          <div class="options-stack">${optsHtml}</div>
          ${explainHtml}
          ${doubtBox}

          <div class="mcq-actions">
            <div class="mcq-actions-left">
              ${
                !att
                  ? `<button type="button" class="ghost-btn" id="elimBtn" ${elim.length ? "disabled" : ""}>50-50 Hint</button>`
                  : `<button type="button" class="ghost-btn" id="retryBtn">Retry</button>`
              }
              <button type="button" class="ghost-btn" id="doubtToggleBtn">Ask Mentor</button>
            </div>
            <div class="mcq-actions-right">
              <button type="button" class="ghost-btn" id="prevQBtn" ${ui.qIndex === 0 ? "disabled" : ""}>Previous</button>
              <button type="button" class="btn primary" id="nextQBtn" ${ui.qIndex >= pool.length - 1 ? "disabled" : ""}>Next</button>
            </div>
          </div>
        </article>`;
    }

    container.innerHTML = `
      <div class="page-head">
        <div>
          <div class="eyebrow">Jharkhand Civil Judge (Jr. Div.) · Public-Domain Bank</div>
          <h1>Calm Section-Wise Practice</h1>
        </div>
        <div class="muted small">${stats.totalAttempted}/${stats.totalPracticeBank} studied · ${stats.acc}% accuracy</div>
      </div>

      ${coachSnippet}

      <div class="quick-strip">
        <button type="button" class="quick-tile ${ui.studyMode === "today20" ? "active" : ""}" id="modeToday20">
          <div class="qt-title">Today's 20-Q Session</div>
          <div class="qt-sub">Calm daily mix · Zero burnout</div>
        </button>
        <button type="button" class="quick-tile ${ui.studyMode === "mistakes" ? "active" : ""}" id="modeMistakes">
          <div class="qt-title">Mistakes Vault (${wrongCount})</div>
          <div class="qt-sub">Turn weak spots into easy marks</div>
        </button>
        <button type="button" class="quick-tile ${ui.studyMode === "bookmarks" ? "active" : ""}" id="modeBookmarks">
          <div class="qt-title">Saved Questions (${bmCount})</div>
          <div class="qt-sub">Personal high-yield revision list</div>
        </button>
      </div>

      <div class="chip-rail" id="deckRail">
        ${DECKS.map(
          (d) =>
            `<button type="button" class="pill-btn ${ui.studyMode === "deck" && ui.selectedDeck === d.id ? "active" : ""}" data-deck="${d.id}">${esc(d.label)}</button>`
        ).join("")}
      </div>

      ${
        ui.studyMode === "deck"
          ? `<div class="select-bar">
               <select class="clean-select" id="sectionSelect" aria-label="Filter by Bare Act section group">
                 <option value="ALL">All Section Groups (${
                   ui.selectedDeck === "all"
                     ? PRACTICE_QS.length
                     : PRACTICE_QS.filter((x) => x.deck === ui.selectedDeck).length
                 } Qs)</option>
                 ${groups
                   .map(
                     ([g, cnt]) =>
                       `<option value="${esc(g)}" ${ui.selectedSection === g ? "selected" : ""}>${esc(g)} (${cnt} Qs)</option>`
                   )
                   .join("")}
               </select>
             </div>`
          : ""
      }

      ${cardHtml}
    `;

    // Bindings
    const jumpFocus = document.getElementById("jumpFocusDeck");
    if (jumpFocus) jumpFocus.addEventListener("click", () => jumpToDeckPractice(liveCoachNote.focusDeck));

    document.getElementById("modeToday20")?.addEventListener("click", () => {
      ui.studyMode = "today20";
      ui.todayQueue = buildToday20Queue();
      ui.qIndex = 0;
      render();
    });
    document.getElementById("modeMistakes")?.addEventListener("click", () => {
      ui.studyMode = "mistakes";
      ui.qIndex = 0;
      render();
    });
    document.getElementById("modeBookmarks")?.addEventListener("click", () => {
      ui.studyMode = "bookmarks";
      ui.qIndex = 0;
      render();
    });
    document.getElementById("resetFilterBtn")?.addEventListener("click", () => {
      ui.studyMode = "today20";
      ui.todayQueue = buildToday20Queue();
      ui.qIndex = 0;
      render();
    });

    document.querySelectorAll("[data-deck]").forEach((btn) => {
      btn.addEventListener("click", () => {
        ui.studyMode = "deck";
        ui.selectedDeck = btn.dataset.deck;
        ui.selectedSection = "ALL";
        ui.qIndex = 0;
        render();
      });
    });

    document.getElementById("sectionSelect")?.addEventListener("change", (e) => {
      ui.selectedSection = e.target.value;
      ui.qIndex = 0;
      render();
    });

    if (q) {
      document.querySelectorAll("[data-opt]").forEach((btn) => {
        btn.addEventListener("click", () => answerPracticeQuestion(q, Number(btn.dataset.opt)));
      });
      document.getElementById("bmBtn")?.addEventListener("click", () => toggleBookmark(q.id));
      document.getElementById("elimBtn")?.addEventListener("click", () => apply5050(q));
      document.getElementById("retryBtn")?.addEventListener("click", () => {
        delete state.attempts[q.id];
        delete ui.eliminated[q.id];
        saveState(false);
        render();
      });
      document.getElementById("doubtToggleBtn")?.addEventListener("click", () => {
        ui.showDoubtFor = ui.showDoubtFor === q.id ? null : q.id;
        render();
      });
      document.getElementById("cancelDoubtBtn")?.addEventListener("click", () => {
        ui.showDoubtFor = null;
        render();
      });
      document.getElementById("saveDoubtBtn")?.addEventListener("click", () => {
        const note = (document.getElementById("doubtText")?.value || "").trim();
        if (!note) return showToast("Write a brief note first");
        state.doubts = state.doubts || [];
        state.doubts.push({
          id: "D_" + Date.now(),
          qid: q.id,
          topic: q.topic,
          date: todayStr(),
          note,
          resolved: false,
        });
        logLifetimeEvent("doubt_logged", q.id, note.slice(0, 80));
        ui.showDoubtFor = null;
        saveState(true);
        showToast("Doubt logged for Kolkata Mentor");
        render();
      });
      document.querySelectorAll("[data-rate]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const r = btn.dataset.rate;
          state.feedbackRatings = state.feedbackRatings || {};
          state.feedbackRatings[q.id] = {
            rating: r,
            topic: q.topic,
            subject: q.subject,
            ts: new Date().toISOString(),
          };
          logLifetimeEvent("feedback_rating", q.id, `${r} (${q.topic})`);
          saveState(true);
          showToast(
            r === "confusing"
              ? "Marked Confusing — Mentor will simplify this rule"
              : "Feedback recorded"
          );
          render();
        });
      });
      document.getElementById("prevQBtn")?.addEventListener("click", () => {
        if (ui.qIndex > 0) {
          ui.qIndex--;
          ui.showDoubtFor = null;
          render();
        }
      });
      document.getElementById("nextQBtn")?.addEventListener("click", () => {
        if (ui.qIndex < pool.length - 1) {
          ui.qIndex++;
          ui.showDoubtFor = null;
          render();
        }
      });
    }
  }

  function answerPracticeQuestion(q, optIdx) {
    if (state.attempts[q.id]) return;
    const correct = optIdx === q.answerIndex;
    const now = new Date().toISOString();
    const prev = state.attempts[q.id];
    state.attempts[q.id] = {
      correct,
      selected: optIdx,
      attemptsCount: (prev?.attemptsCount || 0) + 1,
      ts: now,
    };
    state.wrongIds = state.wrongIds || [];
    if (!correct && !state.wrongIds.includes(q.id)) {
      state.wrongIds.push(q.id);
    } else if (correct) {
      state.wrongIds = state.wrongIds.filter((id) => id !== q.id);
    }
    const td = todayStr();
    state.dailyStats = state.dailyStats || {};
    state.dailyStats[td] = state.dailyStats[td] || { attempted: 0, correct: 0, mins: 0 };
    state.dailyStats[td].attempted += 1;
    if (correct) state.dailyStats[td].correct += 1;
    touchStreak();
    logLifetimeEvent("mcq_attempt", q.id, `${correct ? "correct" : "wrong"} · ${q.deck}`);
    saveState(true);
    render();
  }

  function toggleBookmark(qid) {
    state.bookmarks = state.bookmarks || [];
    if (state.bookmarks.includes(qid)) {
      state.bookmarks = state.bookmarks.filter((id) => id !== qid);
      showToast("Removed from Saved");
    } else {
      state.bookmarks.push(qid);
      showToast("Saved for revision");
    }
    saveState(true);
    render();
  }

  function apply5050(q) {
    const wrongs = [0, 1, 2, 3].filter((i) => i !== q.answerIndex);
    // Deterministic subtle shuffle based on id
    const seed = q.id.charCodeAt(q.id.length - 1) % wrongs.length;
    const drop = [wrongs[seed], wrongs[(seed + 1) % wrongs.length]];
    ui.eliminated[q.id] = drop;
    render();
  }

  /* ---------------------- TAB 2: LESSONS VIEW ---------------------- */
  function renderLessons(container) {
    const studio = AIDS.visualStudio || {};
    const roadmap = AIDS.compendiumRoadmap || {};
    const subTabs = [
      { id: "studio", label: "Visuals & Video" },
      { id: "bridge", label: "Law Bridge (60)" },
      { id: "flashcards", label: "Flashcards (60)" },
      { id: "mains", label: "Mains IRAC (12)" },
      { id: "blueprint", label: "10K & PYQs" },
    ];

    let inner = "";
    if (ui.lessonsSub === "studio") {
      const vid = studio.pilotVideo;
      const vidPct = state.lessonProgress?.[vid?.id]?.pct || 0;
      const boards = studio.visualBoards || [];
      const cur20 = studio.curriculum20 || [];

      inner = `
        ${
          vid
            ? `<section class="card">
                 <div class="card-row">
                   <div>
                     <div class="eyebrow">Narrated Visual Masterclass · ${esc(vid.act)}</div>
                     <h2>${esc(vid.title)}</h2>
                   </div>
                   <span class="meta-tag ${vidPct >= 80 ? "accent" : ""}">${vidPct >= 80 ? "Completed" : `${vidPct}% watched`}</span>
                 </div>
                 <div class="video-wrap">
                   <video id="pilotVideoEl" controls playsinline preload="metadata" poster="${esc(vid.poster)}" src="${esc(vid.src)}"></video>
                 </div>
                 <ul class="small" style="margin:0 0 12px;padding-left:18px;color:var(--ink-soft)">
                   ${(vid.keyTakeaways || []).map((t) => `<li style="margin-bottom:4px">${esc(t)}</li>`).join("")}
                 </ul>
                 <div class="gap-row">
                   <button type="button" class="btn primary" data-jump-deck="${esc(vid.practiceDeck)}">Practice BNSS MCQs</button>
                   <span class="muted small">${esc(vid.durationLabel)}</span>
                 </div>
               </section>`
            : ""
        }

        <div class="page-head mt-16" style="margin-bottom:8px">
          <div>
            <div class="eyebrow">Gemini Nano Banana 3 · Tap Any Map to Expand</div>
            <h2>High-Yield Visual Concept Boards (${boards.length} Live)</h2>
          </div>
        </div>
        <div class="visual-grid">
          ${boards
            .map((b) => {
              const viewed = state.lessonProgress?.[b.id]?.viewed;
              return `
                <article class="visual-card">
                  <img class="visual-thumb" src="${esc(b.image)}" alt="${esc(b.title)}" data-lightbox-id="${esc(b.id)}" loading="lazy" />
                  <div class="visual-info">
                    <div class="card-row">
                      <span class="meta-tag accent">${esc(b.act)}</span>
                      ${viewed ? '<span class="small" style="color:var(--ok)">Studied</span>' : ""}
                    </div>
                    <h3>${esc(b.title)}</h3>
                    <p>${esc(b.summary)}</p>
                    <div class="visual-foot">
                      <button type="button" class="ghost-btn small" data-lightbox-id="${esc(b.id)}">Expand Fullscreen</button>
                      <button type="button" class="pill-btn" data-jump-deck="${esc(b.practiceDeck)}">Practice Act</button>
                    </div>
                  </div>
                </article>`;
            })
            .join("")}
        </div>

        <section class="card mt-16">
          <div class="eyebrow">Google Flow 10,000 Credits Roadmap</div>
          <h2>20-Topic 80/20 Visual &amp; Video Curriculum</h2>
          <p class="lead" style="margin-bottom:12px">${esc(studio.creditPlanSummary || "")}</p>
          <div style="overflow-x:auto">
            <table class="clean-table">
              <thead><tr><th>#</th><th>Act</th><th>High-Yield Syllabus Topic</th><th>Status</th></tr></thead>
              <tbody>
                ${cur20
                  .map(
                    (c) => `<tr>
                      <td class="muted">${c.num}</td>
                      <td><strong>${esc(c.act)}</strong></td>
                      <td>${esc(c.topic)}</td>
                      <td><span class="meta-tag ${/Live|Ready/i.test(c.status) ? "accent" : ""}">${esc(c.status)}</span></td>
                    </tr>`
                  )
                  .join("")}
              </tbody>
            </table>
          </div>
        </section>
      `;
    } else if (ui.lessonsSub === "bridge") {
      const rows = (AIDS.lawBridge || []).filter((r) => {
        const okAct = ui.bridgeAct === "ALL" || r.act.includes(ui.bridgeAct);
        const q = ui.bridgeQuery.trim().toLowerCase();
        const okQ =
          !q ||
          `${r.act} ${r.topic} ${r.oldSec} ${r.newSec} ${r.keyChange}`.toLowerCase().includes(q);
        return okAct && okQ;
      });
      inner = `
        <section class="card">
          <h2>BNS / BNSS / BSA 2023 ↔ Old Criminal Laws</h2>
          <p class="lead" style="margin-bottom:12px">Instant lookup across 60 high-frequency section shifts tested in JPSC Civil Judge Prelims &amp; Mains.</p>
          <div class="select-bar">
            <input type="search" class="clean-input" id="bridgeSearch" style="flex:1;min-width:200px" value="${esc(ui.bridgeQuery)}" placeholder="Search e.g. 438, Zero FIR, murder, 65B, snatching..." />
            <div class="seg-control">
              ${["ALL", "BNS", "BNSS", "BSA"]
                .map(
                  (a) =>
                    `<button type="button" class="${ui.bridgeAct === a ? "active" : ""}" data-bridge-act="${a}">${a}</button>`
                )
                .join("")}
            </div>
          </div>
          <div style="overflow-x:auto">
            <table class="clean-table">
              <thead><tr><th>Topic</th><th>Old Law</th><th>New 2023</th><th>Exam Trap / Shift</th></tr></thead>
              <tbody>
                ${rows
                  .map(
                    (r) => `<tr>
                      <td><strong>${esc(r.topic)}</strong><div class="muted small">${esc(r.act)}</div></td>
                      <td class="mono">${esc(r.oldSec)}</td>
                      <td class="mono" style="color:var(--accent);font-weight:600">${esc(r.newSec)}</td>
                      <td class="small">${esc(r.keyChange)}</td>
                    </tr>`
                  )
                  .join("")}
              </tbody>
            </table>
          </div>
        </section>`;
    } else if (ui.lessonsSub === "flashcards") {
      const cards = AIDS.flashcards || [];
      if (ui.flashIdx >= cards.length) ui.flashIdx = 0;
      const fc = cards[ui.flashIdx];
      const mastered = (state.flashMastered || []).includes(fc?.id);
      inner = fc
        ? `<section class="card">
             <div class="card-row">
               <span class="meta-tag accent">${esc(fc.category)}</span>
               <span class="muted small">Card ${ui.flashIdx + 1} of ${cards.length} · ${(state.flashMastered || []).length} mastered</span>
             </div>
             <div class="flashcard" id="flashCardBox">
               <div class="eyebrow">${ui.flashFlipped ? "Answer & Statutory Rule" : "Tap Card to Reveal"}</div>
               <div style="font-size:19px;font-weight:500;max-width:560px;line-height:1.5">
                 ${esc(ui.flashFlipped ? fc.back : fc.front)}
               </div>
             </div>
             <div class="card-row">
               <button type="button" class="ghost-btn" id="fcPrev" ${ui.flashIdx === 0 ? "disabled" : ""}>Previous</button>
               <button type="button" class="pill-btn ${mastered ? "active" : ""}" id="fcMaster">
                 ${mastered ? "Mastered ✓" : "Mark Mastered"}
               </button>
               <button type="button" class="btn primary" id="fcNext" ${ui.flashIdx >= cards.length - 1 ? "disabled" : ""}>Next</button>
             </div>
           </section>`
        : "";
    } else if (ui.lessonsSub === "mains") {
      const prompts = AIDS.mainsTrainer || [];
      inner = prompts
        .map((m) => {
          const draft = state.mainsDrafts?.[m.id] || "";
          return `
            <section class="card">
              <div class="card-row">
                <span class="meta-tag accent">${esc(m.paper)}</span>
                <span class="muted small">${m.marks} Marks</span>
              </div>
              <h3 class="mt-8">${esc(m.prompt)}</h3>
              <ul class="small" style="margin:8px 0 12px;padding-left:18px;color:var(--ink-soft)">
                ${(m.iracOutline || []).map((pt) => `<li style="margin-bottom:3px">${esc(pt)}</li>`).join("")}
              </ul>
              <textarea class="clean-textarea" rows="3" data-mains-id="${esc(m.id)}" placeholder="Write your crisp IRAC bullet draft (auto-saved & cloud synced)...">${esc(draft)}</textarea>
            </section>`;
        })
        .join("");
    } else if (ui.lessonsSub === "blueprint") {
      const arch = AIDS.officialArchive;
      inner = `
        <section class="card">
          <div class="eyebrow">100% Public-Domain Architecture</div>
          <h2>10,000-Question Section-Wise Compendium Blueprint</h2>
          <p class="lead" style="margin-bottom:12px">${esc(roadmap.publicDomainGuarantee || "")}</p>
          <div style="overflow-x:auto">
            <table class="clean-table">
              <thead><tr><th>Volume</th><th>Act / Syllabus Scope</th><th>10K Target</th><th>Live Today</th></tr></thead>
              <tbody>
                ${(roadmap.volumes || [])
                  .map(
                    (v) => `<tr>
                      <td><strong>${esc(v.vol)}</strong></td>
                      <td>${esc(v.act)}</td>
                      <td>${v.target.toLocaleString()}</td>
                      <td><button type="button" class="pill-btn" data-jump-deck="${esc(v.deck)}">${v.live} Qs →</button></td>
                    </tr>`
                  )
                  .join("")}
              </tbody>
            </table>
          </div>
        </section>

        ${
          arch
            ? `<section class="card">
                 <div class="eyebrow">Verified Official JPSC Papers (2012–2025)</div>
                 <h2>${arch.summary.verifiedPdfs} Official PDFs (${arch.summary.totalPages} Pages)</h2>
                 <p class="lead" style="margin-bottom:12px">Official JPSC Civil Judge Prelims, Mains &amp; APP archives verified from jpsc.gov.in.</p>
                 <div style="max-height:360px;overflow-y:auto">
                   ${(arch.files || [])
                     .slice(0, 30)
                     .map(
                       (f) => `<div class="list-item">
                         <div>
                           <div class="small" style="font-weight:500">${esc(f.examName)}</div>
                           <div class="muted" style="font-size:12px">${esc(f.yearLabel)} · ${esc(f.subjectFile)} · ${f.pages} pp</div>
                         </div>
                         <a class="pill-btn" href="${esc(f.jpscUrl)}" target="_blank" rel="noopener">Official PDF</a>
                       </div>`
                     )
                     .join("")}
                 </div>
               </section>`
            : ""
        }
      `;
    }

    container.innerHTML = `
      <div class="page-head">
        <div>
          <div class="eyebrow">Visual Studio &amp; Structured Aids</div>
          <h1>Judiciary Lessons</h1>
        </div>
        <div class="seg-control">
          ${subTabs
            .map(
              (s) =>
                `<button type="button" class="${ui.lessonsSub === s.id ? "active" : ""}" data-lsub="${s.id}">${esc(s.label)}</button>`
            )
            .join("")}
        </div>
      </div>
      ${inner}
    `;

    // Bindings
    document.querySelectorAll("[data-lsub]").forEach((btn) => {
      btn.addEventListener("click", () => {
        ui.lessonsSub = btn.dataset.lsub;
        render();
      });
    });
    document.querySelectorAll("[data-jump-deck]").forEach((btn) => {
      btn.addEventListener("click", () => jumpToDeckPractice(btn.dataset.jumpDeck));
    });
    document.querySelectorAll("[data-lightbox-id]").forEach((el) => {
      el.addEventListener("click", () => openVisualLightbox(el.dataset.lightboxId));
    });

    // Video progress telemetry
    const vidEl = document.getElementById("pilotVideoEl");
    if (vidEl && studio.pilotVideo) {
      const vidId = studio.pilotVideo.id;
      let lastSavedPct = state.lessonProgress?.[vidId]?.pct || 0;
      vidEl.addEventListener("timeupdate", () => {
        if (!vidEl.duration) return;
        const pct = Math.min(100, Math.round((vidEl.currentTime / vidEl.duration) * 100));
        if (pct >= lastSavedPct + 20 || (pct >= 85 && lastSavedPct < 85)) {
          lastSavedPct = pct;
          state.lessonProgress = state.lessonProgress || {};
          state.lessonProgress[vidId] = {
            viewed: pct >= 80,
            pct,
            ts: new Date().toISOString(),
          };
          touchStreak();
          logLifetimeEvent("video_progress", vidId, `${pct}% watched`);
          saveState(true);
        }
      });
      vidEl.addEventListener("ended", () => {
        state.lessonProgress = state.lessonProgress || {};
        state.lessonProgress[vidId] = { viewed: true, pct: 100, ts: new Date().toISOString() };
        touchStreak();
        logLifetimeEvent("video_progress", vidId, "100% completed");
        saveState(true);
        showToast("Video Lesson completed & synced");
      });
    }

    // Bridge bindings
    const bs = document.getElementById("bridgeSearch");
    if (bs) {
      bs.addEventListener("input", (e) => {
        ui.bridgeQuery = e.target.value;
        render();
        const next = document.getElementById("bridgeSearch");
        if (next) {
          next.focus();
          next.setSelectionRange(next.value.length, next.value.length);
        }
      });
    }
    document.querySelectorAll("[data-bridge-act]").forEach((btn) => {
      btn.addEventListener("click", () => {
        ui.bridgeAct = btn.dataset.bridgeAct;
        render();
      });
    });

    // Flashcards bindings
    document.getElementById("flashCardBox")?.addEventListener("click", () => {
      ui.flashFlipped = !ui.flashFlipped;
      render();
    });
    document.getElementById("fcPrev")?.addEventListener("click", () => {
      if (ui.flashIdx > 0) {
        ui.flashIdx--;
        ui.flashFlipped = false;
        render();
      }
    });
    document.getElementById("fcNext")?.addEventListener("click", () => {
      ui.flashIdx++;
      ui.flashFlipped = false;
      render();
    });
    document.getElementById("fcMaster")?.addEventListener("click", () => {
      const fc = (AIDS.flashcards || [])[ui.flashIdx];
      if (!fc) return;
      state.flashMastered = state.flashMastered || [];
      if (state.flashMastered.includes(fc.id)) {
        state.flashMastered = state.flashMastered.filter((x) => x !== fc.id);
      } else {
        state.flashMastered.push(fc.id);
        touchStreak();
        logLifetimeEvent("flashcard_mastered", fc.id, fc.category);
      }
      saveState(true);
      render();
    });

    // Mains drafts auto-save
    document.querySelectorAll("[data-mains-id]").forEach((ta) => {
      ta.addEventListener("change", () => {
        state.mainsDrafts = state.mainsDrafts || {};
        state.mainsDrafts[ta.dataset.mainsId] = ta.value;
        logLifetimeEvent("mains_draft", ta.dataset.mainsId, `${ta.value.length} chars`);
        saveState(true);
        showToast("Mains draft saved");
      });
    });
  }

  function openVisualLightbox(boardId) {
    const board = (AIDS.visualStudio?.visualBoards || []).find((b) => b.id === boardId);
    if (!board) return;
    document.getElementById("lightboxTitle").textContent = board.title;
    document.getElementById("lightboxImg").src = board.image;
    document.getElementById("lightboxCaption").textContent = board.subtitle || board.summary;
    const pBtn = document.getElementById("lightboxPracticeBtn");
    pBtn.onclick = () => {
      document.getElementById("lightbox").hidden = true;
      jumpToDeckPractice(board.practiceDeck);
    };
    document.getElementById("lightbox").hidden = false;

    state.lessonProgress = state.lessonProgress || {};
    state.lessonProgress[board.id] = { viewed: true, pct: 100, ts: new Date().toISOString() };
    touchStreak();
    logLifetimeEvent("lesson_view", board.id, board.title);
    saveState(true);
  }

  /* ---------------------- TAB 3: MOCKS VIEW ---------------------- */
  function startMock(id, title, qs, durationSec) {
    if (ui.activeMock?.timer) clearInterval(ui.activeMock.timer);
    ui.mockReview = null;
    ui.activeMock = {
      id,
      title,
      qs,
      answers: {},
      idx: 0,
      startedAt: Date.now(),
      durationSec,
      remainingSec: durationSec,
      showOmr: false,
      timer: setInterval(() => {
        if (!ui.activeMock) return;
        ui.activeMock.remainingSec -= 1;
        const el = document.getElementById("mockTimerDisp");
        if (el) el.textContent = fmtClock(ui.activeMock.remainingSec);
        if (ui.activeMock.remainingSec <= 0) submitActiveMock();
      }, 1000),
    };
    render();
  }

  function fmtClock(sec) {
    const s = Math.max(0, sec);
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
  }

  function submitActiveMock() {
    const m = ui.activeMock;
    if (!m) return;
    clearInterval(m.timer);
    let score = 0;
    const subjectStats = {};
    for (const q of m.qs) {
      const sel = m.answers[q.id];
      const ok = sel === q.answerIndex;
      if (ok) score++;
      const sub = q.subject || "General";
      subjectStats[sub] = subjectStats[sub] || { correct: 0, total: 0 };
      subjectStats[sub].total += 1;
      if (ok) subjectStats[sub].correct += 1;
    }
    const total = m.qs.length;
    const pct = total ? Math.round((score / total) * 100) : 0;
    const rec = {
      id: `${m.id}_${Date.now()}`,
      title: m.title,
      date: new Date().toISOString(),
      score,
      total,
      pct,
      durationSec: Math.round((Date.now() - m.startedAt) / 1000),
      subjectStats,
    };
    state.mockHistory = state.mockHistory || [];
    state.mockHistory.push(rec);
    touchStreak();
    logLifetimeEvent("mock_complete", m.id, `${score}/${total} (${pct}%)`);
    saveState(true);
    ui.mockReview = { rec, qs: m.qs, answers: m.answers };
    ui.activeMock = null;
    render();
    showToast(`Mock scored: ${score}/${total} (${pct}%)`);
  }

  function renderMocks(container) {
    if (ui.activeMock) {
      const m = ui.activeMock;
      const q = m.qs[m.idx];
      const answered = Object.keys(m.answers).length;
      const letters = ["A", "B", "C", "D"];
      container.innerHTML = `
        <div class="page-head">
          <div>
            <div class="eyebrow">${esc(m.title)} · Zero Negative Marking</div>
            <h1>Question ${m.idx + 1} of ${m.qs.length}</h1>
          </div>
          <div class="gap-row">
            <span class="meta-tag accent mono" id="mockTimerDisp">${fmtClock(m.remainingSec)}</span>
            <button type="button" class="pill-btn" id="toggleOmrBtn">${m.showOmr ? "Hide Grid" : `OMR (${answered}/${m.qs.length})`}</button>
            <button type="button" class="btn primary" id="finishMockBtn">Submit</button>
          </div>
        </div>

        ${
          m.showOmr
            ? `<div class="card">
                 <div class="small muted">Attempt every question — JPSC Prelims has zero negative marking.</div>
                 <div class="omr-grid">
                   ${m.qs
                     .map(
                       (item, i) =>
                         `<button type="button" class="omr-cell ${m.answers[item.id] !== undefined ? "answered" : ""} ${i === m.idx ? "current" : ""}" data-omr="${i}">${i + 1}</button>`
                     )
                     .join("")}
                 </div>
               </div>`
            : ""
        }

        <article class="mcq-card">
          <div class="mcq-top">
            <div class="mcq-meta">
              <span class="meta-tag accent">${esc(q.subject)}</span>
              <span class="meta-tag">${esc(q.topic)}</span>
            </div>
          </div>
          <p class="mcq-stem">${esc(q.question)}</p>
          <div class="options-stack">
            ${q.options
              .map(
                (opt, i) =>
                  `<button type="button" class="opt-btn ${m.answers[q.id] === i ? "selected-mock" : ""}" data-mopt="${i}">
                     <span class="opt-letter">${letters[i]}</span>
                     <span>${esc(opt)}</span>
                   </button>`
              )
              .join("")}
          </div>
          <div class="mcq-actions">
            <button type="button" class="ghost-btn" id="mPrevBtn" ${m.idx === 0 ? "disabled" : ""}>Previous</button>
            <button type="button" class="btn primary" id="mNextBtn">${m.idx >= m.qs.length - 1 ? "Review & Submit" : "Next"}</button>
          </div>
        </article>
      `;

      document.querySelectorAll("[data-mopt]").forEach((btn) => {
        btn.addEventListener("click", () => {
          m.answers[q.id] = Number(btn.dataset.mopt);
          render();
        });
      });
      document.getElementById("toggleOmrBtn")?.addEventListener("click", () => {
        m.showOmr = !m.showOmr;
        render();
      });
      document.querySelectorAll("[data-omr]").forEach((btn) => {
        btn.addEventListener("click", () => {
          m.idx = Number(btn.dataset.omr);
          render();
        });
      });
      document.getElementById("mPrevBtn")?.addEventListener("click", () => {
        if (m.idx > 0) {
          m.idx--;
          render();
        }
      });
      document.getElementById("mNextBtn")?.addEventListener("click", () => {
        if (m.idx < m.qs.length - 1) {
          m.idx++;
          render();
        } else {
          submitActiveMock();
        }
      });
      document.getElementById("finishMockBtn")?.addEventListener("click", () => {
        const unanswered = m.qs.length - Object.keys(m.answers).length;
        if (unanswered > 0 && !confirm(`You have ${unanswered} unanswered question(s). Remember JPSC has ZERO negative marking! Submit anyway?`)) {
          return;
        }
        submitActiveMock();
      });
      return;
    }

    if (ui.mockReview) {
      const { rec, qs, answers } = ui.mockReview;
      const letters = ["A", "B", "C", "D"];
      container.innerHTML = `
        <div class="page-head">
          <div>
            <div class="eyebrow">Mock Result &amp; Explanation Review</div>
            <h1>${rec.score} / ${rec.total} (${rec.pct}%)</h1>
          </div>
          <button type="button" class="ghost-btn" id="closeReviewBtn">Back to Mocks</button>
        </div>

        <section class="card">
          <h2>Subject-Wise Accuracy</h2>
          ${Object.entries(rec.subjectStats || {})
            .map(([sub, v]) => {
              const p = v.total ? Math.round((v.correct / v.total) * 100) : 0;
              return `<div class="bar-row">
                <div class="bar-head"><span>${esc(sub)}</span><span>${v.correct}/${v.total} (${p}%)</span></div>
                <div class="bar-track"><div class="bar-fill" style="width:${p}%"></div></div>
              </div>`;
            })
            .join("")}
        </section>

        ${qs
          .map((q, i) => {
            const sel = answers[q.id];
            const ok = sel === q.answerIndex;
            return `<section class="card">
              <div class="card-row">
                <span class="meta-tag ${ok ? "" : "accent"}">Q${i + 1} · ${ok ? "Correct" : "Review"}</span>
                <span class="muted small">${esc(q.oldLawRef)} → ${esc(q.newLawRef)}</span>
              </div>
              <p style="font-weight:500;margin:8px 0">${esc(q.question)}</p>
              <div class="small" style="color:${ok ? "var(--ok)" : "var(--err)"}">
                Your pick: ${sel !== undefined ? `(${letters[sel]}) ${esc(q.options[sel])}` : "Unanswered"} · Correct: (${letters[q.answerIndex]}) ${esc(q.options[q.answerIndex])}
              </div>
              <p class="small muted mt-8" style="margin-bottom:0">${esc(q.explanation)}</p>
            </section>`;
          })
          .join("")}
      `;
      document.getElementById("closeReviewBtn")?.addEventListener("click", () => {
        ui.mockReview = null;
        render();
      });
      return;
    }

    const hist = (state.mockHistory || []).slice().reverse();
    container.innerHTML = `
      <div class="page-head">
        <div>
          <div class="eyebrow">JPSC Civil Judge Prelims Format</div>
          <h1>Timed Mock Simulators</h1>
        </div>
        <span class="meta-tag accent">Zero Negative Marking · Calm Target: 68–75%</span>
      </div>

      <section class="card">
        <div class="card-row">
          <div>
            <h3>Mock Test 1 — Foundation Confidence Builder</h3>
            <p class="lead">50 exclusive Prelims questions · 60 minutes · Core Bare Act fundamentals.</p>
          </div>
          <button type="button" class="btn primary" id="startM1">Begin Mock 1</button>
        </div>
      </section>

      <section class="card">
        <div class="card-row">
          <div>
            <h3>Mock Test 2 — 10-Year JPSC Pattern &amp; New Sanhitas</h3>
            <p class="lead">50 exclusive Prelims questions · 60 minutes · BNS/BNSS/BSA transitions &amp; traps.</p>
          </div>
          <button type="button" class="btn primary" id="startM2">Begin Mock 2</button>
        </div>
      </section>

      <section class="card">
        <div class="card-row">
          <div>
            <h3>Full JPSC Civil Judge Prelims Simulator</h3>
            <p class="lead">100 exclusive questions (Mock 1 + Mock 2 combined) · 120 minutes · Authentic exam stamina.</p>
          </div>
          <button type="button" class="ghost-btn" id="startFull">Begin 100-Q Exam</button>
        </div>
      </section>

      <section class="card">
        <h2>Past Mock Attempts (${hist.length})</h2>
        ${
          !hist.length
            ? '<p class="lead">Take your first calm 50-Q mock when ready — every result syncs to your lifetime record.</p>'
            : hist
                .map(
                  (h) => `<div class="list-item">
                    <div>
                      <div style="font-weight:500">${esc(h.title)}</div>
                      <div class="muted small">${String(h.date || "").slice(0, 10)} · ${Math.round((h.durationSec || 0) / 60)} min</div>
                    </div>
                    <span class="meta-tag accent">${h.score}/${h.total} (${h.pct}%)</span>
                  </div>`
                )
                .join("")
        }
      </section>
    `;

    document.getElementById("startM1")?.addEventListener("click", () => startMock("mock1", "Mock 1: Foundation", MOCK1_QS, 3600));
    document.getElementById("startM2")?.addEventListener("click", () => startMock("mock2", "Mock 2: JPSC Pattern", MOCK2_QS, 3600));
    document.getElementById("startFull")?.addEventListener("click", () => startMock("full100", "Full 100-Q JPSC Simulator", [...MOCK1_QS, ...MOCK2_QS], 7200));
  }

  /* ---------------------- TAB 4: PROGRESS & LIFETIME CLOUD SYNC ---------------------- */
  function renderProgress(container) {
    const stats = computeSummaryStats();
    const paired = isCloudConfigured();
    const devices = Object.entries(state.devices || {});
    const timeline = (state.lifetimeLog || []).slice(-18).reverse();
    const confusing = Object.entries(state.feedbackRatings || {}).filter(([, v]) => v?.rating === "confusing");

    container.innerHTML = `
      <div class="page-head">
        <div>
          <div class="eyebrow">Lifetime Learning Record · Ranchi ↔ Kolkata</div>
          <h1>Progress &amp; Cloud Sync</h1>
        </div>
        <button type="button" class="btn primary" id="syncNowBtn">${paired ? "Sync Now" : "Pair Cloud Below"}</button>
      </div>

      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-val">${stats.totalAttempted}<span class="muted" style="font-size:15px">/${stats.totalPracticeBank}</span></div>
          <div class="kpi-label">MCQs Practiced</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-val">${stats.acc}%</div>
          <div class="kpi-label">Accuracy</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-val">${state.streak?.count || 0}d</div>
          <div class="kpi-label">Study Streak</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-val">${stats.lifetimeEventsCount}</div>
          <div class="kpi-label">Lifetime Events</div>
        </div>
      </div>

      ${
        liveCoachNote
          ? `<section class="card">
               <div class="eyebrow">${esc(liveCoachNote.coachName || "Kolkata Judiciary Mentor")}</div>
               <h2>${esc(liveCoachNote.headline || "")}</h2>
               <p class="small" style="color:var(--ink-soft);margin:4px 0 0">${esc(liveCoachNote.message || "")}</p>
               ${
                 (liveCoachNote.doubtReplies || []).length
                   ? `<div class="mt-12">${liveCoachNote.doubtReplies
                       .map((r) => `<div class="hook-line mt-8"><strong>Reply (${esc(r.qid || "Doubt")}):</strong> ${esc(r.reply || "")}</div>`)
                       .join("")}</div>`
                   : ""
               }
             </section>`
          : ""
      }

      <section class="card">
        <div class="card-row" style="margin-bottom:8px">
          <h2>Act-Wise Mastery</h2>
          <span class="muted small">Tap any act to drill</span>
        </div>
        ${Object.entries(stats.byDeck)
          .map(
            ([id, v]) => `
            <div class="bar-row" style="cursor:pointer" data-jump-deck="${id}">
              <div class="bar-head">
                <span>${esc(v.label)}</span>
                <span class="muted">${v.attempted}/${v.total} · <strong style="color:var(--ink)">${v.pct}%</strong></span>
              </div>
              <div class="bar-track"><div class="bar-fill" style="width:${v.total ? Math.round((v.attempted / v.total) * 100) : 0}%"></div></div>
            </div>`
          )
          .join("")}
      </section>

      <section class="card">
        <div class="card-row">
          <div>
            <div class="eyebrow">Cross-City Internet Sync (Works Over Any Wi-Fi / 5G)</div>
            <h2>Connect Samsung S23, OnePlus Pad &amp; Mac Mini M1</h2>
          </div>
          <span class="meta-tag ${paired ? "accent" : ""}">${paired ? "Connected" : "Not Paired Yet"}</span>
        </div>
        <p class="lead" style="margin-bottom:14px">
          Paste the private <code>NP-PAIR-...</code> code from Vikas once on each device. Every click, mock score, video lesson, and feedback rating merges live across all 3 devices and reports automatically to Kolkata.
        </p>

        <div class="select-bar">
          <input type="text" class="clean-input" id="deviceLabelInput" value="${esc(prefs.deviceLabel)}" placeholder="Device name (e.g. Samsung S23, OnePlus Pad, Mac Mini M1)" style="max-width:260px" />
          <button type="button" class="ghost-btn" id="saveDevLabelBtn">Save Name</button>
        </div>

        <div class="select-bar">
          <input type="password" class="clean-input" id="pairCodeInput" placeholder="Paste NP-PAIR-... pairing code from WhatsApp" style="flex:1" />
          <button type="button" class="btn primary" id="applyPairBtn">Pair Device</button>
        </div>

        <details class="mt-8">
          <summary class="small muted" style="cursor:pointer">Manual Cloud Credentials &amp; WhatsApp SyncCode Backup</summary>
          <div class="mt-12" style="display:grid;gap:9px">
            <input type="text" class="clean-input" id="gistIdInput" value="${esc(cloud.gistId)}" placeholder="Private Gist ID" />
            <input type="password" class="clean-input" id="gistTokenInput" value="${esc(cloud.token)}" placeholder="Paste fine-grained gist token" />
            <div class="gap-row">
              <button type="button" class="ghost-btn" id="saveManualCloudBtn">Save Cloud Settings</button>
              <button type="button" class="ghost-btn" id="copySyncCodeBtn">Copy WhatsApp SyncCode</button>
              <button type="button" class="ghost-btn" id="exportJsonBtn">Export Lifetime JSON</button>
            </div>
          </div>
        </details>

        ${
          devices.length
            ? `<div class="mt-16">
                 <div class="sheet-label">Linked Devices Seen</div>
                 ${devices
                   .map(
                     ([, d]) =>
                       `<div class="list-item"><span class="small">${esc(d.label)}</span><span class="muted small">${String(d.lastSeen || "").slice(0, 16).replace("T", " ")}</span></div>`
                   )
                   .join("")}
               </div>`
            : ""
        }
      </section>

      <section class="card">
        <div class="card-row">
          <h2>Flagged 'Confusing' for Mentor (${confusing.length})</h2>
          <span class="muted small">Auto-reported to Kolkata</span>
        </div>
        ${
          !confusing.length
            ? '<p class="lead">Tap "Confusing" after any question to ask Vikas + AI Coach for a simpler visual explanation.</p>'
            : confusing
                .slice(0, 10)
                .map(
                  ([qid, v]) => `<div class="list-item">
                    <div>
                      <div class="small" style="font-weight:500">${esc(qid)} · ${esc(v.topic || "")}</div>
                      <div class="muted" style="font-size:12px">${esc(v.subject || "")}</div>
                    </div>
                    <span class="meta-tag">Queued</span>
                  </div>`
                )
                .join("")
        }
      </section>

      <section class="card">
        <h2>Lifetime Activity Timeline</h2>
        ${
          !timeline.length
            ? '<p class="lead">Your permanent study timeline starts recording from your very first tap.</p>'
            : timeline
                .map(
                  (ev) => `<div class="list-item">
                    <div>
                      <div class="small"><strong>${esc(ev.type.replace(/_/g, " "))}</strong> · ${esc(ev.ref || "")}</div>
                      <div class="muted" style="font-size:12px">${esc(ev.device || "")} · ${esc(ev.detail || "")}</div>
                    </div>
                    <span class="muted mono">${String(ev.ts || "").slice(5, 16).replace("T", " ")}</span>
                  </div>`
                )
                .join("")
        }
      </section>
    `;

    // Bindings
    document.getElementById("syncNowBtn")?.addEventListener("click", () => {
      if (isCloudConfigured()) runCloudSync(false);
      else document.getElementById("pairCodeInput")?.focus();
    });
    document.querySelectorAll("[data-jump-deck]").forEach((el) => {
      el.addEventListener("click", () => jumpToDeckPractice(el.dataset.jumpDeck));
    });
    document.getElementById("saveDevLabelBtn")?.addEventListener("click", () => {
      const val = (document.getElementById("deviceLabelInput")?.value || "").trim();
      if (!val) return;
      prefs.deviceLabel = val;
      savePrefs();
      saveState(true);
      updateSyncIndicators();
      showToast("Device named: " + val);
    });
    document.getElementById("applyPairBtn")?.addEventListener("click", async () => {
      const raw = document.getElementById("pairCodeInput")?.value || "";
      try {
        const parsed = decodePairingCode(raw);
        if (parsed.gistId) cloud.gistId = parsed.gistId;
        if (parsed.token) cloud.token = parsed.token;
        if (parsed.sbUrl) cloud.sbUrl = parsed.sbUrl;
        if (parsed.sbKey) cloud.sbKey = parsed.sbKey;
        if (parsed.sbSecret) cloud.sbSecret = parsed.sbSecret;
        saveCloud();
        showToast("Paired! Syncing with Kolkata & your other devices...");
        await runCloudSync(false);
        render();
      } catch (err) {
        showToast(err.message || "Invalid Pairing Code");
      }
    });
    document.getElementById("saveManualCloudBtn")?.addEventListener("click", async () => {
      cloud.gistId = (document.getElementById("gistIdInput")?.value || "").trim();
      cloud.token = (document.getElementById("gistTokenInput")?.value || "").trim();
      saveCloud();
      await runCloudSync(false);
    });
    document.getElementById("copySyncCodeBtn")?.addEventListener("click", async () => {
      const code = buildWhatsAppSyncCode();
      try {
        await navigator.clipboard.writeText(code);
        showToast("WhatsApp SyncCode copied to clipboard");
      } catch {
        prompt("Copy this SyncCode and paste on WhatsApp:", code);
      }
    });
    document.getElementById("exportJsonBtn")?.addEventListener("click", () => {
      const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), state }, null, 2)], {
        type: "application/json",
      });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `nyayapath-lifetime-${todayStr()}.json`;
      a.click();
    });
  }

  /* ---------------------- Master Render & Global Events ---------------------- */
  function render() {
    const main = document.getElementById("appMain");
    if (!main) return;
    if (ui.tab === "study") renderStudy(main);
    else if (ui.tab === "lessons") renderLessons(main);
    else if (ui.tab === "mocks") renderMocks(main);
    else renderProgress(main);
    updateChromeMetrics();
    updateSyncIndicators();
  }

  function setupGlobalChrome() {
    const backdrop = document.getElementById("readerBackdrop");
    const openSheet = () => {
      backdrop.hidden = false;
      applyThemeAndFont();
    };
    const closeSheet = () => {
      backdrop.hidden = true;
    };
    document.getElementById("topReaderBtn")?.addEventListener("click", openSheet);
    document.getElementById("sideReaderBtn")?.addEventListener("click", openSheet);
    document.getElementById("closeReaderBtn")?.addEventListener("click", closeSheet);
    backdrop?.addEventListener("click", (e) => {
      if (e.target === backdrop) closeSheet();
    });

    document.querySelectorAll("[data-theme-pick]").forEach((btn) => {
      btn.addEventListener("click", () => {
        prefs.theme = btn.dataset.themePick;
        savePrefs();
      });
    });
    document.querySelectorAll("[data-font-pick]").forEach((btn) => {
      btn.addEventListener("click", () => {
        prefs.font = btn.dataset.fontPick;
        savePrefs();
      });
    });

    document.getElementById("topSyncChip")?.addEventListener("click", () => {
      if (isCloudConfigured()) {
        runCloudSync(false);
      } else {
        ui.tab = "progress";
        renderNavs();
        render();
      }
    });

    document.getElementById("closeLightboxBtn")?.addEventListener("click", () => {
      document.getElementById("lightbox").hidden = true;
    });

    // Mac Mini M1 Keyboard Shortcuts
    document.addEventListener("keydown", (e) => {
      const tag = (e.target?.tagName || "").toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select") return;
      if (e.key === "Escape") {
        backdrop.hidden = true;
        document.getElementById("lightbox").hidden = true;
        return;
      }
      if (ui.tab !== "study") return;
      const pool = getActiveStudyQuestions();
      const q = pool[ui.qIndex];
      if (!q) return;
      if (["1", "2", "3", "4"].includes(e.key) && !state.attempts[q.id]) {
        answerPracticeQuestion(q, Number(e.key) - 1);
      } else if (e.key === "ArrowRight" && ui.qIndex < pool.length - 1) {
        ui.qIndex++;
        ui.showDoubtFor = null;
        render();
      } else if (e.key === "ArrowLeft" && ui.qIndex > 0) {
        ui.qIndex--;
        ui.showDoubtFor = null;
        render();
      } else if (e.key.toLowerCase() === "e" && !state.attempts[q.id]) {
        apply5050(q);
      } else if (e.key.toLowerCase() === "b") {
        toggleBookmark(q.id);
      }
    });

    // Register Service Worker for offline PWA + instant load
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("sw.js").catch(() => {});
    }
  }

  // Boot
  applyThemeAndFont();
  setupGlobalChrome();
  renderNavs();
  render();

  // Background startup sync if paired
  if (isCloudConfigured()) {
    setTimeout(() => runCloudSync(true), 1200);
  }
})();
