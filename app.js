/* ==========================================================================
   NyayaPath 3.0 — Zero-to-Judge Jharkhand Judiciary Guided Academy
   All 20 Foundation->Advanced Lessons · 20 Interactive Videos w/ Mid-Video Quizzes
   20 Visual Boards · 600 Public-Domain MCQs · Safe Confidence Tools
   Lifetime Cross-City Cloud Sync (Samsung S23 + OnePlus Pad + Mac Mini M1 <-> Kolkata)
   ========================================================================== */
(function () {
  "use strict";

  const BANK = window.NYAYA_BANK || { questions: [], summary: {} };
  const AIDS = window.NYAYA_AIDS || {};
  const FEED = window.NYAYA_COACH_FEED || {};

  const PRACTICE_QS = (BANK.questions || []).filter((q) => q.mode === "practice");
  const MOCK1_QS = (BANK.questions || []).filter((q) => q.mode === "mock1");
  const MOCK2_QS = (BANK.questions || []).filter((q) => q.mode === "mock2");
  const LESSONS = AIDS.lessons20 || [];
  const GLOSSARY = AIDS.legalGlossary || [];
  const MATCH_ROUNDS = AIDS.storyMatchRounds || [];

  const STORE_KEY = "nyayapath_state_v2";
  const PREFS_KEY = "nyayapath_prefs_v2";
  const CLOUD_KEY = "nyayapath_cloud_v2";

  const DECKS = [
    { id: "all", label: "All Practice" },
    { id: "foundation_warmup", label: "Level 1 Warm-Up (100)" },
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
    learn:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="14" rx="2"/><polygon points="10 8.5 15.5 11 10 13.5 10 8.5"/><path d="M8 21h8"/></svg>',
    practice:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>',
    tools:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 1.5"/><path d="M9 2h6"/></svg>',
    progress:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 6-7"/></svg>',
  };

  const TABS = [
    { id: "learn", label: "Learn", icon: ICONS.learn },
    { id: "practice", label: "Practice", icon: ICONS.practice },
    { id: "tools", label: "Tools & Mocks", icon: ICONS.tools },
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
      videoCheckpoints: {}, // { "LES-01_cp0": { passed: true, neededClarification: false, ts } }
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
      return Object.assign(JSON.parse(JSON.stringify(fallback)), JSON.parse(raw));
    } catch {
      return fallback;
    }
  }

  let state = loadJson(STORE_KEY, defaultState());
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

  let liveCoachNote = FEED.coachNote || null;

  const ui = {
    tab: "learn", // Default to Guided Foundation-First Learning!
    learnActFilter: "ALL",
    activeLessonId: null, // null = 20-Lesson Academy Overview; "LES-01".."LES-20" = Lesson Studio
    lessonStage: 1, // 1 = Foundation Story | 2 = Interactive Video & Board | 3 = Core & Advanced Mastery
    activeVideoEl: null,
    triggeredCps: new Set(),
    activeVq: null, // { les, cpIdx, cp, selected, wrongAttempt }

    // Practice state (Safe Foundation Default!)
    practiceMode: "deck", // 'deck' | 'today15' | 'mistakes' | 'bookmarks' | 'lessonWarmup'
    difficultyTier: "Foundation", // 'Foundation' | 'Core' | 'Advanced' | 'ALL'
    selectedDeck: "all",
    selectedSection: "ALL",
    lessonFilterId: null,
    qIndex: 0,
    todayQueue: [],
    eliminated: {},
    cluesRevealed: {},
    consecutiveWrong: 0,
    showDoubtFor: null,

    // Tools & Mocks state
    toolsSub: "mocks", // 'mocks' | 'match' | 'dictionary' | 'bridge' | 'flashcards' | 'mains' | 'blueprint'
    dictQuery: "",
    bridgeQuery: "",
    bridgeAct: "ALL",
    flashIdx: 0,
    flashFlipped: false,
    matchRoundIdx: 0,
    matchSelectedStory: null,
    matchSolved: new Set(),
    matchWrongFlash: null,
    activeMock: null,
    mockReview: null,

    // Cloud sync
    syncStatus: "idle",
    syncMessage: "",
    syncTimer: null,
    breatheInterval: null,
  };

  const DEVICE_ID = getDeviceId();

  function todayStr() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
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

  function speakCalmly(text) {
    if (!("speechSynthesis" in window)) return showToast("Audio narration available in all 20 Videos");
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(String(text || ""));
      u.lang = "en-IN";
      u.rate = 0.94;
      u.pitch = 1.0;
      window.speechSynthesis.speak(u);
      showToast("Reading aloud calmly... tap Listen again to stop");
    } catch {
      showToast("Read aloud unavailable on this browser");
    }
  }

  function stopSpeaking() {
    try {
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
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
    if (state.lifetimeLog.length > 5000) state.lifetimeLog = state.lifetimeLog.slice(-5000);
    state.devices = state.devices || {};
    state.devices[DEVICE_ID] = { label: prefs.deviceLabel || detectDeviceLabel(), lastSeen: now };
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
      // ignore
    }
    updateChromeMetrics();
    if (scheduleCloud && isCloudConfigured()) {
      clearTimeout(ui.syncTimer);
      ui.syncTimer = setTimeout(() => runCloudSync(true), 3800);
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
    document.getElementById("metaThemeColor")?.setAttribute("content", themeColors[prefs.theme] || "#0e0e10");
    document.querySelectorAll("[data-theme-pick]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.themePick === prefs.theme);
    });
    document.querySelectorAll("[data-font-pick]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.fontPick === prefs.font);
    });
  }

  /* ---------------------- Cloud Sync Engine ---------------------- */
  function mergeRemoteState(remote) {
    const inc = remote?.state ? remote.state : remote;
    if (!inc || typeof inc !== "object") return;
    for (const [qid, val] of Object.entries(inc.attempts || {})) {
      const cur = state.attempts[qid];
      if (!cur || (val.ts || "") > (cur.ts || "")) state.attempts[qid] = val;
    }
    const union = (a, b) => [...new Set([...(a || []), ...(b || [])])];
    state.wrongIds = union(state.wrongIds, inc.wrongIds).filter((id) => !state.attempts[id]?.correct);
    state.bookmarks = union(state.bookmarks, inc.bookmarks);
    state.flashMastered = union(state.flashMastered, inc.flashMastered);
    state.mainsDrafts = Object.assign({}, inc.mainsDrafts || {}, state.mainsDrafts || {});
    state.lessonProgress = Object.assign({}, inc.lessonProgress || {}, state.lessonProgress || {});
    state.videoCheckpoints = Object.assign({}, inc.videoCheckpoints || {}, state.videoCheckpoints || {});
    state.feedbackRatings = Object.assign({}, inc.feedbackRatings || {}, state.feedbackRatings || {});
    state.devices = Object.assign({}, inc.devices || {}, state.devices || {});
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
    state.lifetimeLog = mergeArrBy(state.lifetimeLog, inc.lifetimeLog, (x) => x.eid || `${x.ts}_${x.type}_${x.ref}`)
      .sort((a, b) => String(a.ts || "").localeCompare(String(b.ts || "")))
      .slice(-5000);
    if (inc.streak && (inc.streak.count || 0) > (state.streak?.count || 0)) state.streak = inc.streak;
    if (inc.lastActiveAt && (!state.lastActiveAt || inc.lastActiveAt > state.lastActiveAt)) state.lastActiveAt = inc.lastActiveAt;
  }

  function computeSummaryStats() {
    const practiceIds = new Set(PRACTICE_QS.map((q) => q.id));
    const entries = Object.entries(state.attempts || {}).filter(([id]) => practiceIds.has(id));
    const totalAttempted = entries.length;
    const totalCorrect = entries.filter(([, v]) => v.correct).length;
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

    const lessonsCompleted = LESSONS.filter((l) => {
      const lp = state.lessonProgress?.[l.id];
      const passedCps = [0, 1, 2].filter((i) => state.videoCheckpoints?.[`${l.id}_cp${i}`]?.passed).length;
      return lp?.viewed || (lp?.pct || 0) >= 80 || passedCps >= 2;
    }).length;

    const videoQuizzesPassed = Object.values(state.videoCheckpoints || {}).filter((v) => v?.passed).length;
    const clarificationsHelped = Object.values(state.videoCheckpoints || {}).filter((v) => v?.neededClarification).length;

    return {
      totalPracticeBank: PRACTICE_QS.length,
      totalAttempted,
      totalCorrect,
      acc,
      lessonsCompleted,
      videoQuizzesPassed,
      clarificationsHelped,
      lifetimeEventsCount: (state.lifetimeLog || []).length,
      byDeck,
    };
  }

  async function runCloudSync(silent = false) {
    if (!isCloudConfigured()) {
      if (!silent) showToast("Paste your NP-PAIR code in Progress tab first");
      return false;
    }
    ui.syncStatus = "syncing";
    updateSyncIndicators();
    try {
      if (cloud.gistId && cloud.token) {
        const headers = {
          Accept: "application/vnd.github+json",
          Authorization: "Bearer " + cloud.token.trim(),
        };
        const getRes = await fetch(`https://api.github.com/gists/${cloud.gistId.trim()}`, { headers });
        if (!getRes.ok) throw new Error(`Cloud pull failed (HTTP ${getRes.status})`);
        const gist = await getRes.json();
        if (gist?.files?.["rosy-live-sync.json"]?.content) {
          try { mergeRemoteState(JSON.parse(gist.files["rosy-live-sync.json"].content)); } catch {}
        }
        if (gist?.files?.["coach-feed.json"]?.content) {
          try {
            const parsedFeed = JSON.parse(gist.files["coach-feed.json"].content);
            if (parsedFeed?.coachNote) liveCoachNote = parsedFeed.coachNote;
          } catch {}
        }
        const payload = {
          version: "3.0.0",
          studentLabel: "Rosy (NyayaPath Judiciary Academy)",
          lastSyncedAt: new Date().toISOString(),
          stats: computeSummaryStats(),
          state,
        };
        const patchRes = await fetch(`https://api.github.com/gists/${cloud.gistId.trim()}`, {
          method: "PATCH",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify({
            files: { "rosy-live-sync.json": { content: JSON.stringify(payload, null, 2) } },
          }),
        });
        if (!patchRes.ok) throw new Error(`Cloud push failed (HTTP ${patchRes.status})`);
      }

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
      if (!silent) showToast("Synced live with Kolkata & all devices");
      if (ui.tab === "progress") render();
      return true;
    } catch (err) {
      ui.syncStatus = "err";
      ui.syncMessage = err.message || "Offline";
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
        Object.entries(state.attempts || {}).map(([k, v]) => [k, [v.correct ? 1 : 0, v.selected, v.attemptsCount || 1, v.ts || ""]])
      ),
      w: state.wrongIds || [],
      b: state.bookmarks || [],
      fm: state.flashMastered || [],
      mh: (state.mockHistory || []).map((m) => ({ id: m.id, t: m.title, d: m.date, s: m.score, tot: m.total, p: m.pct, sec: m.durationSec, sub: m.subjectStats })),
      md: state.mainsDrafts || {},
      db: state.doubts || [],
      lp: state.lessonProgress || {},
      vc: state.videoCheckpoints || {},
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
      (t) => `<button type="button" class="nav-btn ${ui.tab === t.id ? "active" : ""}" data-tab="${t.id}">${t.icon}<span>${t.label}</span></button>`
    ).join("");
    const side = document.getElementById("sideNav");
    const bot = document.getElementById("bottomNav");
    if (side) side.innerHTML = html;
    if (bot) bot.innerHTML = html;
    document.querySelectorAll("[data-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        stopSpeaking();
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
    if (s2) s2.textContent = `${stats.lessonsCompleted}/${LESSONS.length} lessons`;
    if (mSub) mSub.textContent = `${stats.lessonsCompleted}/${LESSONS.length} lessons · ${stats.videoQuizzesPassed}/60 video checks`;
  }

  function updateSyncIndicators() {
    const paired = isCloudConfigured();
    const cls = ui.syncStatus === "syncing" ? "busy" : ui.syncStatus === "err" ? "err" : paired ? "ok" : "";
    const text = ui.syncStatus === "syncing" ? "Syncing..." : ui.syncStatus === "err" ? "Offline" : paired ? "Cloud Live" : "Local";
    ["sideSyncDot", "topSyncDot"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.className = "dot " + cls;
    });
    const sl = document.getElementById("sideSyncLabel");
    if (sl) sl.textContent = paired ? `${text} · ${prefs.deviceLabel}` : "Local Mode (Pair Cloud)";
    const tt = document.getElementById("topSyncText");
    if (tt) tt.textContent = text;
  }

  function openCalmModal() {
    const bd = document.getElementById("calmBackdrop");
    if (!bd) return;
    bd.hidden = false;
    const cues = ["Breathe In Gently · 4s", "Hold Softly · 4s", "Breathe Out Slowly · 4s"];
    let step = 0;
    const cueEl = document.getElementById("breatheCue");
    if (cueEl) cueEl.textContent = cues[0];
    clearInterval(ui.breatheInterval);
    ui.breatheInterval = setInterval(() => {
      step = (step + 1) % 3;
      if (cueEl) cueEl.textContent = cues[step];
    }, 4000);
  }

  function closeCalmModal() {
    const bd = document.getElementById("calmBackdrop");
    if (bd) bd.hidden = true;
    clearInterval(ui.breatheInterval);
  }

  function openLessonStudio(lessonId, stage = 1) {
    stopSpeaking();
    ui.tab = "learn";
    ui.activeLessonId = lessonId;
    ui.lessonStage = stage;
    ui.triggeredCps = new Set();
    renderNavs();
    render();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function jumpToDeckPractice(deckId, tier = "Foundation", lessonFilterId = null) {
    stopSpeaking();
    ui.tab = "practice";
    ui.lessonFilterId = lessonFilterId;
    if (lessonFilterId) {
      ui.practiceMode = "lessonWarmup";
      ui.difficultyTier = "Foundation";
    } else {
      ui.practiceMode = "deck";
      ui.selectedDeck = deckId || "all";
      ui.selectedSection = "ALL";
      ui.difficultyTier = tier;
    }
    ui.qIndex = 0;
    renderNavs();
    render();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  /* ---------------------- INTERACTIVE VIDEO QUIZ POP-UP ENGINE ---------------------- */
  function openVideoCheckpointModal(les, cpIdx) {
    const cp = les.videoMeta?.checkpoints?.[cpIdx];
    const quiz = cp?.quiz;
    if (!cp || !quiz) return;

    if (ui.activeVideoEl && !ui.activeVideoEl.paused) {
      ui.activeVideoEl.pause();
    }
    ui.activeVq = { les, cpIdx, cp, quiz, selected: null, wrongAttempt: false };
    renderVideoQuizModal();
    document.getElementById("videoQuizBackdrop").hidden = false;
  }

  function renderVideoQuizModal() {
    const vq = ui.activeVq;
    if (!vq) return;
    const { les, cpIdx, cp, quiz, selected, wrongAttempt } = vq;
    const letters = ["A", "B", "C"];

    document.getElementById("vqEyebrow").textContent = `${les.shortTitle} · ${cp.label}`;
    document.getElementById("vqTitle").textContent = "Pause & Check What You Just Learned";
    document.getElementById("vqQuestion").textContent = quiz.q;

    const optsBox = document.getElementById("vqOptions");
    optsBox.innerHTML = quiz.opts
      .map((opt, idx) => {
        let cls = "opt-btn";
        if (selected !== null) {
          if (idx === quiz.ans && selected === quiz.ans) cls += " correct";
          else if (idx === selected && selected !== quiz.ans) cls += " wrong";
        }
        return `<button type="button" class="${cls}" data-vq-opt="${idx}" ${selected === quiz.ans ? "disabled" : ""}>
          <span class="opt-letter">${letters[idx]}</span>
          <span>${esc(opt)}</span>
        </button>`;
      })
      .join("");

    const fbBox = document.getElementById("vqFeedbackBox");
    if (selected === null) {
      fbBox.innerHTML = `<div class="muted small mt-12">Zero pressure — if anything is unclear, a gentle explanation pop-up will clarify it right here before the video continues.</div>`;
    } else if (selected === quiz.ans) {
      fbBox.innerHTML = `
        <div class="remedial-box ok-box">
          <div class="remedial-title">Wonderful — Concept Cleared!</div>
          <p class="small" style="margin:0 0 12px;color:var(--ink)">${esc(quiz.feedback)}</p>
          <div class="gap-row">
            <button type="button" class="btn primary" id="vqContinueBtn">${cpIdx < 2 ? "Continue Video →" : "Finish Video & See Mastery →"}</button>
          </div>
        </div>`;
    } else {
      fbBox.innerHTML = `
        <div class="remedial-box">
          <div class="remedial-title">Let's Clarify This Simply Before Moving Forward</div>
          <p class="small" style="margin:0 0 12px;color:var(--ink)">${esc(quiz.remedial || quiz.feedback)}</p>
          <div class="gap-row">
            <button type="button" class="btn primary" id="vqTryAgainBtn">Got It Now — Try Again</button>
            <button type="button" class="ghost-btn" id="vqRewindBtn">↺ Rewind &amp; Re-Listen</button>
          </div>
        </div>`;
    }

    optsBox.querySelectorAll("[data-vq-opt]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const pick = Number(btn.dataset.vqOpt);
        const key = `${les.id}_cp${cpIdx}`;
        state.videoCheckpoints = state.videoCheckpoints || {};
        const prev = state.videoCheckpoints[key] || { passed: false, neededClarification: false };

        if (pick === quiz.ans) {
          vq.selected = pick;
          state.videoCheckpoints[key] = {
            passed: true,
            neededClarification: prev.neededClarification || wrongAttempt,
            ts: new Date().toISOString(),
          };
          touchStreak();
          logLifetimeEvent(
            "video_quiz_pass",
            key,
            (prev.neededClarification || wrongAttempt) ? "clarified_then_passed" : "passed_first_try"
          );
          saveState(true);
        } else {
          vq.selected = pick;
          vq.wrongAttempt = true;
          state.videoCheckpoints[key] = {
            passed: prev.passed || false,
            neededClarification: true,
            ts: new Date().toISOString(),
          };
          logLifetimeEvent("video_quiz_clarify", key, `clarification shown (${cp.label})`);
          saveState(true);
        }
        renderVideoQuizModal();
        refreshCheckpointChips(les);
      });
    });

    document.getElementById("vqContinueBtn")?.addEventListener("click", () => {
      document.getElementById("videoQuizBackdrop").hidden = true;
      ui.triggeredCps.add(cpIdx);
      if (cpIdx < 2 && ui.activeVideoEl) {
        ui.activeVideoEl.currentTime = Math.min(ui.activeVideoEl.duration - 0.1, cp.pauseAt + 0.35);
        ui.activeVideoEl.play().catch(() => {});
      } else if (cpIdx === 2) {
        // Mark lesson completed & gently offer Stage 3 Mastery!
        state.lessonProgress = state.lessonProgress || {};
        state.lessonProgress[les.id] = { viewed: true, pct: 100, ts: new Date().toISOString() };
        saveState(true);
        ui.lessonStage = 3;
        render();
        showToast("Video & all 3 interactive quizzes completed!");
      }
    });

    document.getElementById("vqTryAgainBtn")?.addEventListener("click", () => {
      vq.selected = null;
      renderVideoQuizModal();
    });

    document.getElementById("vqRewindBtn")?.addEventListener("click", () => {
      document.getElementById("videoQuizBackdrop").hidden = true;
      ui.triggeredCps.delete(cpIdx);
      if (ui.activeVideoEl) {
        ui.activeVideoEl.currentTime = cp.rewindTo || 0;
        ui.activeVideoEl.play().catch(() => {});
        showToast("Rewound section — listen calmly and try again!");
      }
    });
  }

  function refreshCheckpointChips(les) {
    const track = document.getElementById("cpTrackBox");
    if (!track) return;
    const cps = les.videoMeta?.checkpoints || [];
    track.innerHTML = cps
      .map((cp, idx) => {
        const rec = state.videoCheckpoints?.[`${les.id}_cp${idx}`];
        const cls = rec?.passed ? (rec.neededClarification ? "cp-chip clarified" : "cp-chip passed") : "cp-chip";
        const badge = rec?.passed ? (rec.neededClarification ? "Clarified ✓" : "Passed ✓") : `@ ${Math.round(cp.pauseAt)}s`;
        return `<button type="button" class="${cls}" data-open-cp="${idx}">
          <span><strong>Quiz ${idx + 1}</strong><br/><span class="muted" style="font-size:11.5px">${esc(cp.label.replace(/^Checkpoint \d · /, ""))}</span></span>
          <span class="meta-tag">${badge}</span>
        </button>`;
      })
      .join("");
    track.querySelectorAll("[data-open-cp]").forEach((btn) => {
      btn.addEventListener("click", () => openVideoCheckpointModal(les, Number(btn.dataset.openCp)));
    });
  }

  /* ---------------------- TAB 1: LEARN (20 ZERO-TO-JUDGE LESSONS) ---------------------- */
  function renderLearn(container) {
    if (ui.activeLessonId) {
      const les = LESSONS.find((x) => x.id === ui.activeLessonId) || LESSONS[0];
      if (!les) return;
      renderLessonStudio(container, les);
      return;
    }

    const stats = computeSummaryStats();
    const nextLesson =
      LESSONS.find((l) => {
        const passed = [0, 1, 2].filter((i) => state.videoCheckpoints?.[`${l.id}_cp${i}`]?.passed).length;
        return passed < 3 && !state.lessonProgress?.[l.id]?.viewed;
      }) || LESSONS[0];

    const actGroups = ["ALL", "CPC", "BNSS", "BNS", "BSA", "Contract", "Limitation", "TPA", "Personal"];
    const filtered = LESSONS.filter(
      (l) => ui.learnActFilter === "ALL" || l.act.toLowerCase().includes(ui.learnActFilter.toLowerCase())
    );

    container.innerHTML = `
      <div class="page-head">
        <div>
          <div class="eyebrow">Jharkhand Civil Judge (Jr. Div.) · Start Safe From Zero</div>
          <h1>20-Lesson Guided Academy</h1>
        </div>
        <div class="muted small">${stats.lessonsCompleted}/20 lessons · ${stats.videoQuizzesPassed}/60 video checks</div>
      </div>

      <section class="card">
        <div class="eyebrow">Zero Rush · Zero Negative Marking · Step-by-Step</div>
        <h2 style="margin-bottom:4px">Start Gently: Plain Story → Interactive Video → Calm Practice</h2>
        <p class="lead" style="margin-bottom:14px">
          Every topic starts with a warm everyday story (no scary jargon), followed by a narrated video that pauses gently to check your understanding and clarifies anything confusing in a pop-up before moving ahead.
        </p>
        <div class="gap-row">
          <button type="button" class="btn primary" id="startNextLesBtn">
            ${nextLesson ? `Continue Lesson ${String(nextLesson.num).padStart(2, "0")}: ${esc(nextLesson.shortTitle)} →` : "Start Lesson 01 →"}
          </button>
          <button type="button" class="ghost-btn" id="openMatchQuickBtn">Play Story-Match Game</button>
          <button type="button" class="ghost-btn" id="openDictQuickBtn">Plain Legal Dictionary</button>
          <button type="button" class="ghost-btn" id="openWarmupQuickBtn">Level 1 Gentle MCQs</button>
        </div>
      </section>

      ${
        liveCoachNote
          ? `<section class="card quiet" style="padding:13px 16px">
               <div class="eyebrow" style="margin-bottom:2px">${esc(liveCoachNote.coachName || "Kolkata Mentor Note")}</div>
               <div style="font-size:14px;font-weight:500">${esc(liveCoachNote.headline || "")}</div>
               <div class="small muted mt-8">${esc(liveCoachNote.message || "")}</div>
             </section>`
          : ""
      }

      <div class="chip-rail">
        ${actGroups
          .map(
            (a) =>
              `<button type="button" class="pill-btn ${ui.learnActFilter === a ? "active" : ""}" data-lact="${a}">${a === "ALL" ? "All 20 Lessons" : a}</button>`
          )
          .join("")}
      </div>

      <div class="lesson-grid">
        ${filtered
          .map((l) => {
            const passed = [0, 1, 2].filter((i) => state.videoCheckpoints?.[`${l.id}_cp${i}`]?.passed).length;
            const done = passed === 3 || state.lessonProgress?.[l.id]?.viewed;
            return `<button type="button" class="lesson-card ${done ? "completed" : ""}" data-open-les="${l.id}">
              <div class="card-row">
                <span class="lesson-num">Lesson ${String(l.num).padStart(2, "0")}</span>
                <span class="meta-tag ${done ? "accent" : ""}">${done ? "Completed ✓" : `${passed}/3 video checks`}</span>
              </div>
              <div style="font-size:15.5px;font-weight:600;color:var(--ink);line-height:1.35">${esc(l.title)}</div>
              <div class="small muted">${esc(l.act)} · ${esc(l.sections)}</div>
              <div class="small" style="color:var(--ink-soft);margin-top:auto;padding-top:4px">${esc(l.level1.oneLiner)}</div>
            </button>`;
          })
          .join("")}
      </div>
    `;

    document.getElementById("startNextLesBtn")?.addEventListener("click", () => {
      if (nextLesson) openLessonStudio(nextLesson.id, 1);
    });
    document.getElementById("openMatchQuickBtn")?.addEventListener("click", () => {
      ui.tab = "tools";
      ui.toolsSub = "match";
      renderNavs();
      render();
    });
    document.getElementById("openDictQuickBtn")?.addEventListener("click", () => {
      ui.tab = "tools";
      ui.toolsSub = "dictionary";
      renderNavs();
      render();
    });
    document.getElementById("openWarmupQuickBtn")?.addEventListener("click", () => {
      jumpToDeckPractice("foundation_warmup", "Foundation");
    });
    document.querySelectorAll("[data-lact]").forEach((btn) => {
      btn.addEventListener("click", () => {
        ui.learnActFilter = btn.dataset.lact;
        render();
      });
    });
    document.querySelectorAll("[data-open-les]").forEach((btn) => {
      btn.addEventListener("click", () => openLessonStudio(btn.dataset.openLes, 1));
    });
  }

  function renderLessonStudio(container, les) {
    const idx = LESSONS.findIndex((x) => x.id === les.id);
    const prevLes = idx > 0 ? LESSONS[idx - 1] : null;
    const nextLes = idx < LESSONS.length - 1 ? LESSONS[idx + 1] : null;
    const l1 = les.level1;
    const l2 = les.level2;
    const l3 = les.level3;

    let stageHtml = "";
    if (ui.lessonStage === 1) {
      stageHtml = `
        <section class="card">
          <div class="card-row" style="margin-bottom:10px">
            <div>
              <div class="eyebrow">Level 1 · Start From Zero (Zero Jargon)</div>
              <h2>${esc(l1.storyTitle)}</h2>
            </div>
            <button type="button" class="pill-btn" id="listenStoryBtn">Listen Aloud</button>
          </div>
          <div class="story-callout">${esc(l1.oneLiner)}</div>
          <p class="story-prose">${esc(l1.story)}</p>

          <h3>4 Simple Ideas to Remember Calmly</h3>
          <ul class="small" style="margin:8px 0 18px;padding-left:20px;color:var(--ink-soft);line-height:1.65">
            ${(l1.plainTakeaways || []).map((t) => `<li style="margin-bottom:6px">${esc(t)}</li>`).join("")}
          </ul>

          <h3>Plain-English Words Used Here</h3>
          <div class="gloss-grid mt-8">
            ${(l1.glossary || [])
              .map((g) => `<div class="gloss-pill"><strong>${esc(g.term)}</strong>${esc(g.plain)}</div>`)
              .join("")}
          </div>

          <div class="mcq-actions">
            <button type="button" class="ghost-btn" id="openLessonWarmupsBtn">Try 5 Gentle Warm-Up MCQs</button>
            <button type="button" class="btn primary" id="toStage2Btn">Step 2: Watch Interactive Video →</button>
          </div>
        </section>`;
    } else if (ui.lessonStage === 2) {
      const vMeta = les.videoMeta || {};
      stageHtml = `
        <section class="card">
          <div class="card-row">
            <div>
              <div class="eyebrow">Step 2 · Interactive Video Masterclass</div>
              <h2>Watch &amp; Pause-Check (${esc(vMeta.durationLabel || "3 Interactive Quizzes")})</h2>
            </div>
            <span class="meta-tag accent">Auto-Pauses to Clarify</span>
          </div>
          <p class="small muted" style="margin:4px 0 10px">
            The video gently pauses after each chapter to ask 1 quick check. If anything isn't clear yet, a simple clarification pop-up explains it and lets you rewind!
          </p>
          <div class="video-wrap">
            <video id="lessonVideoEl" controls playsinline preload="metadata" poster="${esc(les.visualImage)}" src="${esc(vMeta.src || les.videoSrc)}"></video>
          </div>
          <div class="cp-track" id="cpTrackBox"></div>

          <div class="mt-16">
            <div class="card-row" style="margin-bottom:8px">
              <h3>Complete Visual Concept Map (Tap to Zoom)</h3>
              <button type="button" class="pill-btn" id="expandBoardBtn">Expand Fullscreen</button>
            </div>
            <img class="visual-thumb" id="studioBoardImg" src="${esc(les.visualImage)}" alt="${esc(les.title)}" style="border-radius:14px;border:1px solid var(--border)" />
          </div>

          <div class="mcq-actions">
            <button type="button" class="ghost-btn" id="backStage1Btn">← Back to Story</button>
            <button type="button" class="btn primary" id="toStage3Btn">Step 3: Core &amp; Advanced Mastery →</button>
          </div>
        </section>`;
    } else {
      stageHtml = `
        <section class="card">
          <div class="eyebrow">Level 2 · Core Bare Act &amp; Statutory Bridge</div>
          <h2>Exact Sections &amp; Courtroom Rules (${esc(les.sections)})</h2>
          <ul class="small" style="margin:10px 0 14px;padding-left:20px;color:var(--ink-soft);line-height:1.68">
            ${(l2.coreRules || []).map((r) => `<li style="margin-bottom:7px">${esc(r)}</li>`).join("")}
          </ul>
          <div class="hook-line"><strong>Old ↔ New Law Bridge:</strong> ${esc(l2.bridgeNote)}</div>
        </section>

        <section class="card">
          <div class="eyebrow">Level 3 · Advanced JPSC Prelims &amp; Mains Edge</div>
          <h2>High-Yield Exam Traps &amp; Landmark Cases</h2>
          <ul class="small" style="margin:10px 0 16px;padding-left:20px;color:var(--ink-soft);line-height:1.68">
            ${(l3.examTraps || []).map((t) => `<li style="margin-bottom:7px">${esc(t)}</li>`).join("")}
          </ul>
          <h3>Landmark Supreme Court &amp; Privy Council Cases</h3>
          <div class="mt-8" style="display:grid;gap:8px">
            ${(l3.landmarkCases || []).map((c) => `<div class="gloss-pill">${esc(c)}</div>`).join("")}
          </div>

          <div class="mcq-actions">
            <div class="gap-row">
              <button type="button" class="btn primary" id="startLesGentleMcqs">1. Level-1 Warm-Ups (5 Qs)</button>
              <button type="button" class="ghost-btn" id="startLesAdvMcqs">2. Level 2–3 Act MCQs</button>
            </div>
            ${nextLes ? `<button type="button" class="pill-btn active" id="goNextLesBtn">Lesson ${String(nextLes.num).padStart(2, "0")} →</button>` : ""}
          </div>
        </section>`;
    }

    container.innerHTML = `
      <div class="page-head">
        <div>
          <div class="gap-row" style="margin-bottom:6px">
            <button type="button" class="pill-btn" id="backToAllLessons">← All 20 Lessons</button>
            <span class="meta-tag accent">Lesson ${String(les.num).padStart(2, "0")} of 20 · ${esc(les.act)}</span>
          </div>
          <h1>${esc(les.title)}</h1>
        </div>
        <div class="gap-row">
          ${prevLes ? `<button type="button" class="ghost-btn" id="prevLesTopBtn">← Prev</button>` : ""}
          ${nextLes ? `<button type="button" class="ghost-btn" id="nextLesTopBtn">Next →</button>` : ""}
        </div>
      </div>

      <div class="stage-steps">
        <button type="button" class="stage-btn ${ui.lessonStage === 1 ? "active" : ""}" data-lstage="1">
          <div class="st-num">Level 1 · Base</div>
          <div class="st-name">Plain-English Story</div>
        </button>
        <button type="button" class="stage-btn ${ui.lessonStage === 2 ? "active" : ""}" data-lstage="2">
          <div class="st-num">Level 2 · Visual</div>
          <div class="st-name">Interactive Video</div>
        </button>
        <button type="button" class="stage-btn ${ui.lessonStage === 3 ? "active" : ""}" data-lstage="3">
          <div class="st-num">Level 3 · Top</div>
          <div class="st-name">Exam Traps &amp; Cases</div>
        </button>
      </div>

      ${stageHtml}
    `;

    // Bindings
    document.getElementById("backToAllLessons")?.addEventListener("click", () => {
      stopSpeaking();
      ui.activeLessonId = null;
      render();
    });
    document.getElementById("prevLesTopBtn")?.addEventListener("click", () => prevLes && openLessonStudio(prevLes.id, 1));
    document.getElementById("nextLesTopBtn")?.addEventListener("click", () => nextLes && openLessonStudio(nextLes.id, 1));
    document.querySelectorAll("[data-lstage]").forEach((btn) => {
      btn.addEventListener("click", () => {
        stopSpeaking();
        ui.lessonStage = Number(btn.dataset.lstage);
        render();
      });
    });

    // Stage 1 bindings
    document.getElementById("listenStoryBtn")?.addEventListener("click", () => {
      if (window.speechSynthesis?.speaking) {
        stopSpeaking();
        showToast("Stopped reading");
      } else {
        speakCalmly(`${l1.storyTitle}. ${l1.oneLiner}. ${l1.story}`);
      }
    });
    document.getElementById("toStage2Btn")?.addEventListener("click", () => {
      stopSpeaking();
      ui.lessonStage = 2;
      render();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
    document.getElementById("openLessonWarmupsBtn")?.addEventListener("click", () => {
      jumpToDeckPractice("foundation_warmup", "Foundation", les.id);
    });

    // Stage 2 Interactive Video bindings
    const vidEl = document.getElementById("lessonVideoEl");
    ui.activeVideoEl = vidEl || null;
    if (vidEl) {
      refreshCheckpointChips(les);
      const cps = les.videoMeta?.checkpoints || [];
      let lastPct = state.lessonProgress?.[les.id]?.pct || 0;

      vidEl.addEventListener("timeupdate", () => {
        if (!vidEl.duration) return;
        const t = vidEl.currentTime;

        // Auto-pause at each uncompleted chapter checkpoint!
        for (let i = 0; i < cps.length; i++) {
          const cp = cps[i];
          const key = `${les.id}_cp${i}`;
          const alreadyPassed = state.videoCheckpoints?.[key]?.passed;
          if (!ui.triggeredCps.has(i) && !alreadyPassed && t >= cp.pauseAt && t < cp.pauseAt + 2.5) {
            ui.triggeredCps.add(i);
            openVideoCheckpointModal(les, i);
            return;
          }
        }

        const pct = Math.min(100, Math.round((t / vidEl.duration) * 100));
        if (pct >= lastPct + 25 || (pct >= 85 && lastPct < 85)) {
          lastPct = pct;
          state.lessonProgress = state.lessonProgress || {};
          state.lessonProgress[les.id] = { viewed: pct >= 80, pct, ts: new Date().toISOString() };
          touchStreak();
          logLifetimeEvent("video_progress", les.id, `${pct}% watched`);
          saveState(true);
        }
      });

      vidEl.addEventListener("ended", () => {
        const lastKey = `${les.id}_cp2`;
        if (!state.videoCheckpoints?.[lastKey]?.passed && !ui.triggeredCps.has(2)) {
          ui.triggeredCps.add(2);
          openVideoCheckpointModal(les, 2);
        }
        state.lessonProgress = state.lessonProgress || {};
        state.lessonProgress[les.id] = { viewed: true, pct: 100, ts: new Date().toISOString() };
        touchStreak();
        logLifetimeEvent("video_progress", les.id, "100% completed");
        saveState(true);
      });
    }

    document.getElementById("expandBoardBtn")?.addEventListener("click", () => openVisualLightbox(les));
    document.getElementById("studioBoardImg")?.addEventListener("click", () => openVisualLightbox(les));
    document.getElementById("backStage1Btn")?.addEventListener("click", () => {
      ui.lessonStage = 1;
      render();
    });
    document.getElementById("toStage3Btn")?.addEventListener("click", () => {
      ui.lessonStage = 3;
      render();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });

    // Stage 3 bindings
    document.getElementById("startLesGentleMcqs")?.addEventListener("click", () => {
      jumpToDeckPractice("foundation_warmup", "Foundation", les.id);
    });
    document.getElementById("startLesAdvMcqs")?.addEventListener("click", () => {
      jumpToDeckPractice(les.practiceDeck, "ALL");
    });
    document.getElementById("goNextLesBtn")?.addEventListener("click", () => {
      if (nextLes) openLessonStudio(nextLes.id, 1);
    });
  }

  function openVisualLightbox(les) {
    document.getElementById("lightboxTitle").textContent = `Lesson ${String(les.num).padStart(2, "0")} · ${les.title}`;
    document.getElementById("lightboxImg").src = les.visualImage;
    document.getElementById("lightboxCaption").textContent = `${les.act} · ${les.sections}`;
    document.getElementById("lightboxPracticeBtn").onclick = () => {
      document.getElementById("lightbox").hidden = true;
      jumpToDeckPractice("foundation_warmup", "Foundation", les.id);
    };
    document.getElementById("lightbox").hidden = false;

    state.lessonProgress = state.lessonProgress || {};
    const prev = state.lessonProgress[les.id] || {};
    state.lessonProgress[les.id] = { viewed: true, pct: Math.max(prev.pct || 0, 50), ts: new Date().toISOString() };
    logLifetimeEvent("board_view", les.id, les.shortTitle);
    saveState(true);
  }

  /* ---------------------- TAB 2: PRACTICE (SAFE LEVEL 1 -> LEVEL 3 STAIRCASE) ---------------------- */
  function matchDifficulty(q, tier) {
    if (tier === "ALL") return true;
    const d = String(q.difficulty || "Core").toLowerCase();
    if (tier === "Foundation") return d === "foundation" || q.deck === "foundation_warmup";
    if (tier === "Core") return d === "core" || d === "easy" || d === "medium";
    return d === "high-yield" || d === "advanced" || d === "hard" || d === "trap";
  }

  function buildToday15Queue() {
    const fndUnseen = PRACTICE_QS.filter((q) => q.deck === "foundation_warmup" && !state.attempts[q.id]);
    const wrong = PRACTICE_QS.filter((q) => (state.wrongIds || []).includes(q.id));
    const coreUnseen = PRACTICE_QS.filter((q) => q.deck !== "foundation_warmup" && !state.attempts[q.id]);
    const pick = [...fndUnseen.slice(0, 7), ...wrong.slice(0, 3), ...coreUnseen.slice(0, 5)];
    if (pick.length < 15) {
      for (const q of PRACTICE_QS) {
        if (pick.length >= 15) break;
        if (!pick.some((x) => x.id === q.id)) pick.push(q);
      }
    }
    return pick.map((q) => q.id);
  }

  function getActivePracticeQuestions() {
    if (ui.practiceMode === "lessonWarmup" && ui.lessonFilterId) {
      return PRACTICE_QS.filter((q) => q.lessonId === ui.lessonFilterId);
    }
    if (ui.practiceMode === "today15") {
      if (!ui.todayQueue.length) ui.todayQueue = buildToday15Queue();
      const map = new Map(PRACTICE_QS.map((q) => [q.id, q]));
      return ui.todayQueue.map((id) => map.get(id)).filter(Boolean);
    }
    if (ui.practiceMode === "mistakes") {
      return PRACTICE_QS.filter((q) => (state.wrongIds || []).includes(q.id));
    }
    if (ui.practiceMode === "bookmarks") {
      return PRACTICE_QS.filter((q) => (state.bookmarks || []).includes(q.id));
    }

    let pool = ui.selectedDeck === "all" ? PRACTICE_QS : PRACTICE_QS.filter((q) => q.deck === ui.selectedDeck);
    if (ui.difficultyTier !== "ALL") {
      const tiered = pool.filter((q) => matchDifficulty(q, ui.difficultyTier));
      if (tiered.length || ui.selectedDeck === "all") pool = tiered;
    }
    if (ui.selectedSection !== "ALL") {
      pool = pool.filter((q) => (q.sectionGroup || q.subject) === ui.selectedSection);
    }
    return pool;
  }

  function getSectionGroupsForPractice() {
    let pool = ui.selectedDeck === "all" ? PRACTICE_QS : PRACTICE_QS.filter((q) => q.deck === ui.selectedDeck);
    if (ui.difficultyTier !== "ALL") {
      const tiered = pool.filter((q) => matchDifficulty(q, ui.difficultyTier));
      if (tiered.length || ui.selectedDeck === "all") pool = tiered;
    }
    const counts = new Map();
    for (const q of pool) {
      const g = q.sectionGroup || q.subject || "General";
      counts.set(g, (counts.get(g) || 0) + 1);
    }
    return [...counts.entries()];
  }

  function renderPractice(container) {
    const stats = computeSummaryStats();
    const wrongCount = (state.wrongIds || []).length;
    const bmCount = (state.bookmarks || []).length;
    const pool = getActivePracticeQuestions();
    if (ui.qIndex >= pool.length) ui.qIndex = Math.max(0, pool.length - 1);
    const q = pool[ui.qIndex];
    const groups = getSectionGroupsForPractice();

    const matchingLesson =
      (q?.lessonId && LESSONS.find((l) => l.id === q.lessonId)) ||
      (q && LESSONS.find((l) => l.practiceDeck === q.deck));

    const safeNudgeHtml =
      ui.consecutiveWrong >= 2
        ? `<div class="safe-nudge">
             <div>
               <strong style="color:var(--accent)">Zero Stress — You Are Learning, Not Being Judged</strong>
               <div class="small muted">Two tricky questions in a row is completely normal! Want to read the plain-English story first or take 3 slow breaths?</div>
             </div>
             <div class="gap-row">
               ${matchingLesson ? `<button type="button" class="btn primary" id="nudgeStoryBtn">Read Foundation Story</button>` : ""}
               <button type="button" class="ghost-btn" id="nudgeCalmBtn">Calm Reset</button>
             </div>
           </div>`
        : "";

    let cardHtml = "";
    if (!q) {
      cardHtml = `
        <div class="card" style="text-align:center;padding:34px 20px">
          <h2>${ui.practiceMode === "mistakes" ? "Mistakes Vault is Spotless!" : "No questions in this difficulty + act combo"}</h2>
          <p class="lead">Switch difficulty to "All Levels" or start the gentle Level-1 Foundation Warm-Ups below.</p>
          <div class="gap-row mt-16" style="justify-content:center">
            <button type="button" class="btn primary" id="resetToFndBtn">Level 1 · Foundation Warm-Ups (100 Qs)</button>
            <button type="button" class="ghost-btn" id="resetToAllTierBtn">Show All Levels for This Act</button>
          </div>
        </div>`;
    } else {
      const att = state.attempts[q.id];
      const isBookmarked = (state.bookmarks || []).includes(q.id);
      const elim = ui.eliminated[q.id] || [];
      const clueOpen = Boolean(ui.cluesRevealed[q.id]);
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

      const clueHtml =
        !att && clueOpen
          ? `<div class="clue-box"><strong>Gentle Clue:</strong> ${esc(q.memoryHook)}</div>`
          : "";

      const explainHtml = att
        ? `<div class="explain-box">
             <div class="explain-verdict ${att.correct ? "ok" : "err"}">
               <span>${att.correct ? "Well Reasoned — Correct!" : `Good Try! Answer is (${letters[q.answerIndex]}) — Here's Why:`}</span>
               <span class="muted small">${esc(q.oldLawRef)} → ${esc(q.newLawRef)}</span>
             </div>
             <p class="explain-body">${esc(q.explanation)}</p>
             <div class="hook-line"><strong>Simple Memory Anchor:</strong> ${esc(q.memoryHook)}</div>
             <div class="rate-row">
               <span class="rate-label">Sync feeling to Kolkata Mentor:</span>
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
               <div class="small" style="font-weight:600;margin-bottom:6px">Ask Kolkata Mentor (Synced Live)</div>
               <textarea class="clean-textarea" id="doubtText" rows="2" placeholder="Which part of ${esc(q.newLawRef)} feels tricky?"></textarea>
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
              <span class="meta-tag accent">${esc(q.difficulty || "Core")}</span>
              <span class="meta-tag">${esc(q.sectionGroup || q.subject)}</span>
              <span>${ui.qIndex + 1} of ${pool.length}</span>
            </div>
            <div class="gap-row">
              <button type="button" class="pill-btn" id="listenMcqBtn">Listen</button>
              <button type="button" class="pill-btn ${isBookmarked ? "active" : ""}" id="bmBtn">${isBookmarked ? "Saved" : "Save"}</button>
            </div>
          </div>

          <p class="mcq-stem">${esc(q.question)}</p>
          ${clueHtml}

          <div class="options-stack">${optsHtml}</div>
          ${explainHtml}
          ${doubtBox}

          <div class="mcq-actions">
            <div class="mcq-actions-left">
              ${
                !att
                  ? `<button type="button" class="ghost-btn" id="clueBtn">${clueOpen ? "Clue Shown" : "Gentle Clue"}</button>
                     <button type="button" class="ghost-btn" id="elimBtn" ${elim.length ? "disabled" : ""}>50-50</button>`
                  : `<button type="button" class="ghost-btn" id="retryBtn">Retry</button>`
              }
              ${matchingLesson ? `<button type="button" class="ghost-btn" id="openStoryForQBtn">Lesson Story</button>` : ""}
              <button type="button" class="ghost-btn" id="doubtToggleBtn">Ask Mentor</button>
            </div>
            <div class="mcq-actions-right">
              <button type="button" class="ghost-btn" id="prevQBtn" ${ui.qIndex === 0 ? "disabled" : ""}>Previous</button>
              <button type="button" class="btn primary" id="nextQBtn" ${ui.qIndex >= pool.length - 1 ? "disabled" : ""}>Next</button>
            </div>
          </div>
        </article>`;
    }

    const tiers = [
      { id: "Foundation", label: "Level 1 · Foundation (Safe)" },
      { id: "Core", label: "Level 2 · Core Bare Act" },
      { id: "Advanced", label: "Level 3 · Advanced Traps" },
      { id: "ALL", label: "All 500 Practice" },
    ];

    container.innerHTML = `
      <div class="page-head">
        <div>
          <div class="eyebrow">Gentle Confidence Staircase · 500 Practice MCQs</div>
          <h1>${ui.practiceMode === "lessonWarmup" ? `Warm-Up Drill · ${esc(ui.lessonFilterId)}` : "Calm Section-Wise Practice"}</h1>
        </div>
        <div class="muted small">${stats.totalAttempted}/${stats.totalPracticeBank} studied · ${stats.acc}% acc</div>
      </div>

      ${safeNudgeHtml}

      <div class="card quiet" style="padding:12px 14px;margin-bottom:14px">
        <div class="card-row">
          <span class="small muted">Choose your comfort level:</span>
          <div class="seg-control">
            ${tiers
              .map(
                (t) =>
                  `<button type="button" class="${ui.practiceMode === "deck" && ui.difficultyTier === t.id ? "active" : ""}" data-tier="${t.id}">${esc(t.label)}</button>`
              )
              .join("")}
          </div>
        </div>
      </div>

      <div class="quick-strip">
        <button type="button" class="quick-tile ${ui.practiceMode === "today15" ? "active" : ""}" id="modeToday15">
          <div class="qt-title">Today's Calm 15-Q Mix</div>
          <div class="qt-sub">7 Gentle + 3 Mistakes + 5 Core</div>
        </button>
        <button type="button" class="quick-tile ${ui.practiceMode === "mistakes" ? "active" : ""}" id="modeMistakes">
          <div class="qt-title">Mistakes Vault (${wrongCount})</div>
          <div class="qt-sub">Revisit gently until clear</div>
        </button>
        <button type="button" class="quick-tile ${ui.practiceMode === "bookmarks" ? "active" : ""}" id="modeBookmarks">
          <div class="qt-title">Saved Questions (${bmCount})</div>
          <div class="qt-sub">Your personal revision list</div>
        </button>
      </div>

      <div class="chip-rail">
        ${DECKS.map(
          (d) =>
            `<button type="button" class="pill-btn ${ui.practiceMode === "deck" && ui.selectedDeck === d.id ? "active" : ""}" data-deck="${d.id}">${esc(d.label)}</button>`
        ).join("")}
      </div>

      ${
        ui.practiceMode === "deck"
          ? `<div class="select-bar">
               <select class="clean-select" id="sectionSelect" aria-label="Filter by section group">
                 <option value="ALL">All Section Groups (${pool.length} Qs)</option>
                 ${groups.map(([g, cnt]) => `<option value="${esc(g)}" ${ui.selectedSection === g ? "selected" : ""}>${esc(g)} (${cnt} Qs)</option>`).join("")}
               </select>
             </div>`
          : ""
      }

      ${cardHtml}
    `;

    // Bindings
    document.getElementById("nudgeStoryBtn")?.addEventListener("click", () => matchingLesson && openLessonStudio(matchingLesson.id, 1));
    document.getElementById("nudgeCalmBtn")?.addEventListener("click", () => {
      ui.consecutiveWrong = 0;
      openCalmModal();
    });
    document.querySelectorAll("[data-tier]").forEach((btn) => {
      btn.addEventListener("click", () => {
        ui.practiceMode = "deck";
        ui.difficultyTier = btn.dataset.tier;
        if (ui.difficultyTier === "Foundation") ui.selectedDeck = "all";
        ui.selectedSection = "ALL";
        ui.qIndex = 0;
        render();
      });
    });
    document.getElementById("modeToday15")?.addEventListener("click", () => {
      ui.practiceMode = "today15";
      ui.todayQueue = buildToday15Queue();
      ui.qIndex = 0;
      render();
    });
    document.getElementById("modeMistakes")?.addEventListener("click", () => {
      ui.practiceMode = "mistakes";
      ui.qIndex = 0;
      render();
    });
    document.getElementById("modeBookmarks")?.addEventListener("click", () => {
      ui.practiceMode = "bookmarks";
      ui.qIndex = 0;
      render();
    });
    document.getElementById("resetToFndBtn")?.addEventListener("click", () => {
      ui.practiceMode = "deck";
      ui.selectedDeck = "foundation_warmup";
      ui.difficultyTier = "Foundation";
      ui.selectedSection = "ALL";
      ui.qIndex = 0;
      render();
    });
    document.getElementById("resetToAllTierBtn")?.addEventListener("click", () => {
      ui.practiceMode = "deck";
      ui.difficultyTier = "ALL";
      ui.selectedSection = "ALL";
      ui.qIndex = 0;
      render();
    });
    document.querySelectorAll("[data-deck]").forEach((btn) => {
      btn.addEventListener("click", () => {
        ui.practiceMode = "deck";
        ui.selectedDeck = btn.dataset.deck;
        if (ui.selectedDeck === "foundation_warmup") ui.difficultyTier = "Foundation";
        else if (ui.selectedDeck !== "all" && ui.difficultyTier === "Foundation") ui.difficultyTier = "ALL";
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
      document.getElementById("listenMcqBtn")?.addEventListener("click", () => {
        if (window.speechSynthesis?.speaking) {
          stopSpeaking();
          showToast("Stopped reading");
        } else {
          const att = state.attempts[q.id];
          speakCalmly(att ? `${q.question}. Explanation: ${q.explanation}` : q.question);
        }
      });
      document.getElementById("clueBtn")?.addEventListener("click", () => {
        ui.cluesRevealed[q.id] = true;
        render();
      });
      document.getElementById("elimBtn")?.addEventListener("click", () => apply5050(q));
      document.getElementById("openStoryForQBtn")?.addEventListener("click", () => matchingLesson && openLessonStudio(matchingLesson.id, 1));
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
        state.doubts.push({ id: "D_" + Date.now(), qid: q.id, topic: q.topic, date: todayStr(), note, resolved: false });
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
          state.feedbackRatings[q.id] = { rating: r, topic: q.topic, subject: q.subject, ts: new Date().toISOString() };
          logLifetimeEvent("feedback_rating", q.id, `${r} (${q.topic})`);
          saveState(true);
          showToast(r === "confusing" ? "Flagged Confusing — Mentor will simplify this!" : "Feedback saved");
          render();
        });
      });
      document.getElementById("prevQBtn")?.addEventListener("click", () => {
        if (ui.qIndex > 0) {
          stopSpeaking();
          ui.qIndex--;
          ui.showDoubtFor = null;
          render();
        }
      });
      document.getElementById("nextQBtn")?.addEventListener("click", () => {
        if (ui.qIndex < pool.length - 1) {
          stopSpeaking();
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
    ui.consecutiveWrong = correct ? 0 : ui.consecutiveWrong + 1;
    const now = new Date().toISOString();
    const prev = state.attempts[q.id];
    state.attempts[q.id] = { correct, selected: optIdx, attemptsCount: (prev?.attemptsCount || 0) + 1, ts: now };
    state.wrongIds = state.wrongIds || [];
    if (!correct && !state.wrongIds.includes(q.id)) state.wrongIds.push(q.id);
    else if (correct) state.wrongIds = state.wrongIds.filter((id) => id !== q.id);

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
    const seed = q.id.charCodeAt(q.id.length - 1) % wrongs.length;
    ui.eliminated[q.id] = [wrongs[seed], wrongs[(seed + 1) % wrongs.length]];
    render();
  }

  /* ---------------------- TAB 3: TOOLS & MOCKS ---------------------- */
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
    return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  }

  function submitActiveMock() {
    const m = ui.activeMock;
    if (!m) return;
    clearInterval(m.timer);
    let score = 0;
    const subjectStats = {};
    for (const q of m.qs) {
      const ok = m.answers[q.id] === q.answerIndex;
      if (ok) score++;
      const sub = q.subject || "General";
      subjectStats[sub] = subjectStats[sub] || { correct: 0, total: 0 };
      subjectStats[sub].total += 1;
      if (ok) subjectStats[sub].correct += 1;
    }
    const total = m.qs.length;
    const pct = total ? Math.round((score / total) * 100) : 0;
    const rec = { id: `${m.id}_${Date.now()}`, title: m.title, date: new Date().toISOString(), score, total, pct, durationSec: Math.round((Date.now() - m.startedAt) / 1000), subjectStats };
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

  function renderTools(container) {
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
            ? `<div class="card"><div class="small muted">Attempt every question — JPSC Prelims has ZERO negative marking.</div>
               <div class="omr-grid">${m.qs.map((item, i) => `<button type="button" class="omr-cell ${m.answers[item.id] !== undefined ? "answered" : ""} ${i === m.idx ? "current" : ""}" data-omr="${i}">${i + 1}</button>`).join("")}</div></div>`
            : ""
        }
        <article class="mcq-card">
          <div class="mcq-top"><div class="mcq-meta"><span class="meta-tag accent">${esc(q.subject)}</span><span class="meta-tag">${esc(q.topic)}</span></div></div>
          <p class="mcq-stem">${esc(q.question)}</p>
          <div class="options-stack">${q.options.map((opt, i) => `<button type="button" class="opt-btn ${m.answers[q.id] === i ? "selected-mock" : ""}" data-mopt="${i}"><span class="opt-letter">${letters[i]}</span><span>${esc(opt)}</span></button>`).join("")}</div>
          <div class="mcq-actions">
            <button type="button" class="ghost-btn" id="mPrevBtn" ${m.idx === 0 ? "disabled" : ""}>Previous</button>
            <button type="button" class="btn primary" id="mNextBtn">${m.idx >= m.qs.length - 1 ? "Review & Submit" : "Next"}</button>
          </div>
        </article>`;

      document.querySelectorAll("[data-mopt]").forEach((btn) => btn.addEventListener("click", () => { m.answers[q.id] = Number(btn.dataset.mopt); render(); }));
      document.getElementById("toggleOmrBtn")?.addEventListener("click", () => { m.showOmr = !m.showOmr; render(); });
      document.querySelectorAll("[data-omr]").forEach((btn) => btn.addEventListener("click", () => { m.idx = Number(btn.dataset.omr); render(); }));
      document.getElementById("mPrevBtn")?.addEventListener("click", () => { if (m.idx > 0) { m.idx--; render(); } });
      document.getElementById("mNextBtn")?.addEventListener("click", () => { if (m.idx < m.qs.length - 1) { m.idx++; render(); } else submitActiveMock(); });
      document.getElementById("finishMockBtn")?.addEventListener("click", () => {
        const un = m.qs.length - Object.keys(m.answers).length;
        if (un > 0 && !confirm(`${un} unanswered — remember JPSC has ZERO negative marking! Submit anyway?`)) return;
        submitActiveMock();
      });
      return;
    }

    if (ui.mockReview) {
      const { rec, qs, answers } = ui.mockReview;
      const letters = ["A", "B", "C", "D"];
      container.innerHTML = `
        <div class="page-head">
          <div><div class="eyebrow">Mock Result &amp; Review</div><h1>${rec.score} / ${rec.total} (${rec.pct}%)</h1></div>
          <button type="button" class="ghost-btn" id="closeReviewBtn">Back to Tools</button>
        </div>
        <section class="card"><h2>Subject-Wise Accuracy</h2>
          ${Object.entries(rec.subjectStats || {}).map(([sub, v]) => {
            const p = v.total ? Math.round((v.correct / v.total) * 100) : 0;
            return `<div class="bar-row"><div class="bar-head"><span>${esc(sub)}</span><span>${v.correct}/${v.total} (${p}%)</span></div><div class="bar-track"><div class="bar-fill" style="width:${p}%"></div></div></div>`;
          }).join("")}
        </section>
        ${qs.map((q, i) => {
          const sel = answers[q.id];
          const ok = sel === q.answerIndex;
          return `<section class="card"><div class="card-row"><span class="meta-tag ${ok ? "" : "accent"}">Q${i + 1} · ${ok ? "Correct" : "Review"}</span><span class="muted small">${esc(q.oldLawRef)} → ${esc(q.newLawRef)}</span></div>
            <p style="font-weight:500;margin:8px 0">${esc(q.question)}</p>
            <div class="small" style="color:${ok ? "var(--ok)" : "var(--err)"}">Your pick: ${sel !== undefined ? `(${letters[sel]}) ${esc(q.options[sel])}` : "Unanswered"} · Correct: (${letters[q.answerIndex]}) ${esc(q.options[q.answerIndex])}</div>
            <p class="small muted mt-8" style="margin-bottom:0">${esc(q.explanation)}</p></section>`;
        }).join("")}`;
      document.getElementById("closeReviewBtn")?.addEventListener("click", () => { ui.mockReview = null; render(); });
      return;
    }

    const subTabs = [
      { id: "mocks", label: "Mocks" },
      { id: "match", label: "Story Match" },
      { id: "dictionary", label: "Dictionary (50)" },
      { id: "bridge", label: "Law Bridge (60)" },
      { id: "flashcards", label: "Flashcards (60)" },
      { id: "mains", label: "Mains IRAC" },
      { id: "blueprint", label: "10K & PYQs" },
    ];

    let inner = "";
    if (ui.toolsSub === "mocks") {
      const hist = (state.mockHistory || []).slice().reverse();
      inner = `
        <section class="card"><div class="card-row"><div><h3>Mock Test 1 — Foundation Confidence Builder</h3><p class="lead">50 exclusive questions · 60 min · Zero negative marking.</p></div><button type="button" class="btn primary" id="startM1">Begin Mock 1</button></div></section>
        <section class="card"><div class="card-row"><div><h3>Mock Test 2 — 10-Yr JPSC Pattern &amp; New Sanhitas</h3><p class="lead">50 exclusive questions · 60 min · BNS/BNSS/BSA transitions.</p></div><button type="button" class="btn primary" id="startM2">Begin Mock 2</button></div></section>
        <section class="card"><div class="card-row"><div><h3>Full JPSC Civil Judge Prelims Simulator</h3><p class="lead">100 exclusive questions · 120 min · Real exam rhythm (Calm target: 68–75%).</p></div><button type="button" class="ghost-btn" id="startFull">Begin 100-Q</button></div></section>
        <section class="card"><h2>Past Mock Attempts (${hist.length})</h2>
          ${!hist.length ? '<p class="lead">Take Mock 1 calmly whenever you feel ready after completing Lessons 1–10!</p>' : hist.map((h) => `<div class="list-item"><div><div style="font-weight:500">${esc(h.title)}</div><div class="muted small">${String(h.date || "").slice(0, 10)} · ${Math.round((h.durationSec || 0) / 60)} min</div></div><span class="meta-tag accent">${h.score}/${h.total} (${h.pct}%)</span></div>`).join("")}
        </section>`;
    } else if (ui.toolsSub === "match") {
      const round = MATCH_ROUNDS[ui.matchRoundIdx] || MATCH_ROUNDS[0];
      const pairs = round?.pairs || [];
      // Deterministic reversed/interleaved order for right column
      const rulesOrdered = [...pairs].sort((a, b) => a.rule.localeCompare(b.rule));
      const allDone = pairs.every((p) => ui.matchSolved.has(p.id));
      inner = `
        <section class="card">
          <div class="card-row">
            <div><div class="eyebrow">Playful Confidence Builder · Zero Timer</div><h2>${esc(round?.title || "Story-to-Section Match")}</h2></div>
            <div class="gap-row">
              ${MATCH_ROUNDS.map((r, i) => `<button type="button" class="pill-btn ${i === ui.matchRoundIdx ? "active" : ""}" data-mround="${i}">Round ${i + 1}</button>`).join("")}
            </div>
          </div>
          <p class="lead" style="margin-bottom:14px">Tap an everyday Ranchi story on the left, then tap the matching legal rule on the right!</p>
          ${allDone ? `<div class="remedial-box ok-box" style="margin-bottom:14px"><div class="remedial-title">Round Cleared — Your Legal Instinct Is Growing Strong!</div><button type="button" class="btn primary mt-8" id="nextMatchRoundBtn">${ui.matchRoundIdx < MATCH_ROUNDS.length - 1 ? "Play Next Round →" : "Replay Round 1"}</button></div>` : ""}
          <div class="match-grid">
            <div class="match-col">
              <div class="sheet-label">1. Real-Life Story</div>
              ${pairs.map((p) => {
                const done = ui.matchSolved.has(p.id);
                const sel = ui.matchSelectedStory === p.id;
                return `<button type="button" class="match-tile ${done ? "matched" : sel ? "selected" : ""}" data-mstory="${p.id}" ${done ? "disabled" : ""}>${done ? "✓ " : ""}${esc(p.story)}</button>`;
              }).join("")}
            </div>
            <div class="match-col">
              <div class="sheet-label">2. Matching Legal Rule</div>
              ${rulesOrdered.map((p) => {
                const done = ui.matchSolved.has(p.id);
                const wf = ui.matchWrongFlash === p.id;
                return `<button type="button" class="match-tile ${done ? "matched" : wf ? "wrong-flash" : ""}" data-mrule="${p.id}" ${done ? "disabled" : ""}>${done ? "✓ " : ""}${esc(p.rule)}</button>`;
              }).join("")}
            </div>
          </div>
        </section>`;
    } else if (ui.toolsSub === "dictionary") {
      const q = ui.dictQuery.trim().toLowerCase();
      const rows = GLOSSARY.filter((g) => !q || `${g.term} ${g.act} ${g.plain} ${g.example}`.toLowerCase().includes(q));
      inner = `
        <section class="card">
          <div class="eyebrow">Zero Jargon Fear · 50 Plain-English Legal Terms</div>
          <h2>Plain Legal Dictionary</h2>
          <input type="search" class="clean-input mt-8" id="dictSearch" value="${esc(ui.dictQuery)}" placeholder="Search any scary word e.g. Res Judicata, Caveat, Cognizance, Estoppel, Hiba..." />
          <div class="mt-12">
            ${rows.map((g) => `<div class="list-item"><div><div style="font-weight:600;color:var(--ink)">${esc(g.term)} <span class="meta-tag" style="margin-left:6px">${esc(g.act)}</span></div><div class="small" style="color:var(--ink-soft);margin-top:3px">${esc(g.plain)}</div><div class="small muted" style="margin-top:2px"><em>Example:</em> ${esc(g.example)}</div></div></div>`).join("")}
          </div>
        </section>`;
    } else if (ui.toolsSub === "bridge") {
      const rows = (AIDS.lawBridge || []).filter((r) => {
        const okAct = ui.bridgeAct === "ALL" || r.act.includes(ui.bridgeAct);
        const q = ui.bridgeQuery.trim().toLowerCase();
        return okAct && (!q || `${r.act} ${r.topic} ${r.oldSec} ${r.newSec} ${r.keyChange}`.toLowerCase().includes(q));
      });
      inner = `
        <section class="card">
          <h2>BNS / BNSS / BSA 2023 ↔ Old Criminal Laws</h2>
          <div class="select-bar mt-8">
            <input type="search" class="clean-input" id="bridgeSearch" style="flex:1;min-width:200px" value="${esc(ui.bridgeQuery)}" placeholder="Search 438, Zero FIR, murder, 65B, snatching..." />
            <div class="seg-control">${["ALL", "BNS", "BNSS", "BSA"].map((a) => `<button type="button" class="${ui.bridgeAct === a ? "active" : ""}" data-bridge-act="${a}">${a}</button>`).join("")}</div>
          </div>
          <div style="overflow-x:auto"><table class="clean-table"><thead><tr><th>Topic</th><th>Old Law</th><th>New 2023</th><th>Key Shift</th></tr></thead>
            <tbody>${rows.map((r) => `<tr><td><strong>${esc(r.topic)}</strong><div class="muted small">${esc(r.act)}</div></td><td class="mono">${esc(r.oldSec)}</td><td class="mono" style="color:var(--accent);font-weight:600">${esc(r.newSec)}</td><td class="small">${esc(r.keyChange)}</td></tr>`).join("")}</tbody>
          </table></div>
        </section>`;
    } else if (ui.toolsSub === "flashcards") {
      const cards = AIDS.flashcards || [];
      if (ui.flashIdx >= cards.length) ui.flashIdx = 0;
      const fc = cards[ui.flashIdx];
      const mastered = (state.flashMastered || []).includes(fc?.id);
      inner = fc
        ? `<section class="card"><div class="card-row"><span class="meta-tag accent">${esc(fc.category)}</span><span class="muted small">Card ${ui.flashIdx + 1}/${cards.length} · ${(state.flashMastered || []).length} mastered</span></div>
           <div class="flashcard" id="flashCardBox"><div class="eyebrow">${ui.flashFlipped ? "Answer & Statutory Rule" : "Tap Card to Reveal"}</div><div style="font-size:19px;font-weight:500;max-width:560px;line-height:1.5">${esc(ui.flashFlipped ? fc.back : fc.front)}</div></div>
           <div class="card-row"><button type="button" class="ghost-btn" id="fcPrev" ${ui.flashIdx === 0 ? "disabled" : ""}>Previous</button><button type="button" class="pill-btn ${mastered ? "active" : ""}" id="fcMaster">${mastered ? "Mastered ✓" : "Mark Mastered"}</button><button type="button" class="btn primary" id="fcNext" ${ui.flashIdx >= cards.length - 1 ? "disabled" : ""}>Next</button></div></section>`
        : "";
    } else if (ui.toolsSub === "mains") {
      inner = (AIDS.mainsTrainer || []).map((m) => `
        <section class="card">
          <div class="card-row"><span class="meta-tag accent">${esc(m.paper)}</span><span class="muted small">${m.marks} Marks</span></div>
          <h3 class="mt-8">${esc(m.prompt)}</h3>
          <ul class="small" style="margin:8px 0 12px;padding-left:18px;color:var(--ink-soft)">${(m.iracOutline || []).map((pt) => `<li style="margin-bottom:3px">${esc(pt)}</li>`).join("")}</ul>
          <textarea class="clean-textarea" rows="3" data-mains-id="${esc(m.id)}" placeholder="Write your calm IRAC bullet draft (auto-saved)...">${esc(state.mainsDrafts?.[m.id] || "")}</textarea>
        </section>`).join("");
    } else if (ui.toolsSub === "blueprint") {
      const roadmap = AIDS.compendiumRoadmap || {};
      const arch = AIDS.officialArchive;
      inner = `
        <section class="card">
          <div class="eyebrow">100% Public-Domain Architecture</div>
          <h2>10,000-Question Compendium (600 Live Today)</h2>
          <p class="lead" style="margin-bottom:12px">${esc(roadmap.publicDomainGuarantee || "")}</p>
          <div style="overflow-x:auto"><table class="clean-table"><thead><tr><th>Volume</th><th>Syllabus Scope</th><th>10K Target</th><th>Live</th></tr></thead>
            <tbody>${(roadmap.volumes || []).map((v) => `<tr><td><strong>${esc(v.vol)}</strong></td><td>${esc(v.act)}</td><td>${v.target.toLocaleString()}</td><td><button type="button" class="pill-btn" data-jump-deck="${esc(v.deck)}">${v.live} Qs →</button></td></tr>`).join("")}</tbody>
          </table></div>
        </section>
        ${arch ? `<section class="card"><div class="eyebrow">Verified Official JPSC Papers (2012–2025)</div><h2>${arch.summary.verifiedPdfs} Official PDFs (${arch.summary.totalPages} Pages)</h2><div style="max-height:360px;overflow-y:auto">${(arch.files || []).slice(0, 30).map((f) => `<div class="list-item"><div><div class="small" style="font-weight:500">${esc(f.examName)}</div><div class="muted" style="font-size:12px">${esc(f.yearLabel)} · ${esc(f.subjectFile)} · ${f.pages} pp</div></div><a class="pill-btn" href="${esc(f.jpscUrl)}" target="_blank" rel="noopener">Official PDF</a></div>`).join("")}</div></section>` : ""}`;
    }

    container.innerHTML = `
      <div class="page-head">
        <div><div class="eyebrow">Engaging Aids &amp; Exam Simulators</div><h1>Tools &amp; Mocks</h1></div>
        <div class="seg-control">${subTabs.map((s) => `<button type="button" class="${ui.toolsSub === s.id ? "active" : ""}" data-tsub="${s.id}">${esc(s.label)}</button>`).join("")}</div>
      </div>
      ${inner}`;

    document.querySelectorAll("[data-tsub]").forEach((btn) => btn.addEventListener("click", () => { ui.toolsSub = btn.dataset.tsub; render(); }));
    document.getElementById("startM1")?.addEventListener("click", () => startMock("mock1", "Mock 1: Foundation", MOCK1_QS, 3600));
    document.getElementById("startM2")?.addEventListener("click", () => startMock("mock2", "Mock 2: JPSC Pattern", MOCK2_QS, 3600));
    document.getElementById("startFull")?.addEventListener("click", () => startMock("full100", "Full 100-Q JPSC Simulator", [...MOCK1_QS, ...MOCK2_QS], 7200));
    document.querySelectorAll("[data-jump-deck]").forEach((btn) => btn.addEventListener("click", () => jumpToDeckPractice(btn.dataset.jumpDeck, "ALL")));

    // Match game bindings
    document.querySelectorAll("[data-mround]").forEach((btn) => btn.addEventListener("click", () => { ui.matchRoundIdx = Number(btn.dataset.mround); ui.matchSelectedStory = null; ui.matchSolved = new Set(); render(); }));
    document.getElementById("nextMatchRoundBtn")?.addEventListener("click", () => { ui.matchRoundIdx = (ui.matchRoundIdx + 1) % MATCH_ROUNDS.length; ui.matchSelectedStory = null; ui.matchSolved = new Set(); render(); });
    document.querySelectorAll("[data-mstory]").forEach((btn) => btn.addEventListener("click", () => { ui.matchSelectedStory = btn.dataset.mstory; ui.matchWrongFlash = null; render(); }));
    document.querySelectorAll("[data-mrule]").forEach((btn) => btn.addEventListener("click", () => {
      if (!ui.matchSelectedStory) return showToast("First tap a real-life story on the left");
      if (btn.dataset.mrule === ui.matchSelectedStory) {
        ui.matchSolved.add(ui.matchSelectedStory);
        ui.matchSelectedStory = null;
        touchStreak();
        logLifetimeEvent("story_match", btn.dataset.mrule, "matched");
        saveState(true);
        showToast("Perfect match!");
        render();
      } else {
        ui.matchWrongFlash = btn.dataset.mrule;
        showToast("Close! Re-read the story gently and try another rule");
        render();
      }
    }));

    // Dictionary search
    const ds = document.getElementById("dictSearch");
    if (ds) {
      ds.addEventListener("input", (e) => {
        ui.dictQuery = e.target.value;
        render();
        const n = document.getElementById("dictSearch");
        if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); }
      });
    }
    // Bridge search
    const bs = document.getElementById("bridgeSearch");
    if (bs) {
      bs.addEventListener("input", (e) => {
        ui.bridgeQuery = e.target.value;
        render();
        const n = document.getElementById("bridgeSearch");
        if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); }
      });
    }
    document.querySelectorAll("[data-bridge-act]").forEach((btn) => btn.addEventListener("click", () => { ui.bridgeAct = btn.dataset.bridgeAct; render(); }));
    // Flashcards
    document.getElementById("flashCardBox")?.addEventListener("click", () => { ui.flashFlipped = !ui.flashFlipped; render(); });
    document.getElementById("fcPrev")?.addEventListener("click", () => { if (ui.flashIdx > 0) { ui.flashIdx--; ui.flashFlipped = false; render(); } });
    document.getElementById("fcNext")?.addEventListener("click", () => { ui.flashIdx++; ui.flashFlipped = false; render(); });
    document.getElementById("fcMaster")?.addEventListener("click", () => {
      const fc = (AIDS.flashcards || [])[ui.flashIdx];
      if (!fc) return;
      state.flashMastered = state.flashMastered || [];
      if (state.flashMastered.includes(fc.id)) state.flashMastered = state.flashMastered.filter((x) => x !== fc.id);
      else { state.flashMastered.push(fc.id); touchStreak(); logLifetimeEvent("flashcard_mastered", fc.id, fc.category); }
      saveState(true);
      render();
    });
    // Mains drafts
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

  /* ---------------------- TAB 4: PROGRESS & LIFETIME CLOUD SYNC ---------------------- */
  function renderProgress(container) {
    const stats = computeSummaryStats();
    const paired = isCloudConfigured();
    const devices = Object.entries(state.devices || {});
    const timeline = (state.lifetimeLog || []).slice(-18).reverse();
    const confusing = Object.entries(state.feedbackRatings || {}).filter(([, v]) => v?.rating === "confusing");

    container.innerHTML = `
      <div class="page-head">
        <div><div class="eyebrow">Lifetime Learning Record · Ranchi ↔ Kolkata</div><h1>Progress &amp; Cloud Sync</h1></div>
        <button type="button" class="btn primary" id="syncNowBtn">${paired ? "Sync Now" : "Pair Cloud Below"}</button>
      </div>

      <div class="kpi-grid">
        <div class="kpi-card"><div class="kpi-val">${stats.lessonsCompleted}<span class="muted" style="font-size:15px">/20</span></div><div class="kpi-label">Lessons Completed</div></div>
        <div class="kpi-card"><div class="kpi-val">${stats.videoQuizzesPassed}<span class="muted" style="font-size:15px">/60</span></div><div class="kpi-label">Video Checks Passed</div></div>
        <div class="kpi-card"><div class="kpi-val">${stats.totalAttempted}<span class="muted" style="font-size:15px">/${stats.totalPracticeBank}</span></div><div class="kpi-label">MCQs Practiced (${stats.acc}%)</div></div>
        <div class="kpi-card"><div class="kpi-val">${state.streak?.count || 0}d</div><div class="kpi-label">Study Streak</div></div>
      </div>

      ${
        liveCoachNote
          ? `<section class="card">
               <div class="eyebrow">${esc(liveCoachNote.coachName || "Kolkata Judiciary Mentor")}</div>
               <h2>${esc(liveCoachNote.headline || "")}</h2>
               <p class="small" style="color:var(--ink-soft);margin:4px 0 0">${esc(liveCoachNote.message || "")}</p>
               ${(liveCoachNote.doubtReplies || []).map((r) => `<div class="hook-line mt-8"><strong>Reply (${esc(r.qid || "Doubt")}):</strong> ${esc(r.reply || "")}</div>`).join("")}
             </section>`
          : ""
      }

      <section class="card">
        <div class="card-row" style="margin-bottom:8px"><h2>Act-Wise Mastery (500 Practice MCQs)</h2><span class="muted small">Tap any act to practice</span></div>
        ${Object.entries(stats.byDeck)
          .map(([id, v]) => `<div class="bar-row" style="cursor:pointer" data-jump-deck="${id}"><div class="bar-head"><span>${esc(v.label)}</span><span class="muted">${v.attempted}/${v.total} · <strong style="color:var(--ink)">${v.pct}%</strong></span></div><div class="bar-track"><div class="bar-fill" style="width:${v.total ? Math.round((v.attempted / v.total) * 100) : 0}%"></div></div></div>`)
          .join("")}
      </section>

      <section class="card">
        <div class="card-row">
          <div><div class="eyebrow">Cross-City Internet Sync (Any Wi-Fi / 5G)</div><h2>Connect Samsung S23, OnePlus Pad &amp; Mac Mini M1</h2></div>
          <span class="meta-tag ${paired ? "accent" : ""}">${paired ? "Connected" : "Not Paired Yet"}</span>
        </div>
        <p class="lead" style="margin-bottom:14px">
          Paste the private <code>NP-PAIR-...</code> code from Vikas once on each device. Every video quiz, clarification pop-up, MCQ attempt, and feedback rating syncs live across Ranchi and Kolkata forever.
        </p>
        <div class="select-bar">
          <input type="text" class="clean-input" id="deviceLabelInput" value="${esc(prefs.deviceLabel)}" placeholder="Device name (Samsung S23, OnePlus Pad, Mac Mini M1)" style="max-width:260px" />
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
        ${devices.length ? `<div class="mt-16"><div class="sheet-label">Linked Devices Seen</div>${devices.map(([, d]) => `<div class="list-item"><span class="small">${esc(d.label)}</span><span class="muted small">${String(d.lastSeen || "").slice(0, 16).replace("T", " ")}</span></div>`).join("")}</div>` : ""}
      </section>

      <section class="card">
        <div class="card-row"><h2>Flagged 'Confusing' for Mentor (${confusing.length})</h2><span class="muted small">Auto-reported to Kolkata</span></div>
        ${!confusing.length ? '<p class="lead">Tap "Confusing" after any question — Kolkata Mentor gets notified immediately to simplify that topic for you.</p>' : confusing.slice(0, 10).map(([qid, v]) => `<div class="list-item"><div><div class="small" style="font-weight:500">${esc(qid)} · ${esc(v.topic || "")}</div><div class="muted" style="font-size:12px">${esc(v.subject || "")}</div></div><span class="meta-tag">Queued</span></div>`).join("")}
      </section>

      <section class="card">
        <h2>Lifetime Activity Timeline (${stats.lifetimeEventsCount} total)</h2>
        ${!timeline.length ? '<p class="lead">Your permanent timeline starts recording gently from your very first lesson or tap.</p>' : timeline.map((ev) => `<div class="list-item"><div><div class="small"><strong>${esc(ev.type.replace(/_/g, " "))}</strong> · ${esc(ev.ref || "")}</div><div class="muted" style="font-size:12px">${esc(ev.device || "")} · ${esc(ev.detail || "")}</div></div><span class="muted mono">${String(ev.ts || "").slice(5, 16).replace("T", " ")}</span></div>`).join("")}
      </section>`;

    document.getElementById("syncNowBtn")?.addEventListener("click", () => (isCloudConfigured() ? runCloudSync(false) : document.getElementById("pairCodeInput")?.focus()));
    document.querySelectorAll("[data-jump-deck]").forEach((el) => el.addEventListener("click", () => jumpToDeckPractice(el.dataset.jumpDeck, el.dataset.jumpDeck === "foundation_warmup" ? "Foundation" : "ALL")));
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
      try {
        const parsed = decodePairingCode(document.getElementById("pairCodeInput")?.value || "");
        if (parsed.gistId) cloud.gistId = parsed.gistId;
        if (parsed.token) cloud.token = parsed.token;
        if (parsed.sbUrl) cloud.sbUrl = parsed.sbUrl;
        if (parsed.sbKey) cloud.sbKey = parsed.sbKey;
        if (parsed.sbSecret) cloud.sbSecret = parsed.sbSecret;
        saveCloud();
        showToast("Paired! Syncing across Ranchi & Kolkata...");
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
      try { await navigator.clipboard.writeText(code); showToast("WhatsApp SyncCode copied"); }
      catch { prompt("Copy SyncCode:", code); }
    });
    document.getElementById("exportJsonBtn")?.addEventListener("click", () => {
      const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), state }, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `nyayapath-lifetime-${todayStr()}.json`;
      a.click();
    });
  }

  /* ---------------------- Master Render & Global Chrome ---------------------- */
  function render() {
    const main = document.getElementById("appMain");
    if (!main) return;
    if (ui.tab === "learn") renderLearn(main);
    else if (ui.tab === "practice") renderPractice(main);
    else if (ui.tab === "tools") renderTools(main);
    else renderProgress(main);
    updateChromeMetrics();
    updateSyncIndicators();
  }

  function setupGlobalChrome() {
    const readerBd = document.getElementById("readerBackdrop");
    const openReader = () => { readerBd.hidden = false; applyThemeAndFont(); };
    const closeReader = () => { readerBd.hidden = true; };
    document.getElementById("topReaderBtn")?.addEventListener("click", openReader);
    document.getElementById("sideReaderBtn")?.addEventListener("click", openReader);
    document.getElementById("closeReaderBtn")?.addEventListener("click", closeReader);
    readerBd?.addEventListener("click", (e) => { if (e.target === readerBd) closeReader(); });

    document.getElementById("topCalmBtn")?.addEventListener("click", openCalmModal);
    document.getElementById("sideCalmBtn")?.addEventListener("click", openCalmModal);
    document.getElementById("closeCalmBtn")?.addEventListener("click", closeCalmModal);
    document.getElementById("calmDoneBtn")?.addEventListener("click", closeCalmModal);
    document.getElementById("calmBackdrop")?.addEventListener("click", (e) => { if (e.target.id === "calmBackdrop") closeCalmModal(); });

    document.getElementById("vqSkipBtn")?.addEventListener("click", () => {
      document.getElementById("videoQuizBackdrop").hidden = true;
      if (ui.activeVideoEl) ui.activeVideoEl.play().catch(() => {});
    });

    document.querySelectorAll("[data-theme-pick]").forEach((btn) => btn.addEventListener("click", () => { prefs.theme = btn.dataset.themePick; savePrefs(); }));
    document.querySelectorAll("[data-font-pick]").forEach((btn) => btn.addEventListener("click", () => { prefs.font = btn.dataset.fontPick; savePrefs(); }));

    document.getElementById("topSyncChip")?.addEventListener("click", () => {
      if (isCloudConfigured()) runCloudSync(false);
      else { ui.tab = "progress"; renderNavs(); render(); }
    });

    document.getElementById("closeLightboxBtn")?.addEventListener("click", () => {
      document.getElementById("lightbox").hidden = true;
    });

    // Mac Mini M1 Keyboard Shortcuts
    document.addEventListener("keydown", (e) => {
      const tag = (e.target?.tagName || "").toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select") return;
      if (e.key === "Escape") {
        readerBd.hidden = true;
        closeCalmModal();
        document.getElementById("lightbox").hidden = true;
        document.getElementById("videoQuizBackdrop").hidden = true;
        return;
      }
      if (ui.tab !== "practice") return;
      const pool = getActivePracticeQuestions();
      const q = pool[ui.qIndex];
      if (!q) return;
      if (["1", "2", "3", "4"].includes(e.key) && !state.attempts[q.id]) answerPracticeQuestion(q, Number(e.key) - 1);
      else if (e.key === "ArrowRight" && ui.qIndex < pool.length - 1) { ui.qIndex++; ui.showDoubtFor = null; render(); }
      else if (e.key === "ArrowLeft" && ui.qIndex > 0) { ui.qIndex--; ui.showDoubtFor = null; render(); }
      else if (e.key.toLowerCase() === "h" && !state.attempts[q.id]) { ui.cluesRevealed[q.id] = true; render(); }
      else if (e.key.toLowerCase() === "e" && !state.attempts[q.id]) apply5050(q);
      else if (e.key.toLowerCase() === "b") toggleBookmark(q.id);
    });

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("sw.js").catch(() => {});
    }
  }

  applyThemeAndFont();
  setupGlobalChrome();
  renderNavs();
  render();

  if (isCloudConfigured()) {
    setTimeout(() => runCloudSync(true), 1200);
  }
})();
