(function () {
  "use strict";

  const BANK = window.NYAYA_BANK || { summary: {}, questions: [] };
  const AIDS = window.NYAYA_AIDS || {};
  let COACH_FEED = window.NYAYA_COACH_FEED || {};

  const STATE_KEY = "nyayapath_state_v1";
  const SYNC_CFG_KEY = "nyayapath_sync_cfg_v1";
  const THEME_KEY = "nyayapath_theme_v1";

  const DECKS = [
    { id: "sprint15", label: "Today's 15-Q Sprint", kind: "smart" },
    { id: "cpc", label: "CPC (45)", kind: "deck" },
    { id: "bnss_crpc", label: "BNSS/CrPC (45)", kind: "deck" },
    { id: "bns_ipc", label: "BNS/IPC (45)", kind: "deck" },
    { id: "bsa_iea", label: "BSA/IEA (40)", kind: "deck" },
    { id: "contract", label: "Contract (35)", kind: "deck" },
    { id: "english", label: "English (20)", kind: "deck" },
    { id: "gk_jharkhand", label: "GK/Jharkhand (20)", kind: "deck" },
    { id: "mistakes", label: "Mistakes Vault", kind: "vault" },
    { id: "bookmarks", label: "Saved", kind: "bookmarks" }
  ];

  const PRACTICE_QS = (BANK.questions || []).filter((q) => q.mode === "practice");
  const MOCK1_QS = (BANK.questions || []).filter((q) => q.mode === "mock1");
  const MOCK2_QS = (BANK.questions || []).filter((q) => q.mode === "mock2");
  const BY_ID = Object.fromEntries((BANK.questions || []).map((q) => [q.id, q]));

  function defaultState() {
    return {
      attempts: {},
      wrongIds: [],
      bookmarks: [],
      mockHistory: [],
      flashMastered: [],
      mainsDrafts: {},
      dissertationChecks: {},
      courtDiary: [],
      doubts: [],
      collegeRequests: [],
      streak: { count: 0, lastDate: "" },
      lastActiveAt: null,
      lastSyncedAt: null
    };
  }

  function loadJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
    } catch {
      return fallback;
    }
  }

  let state = loadJson(STATE_KEY, defaultState());
  let syncCfg = loadJson(SYNC_CFG_KEY, { gistId: "", gistToken: "", autoSyncCloud: true });

  const ui = {
    tab: "practice",
    deck: "sprint15",
    qIndex: 0,
    unattemptedOnly: false,
    fiftyMode: false,
    eliminated: {}, // { qid: [idx...] }
    sprintIds: [],
    aidSubTab: "mentality",
    bridgeFilter: "ALL",
    bridgeQuery: "",
    fcCategory: "ALL",
    fcIndex: 0,
    fcFlipped: false,
    mainsPaper: "ALL",
    activeMock: null, // { id, title, questions, answers, marked, idx, startedAt, durationSec, timerId }
    lastMockReport: null,
    syncStatus: "Local Ready",
    deferredPrompt: null
  };

  // --- Utilities ---
  function esc(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function todayIso() {
    const d = new Date();
    const off = d.getTimezoneOffset() * 60000;
    return new Date(d.getTime() - off).toISOString().slice(0, 10);
  }

  function toast(msg) {
    const el = document.getElementById("toast");
    el.textContent = msg;
    el.classList.remove("hidden");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.add("hidden"), 2800);
  }

  function saveState(triggerAutoSync = true) {
    state.lastActiveAt = new Date().toISOString();
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify(state));
    } catch {}
    updateHeaderStats();
    if (triggerAutoSync) scheduleAutoSync();
  }

  function bumpStreak() {
    const t = todayIso();
    if (state.streak.lastDate === t) return;
    const prev = state.streak.lastDate ? new Date(state.streak.lastDate + "T00:00:00") : null;
    const cur = new Date(t + "T00:00:00");
    const diffDays = prev ? Math.round((cur - prev) / 86400000) : 99;
    state.streak.count = diffDays === 1 ? (state.streak.count || 0) + 1 : 1;
    state.streak.lastDate = t;
  }

  function computeStats() {
    const entries = Object.entries(state.attempts || {});
    const totalAttempted = entries.length;
    const totalCorrect = entries.filter(([, v]) => v.correct).length;
    const acc = totalAttempted ? Math.round((totalCorrect / totalAttempted) * 100) : 0;
    const byDeck = {};
    for (const d of ["cpc", "bnss_crpc", "bns_ipc", "bsa_iea", "contract", "english", "gk_jharkhand"]) {
      const qs = PRACTICE_QS.filter((q) => q.deck === d);
      const att = qs.filter((q) => state.attempts[q.id]);
      const ok = att.filter((q) => state.attempts[q.id].correct);
      byDeck[d] = {
        total: qs.length,
        attempted: att.length,
        correct: ok.length,
        pct: att.length ? Math.round((ok.length / att.length) * 100) : 0
      };
    }
    return { totalAttempted, totalCorrect, acc, byDeck };
  }

  function updateHeaderStats() {
    const s = computeStats();
    document.getElementById("top-streak").textContent = `${state.streak.count || 0}d`;
    document.getElementById("top-accuracy").textContent = `${s.acc}% (${s.totalAttempted})`;
  }

  // --- SyncCode (RP1Z / RP1J) Encoding & Merging ---
  function bytesToB64Url(bytes) {
    let bin = "";
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  function b64UrlToBytes(str) {
    let b64 = str.replace(/-/g, "+").replace(/_/g, "/");
    while (b64.length % 4) b64 += "=";
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  async function encodeSyncCode(stObj) {
    const compact = {
      v: 1,
      ts: stObj.lastActiveAt || new Date().toISOString(),
      st: stObj.streak || { count: 0, lastDate: "" },
      a: Object.fromEntries(
        Object.entries(stObj.attempts || {}).map(([k, v]) => [
          k,
          [v.correct ? 1 : 0, v.selected, v.attemptsCount || 1, v.ts || ""]
        ])
      ),
      w: stObj.wrongIds || [],
      b: stObj.bookmarks || [],
      fm: stObj.flashMastered || [],
      mh: (stObj.mockHistory || []).map((m) => ({
        id: m.id,
        t: m.title,
        d: m.date,
        s: m.score,
        tot: m.total,
        p: m.pct,
        sec: m.durationSec,
        sub: m.subjectStats
      })),
      md: stObj.mainsDrafts || {},
      dc: stObj.dissertationChecks || {},
      cd: stObj.courtDiary || [],
      db: stObj.doubts || [],
      cr: stObj.collegeRequests || []
    };
    const jsonBytes = new TextEncoder().encode(JSON.stringify(compact));
    if (typeof CompressionStream === "function") {
      try {
        const cs = new CompressionStream("deflate-raw");
        const writer = cs.writable.getWriter();
        writer.write(jsonBytes);
        writer.close();
        const buf = await new Response(cs.readable).arrayBuffer();
        return "RP1Z-" + bytesToB64Url(new Uint8Array(buf));
      } catch {}
    }
    return "RP1J-" + bytesToB64Url(jsonBytes);
  }

  async function decodeSyncCode(code) {
    const clean = String(code || "").trim();
    if (clean.startsWith("RP1Z-")) {
      const bytes = b64UrlToBytes(clean.slice(5));
      const ds = new DecompressionStream("deflate-raw");
      const writer = ds.writable.getWriter();
      writer.write(bytes);
      writer.close();
      const txt = await new Response(ds.readable).text();
      return JSON.parse(txt);
    }
    if (clean.startsWith("RP1J-")) {
      const bytes = b64UrlToBytes(clean.slice(5));
      return JSON.parse(new TextDecoder().decode(bytes));
    }
    throw new Error("Invalid SyncCode format");
  }

  function mergeSnapshot(incoming) {
    if (!incoming || typeof incoming !== "object") return;
    // Handle compact or full state shape
    if (incoming.v === 1 && incoming.a) {
      for (const [qid, arr] of Object.entries(incoming.a)) {
        const cur = state.attempts[qid];
        const ts = arr[3] || "";
        if (!cur || ts > (cur.ts || "")) {
          state.attempts[qid] = {
            correct: Boolean(arr[0]),
            selected: arr[1],
            attemptsCount: arr[2] || 1,
            ts
          };
        }
      }
      state.wrongIds = [...new Set([...(state.wrongIds || []), ...(incoming.w || [])])];
      state.bookmarks = [...new Set([...(state.bookmarks || []), ...(incoming.b || [])])];
      state.flashMastered = [...new Set([...(state.flashMastered || []), ...(incoming.fm || [])])];
      if (incoming.st && (incoming.st.count || 0) > (state.streak.count || 0)) state.streak = incoming.st;
      state.mainsDrafts = { ...(state.mainsDrafts || {}), ...(incoming.md || {}) };
      state.dissertationChecks = { ...(state.dissertationChecks || {}), ...(incoming.dc || {}) };
      const mergeById = (a, b) => {
        const m = new Map((a || []).map((x) => [x.id, x]));
        for (const item of b || []) if (item?.id) m.set(item.id, item);
        return [...m.values()];
      };
      state.doubts = mergeById(state.doubts, incoming.db);
      state.collegeRequests = mergeById(state.collegeRequests, incoming.cr);
      state.courtDiary = mergeById(state.courtDiary, incoming.cd);
      return;
    }
    // Full object merge
    for (const [qid, val] of Object.entries(incoming.attempts || {})) {
      const cur = state.attempts[qid];
      if (!cur || (val.ts || "") > (cur.ts || "")) state.attempts[qid] = val;
    }
    state.wrongIds = [...new Set([...(state.wrongIds || []), ...(incoming.wrongIds || [])])];
    state.bookmarks = [...new Set([...(state.bookmarks || []), ...(incoming.bookmarks || [])])];
    state.flashMastered = [...new Set([...(state.flashMastered || []), ...(incoming.flashMastered || [])])];
    state.mainsDrafts = { ...(state.mainsDrafts || {}), ...(incoming.mainsDrafts || {}) };
    state.dissertationChecks = { ...(state.dissertationChecks || {}), ...(incoming.dissertationChecks || {}) };
    const mergeById = (a, b) => {
      const m = new Map((a || []).map((x) => [x.id || JSON.stringify(x), x]));
      for (const item of b || []) m.set(item.id || JSON.stringify(item), item);
      return [...m.values()];
    };
    state.mockHistory = mergeById(state.mockHistory, incoming.mockHistory);
    state.doubts = mergeById(state.doubts, incoming.doubts);
    state.collegeRequests = mergeById(state.collegeRequests, incoming.collegeRequests);
    state.courtDiary = mergeById(state.courtDiary, incoming.courtDiary);
  }

  // --- Sync Transports (LAN Wi-Fi + Cloud Secret Gist) ---
  function isLanServer() {
    const h = location.hostname;
    return (
      location.protocol.startsWith("http") &&
      !h.endsWith("github.io") &&
      !h.endsWith("vercel.app") &&
      !h.endsWith("netlify.app")
    );
  }

  function buildTelemetryPayload() {
    return {
      version: "1.0.0",
      studentLabel: "Rosy (NyayaPath)",
      lastSyncedAt: new Date().toISOString(),
      stats: computeStats(),
      state
    };
  }

  let syncTimer = null;
  function scheduleAutoSync() {
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => {
      syncNow(true);
    }, 1800);
  }

  async function syncNow(silent = false) {
    const payload = buildTelemetryPayload();
    let anySuccess = false;

    // 1. Home Wi-Fi LAN Sync Server
    if (isLanServer()) {
      try {
        const res = await fetch("./api/sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        });
        if (res.ok) {
          anySuccess = true;
          state.lastSyncedAt = payload.lastSyncedAt;
          localStorage.setItem(STATE_KEY, JSON.stringify(state));
          ui.syncStatus = "Synced via Home Wi-Fi";
        }
      } catch {}
    }

    // 2. Cloud Secret Gist Sync (works over 4G/5G anywhere if configured in device settings)
    if (syncCfg.gistId && syncCfg.gistToken && (!silent || syncCfg.autoSyncCloud)) {
      try {
        const gRes = await fetch(`https://api.github.com/gists/${encodeURIComponent(syncCfg.gistId)}`, {
          headers: {
            Accept: "application/vnd.github+json",
            Authorization: `Bearer ${syncCfg.gistToken}`
          }
        });
        if (gRes.ok) {
          const gist = await gRes.json();
          const coachRaw = gist.files?.["coach-feed.json"]?.content;
          if (coachRaw) {
            try {
              const remoteFeed = JSON.parse(coachRaw);
              COACH_FEED = { ...COACH_FEED, ...remoteFeed };
            } catch {}
          }
          const patchRes = await fetch(`https://api.github.com/gists/${encodeURIComponent(syncCfg.gistId)}`, {
            method: "PATCH",
            headers: {
              Accept: "application/vnd.github+json",
              Authorization: `Bearer ${syncCfg.gistToken}`,
              "Content-Type": "application/json"
            },
            body: JSON.stringify({
              files: {
                "rosy-live-sync.json": {
                  content: JSON.stringify(payload, null, 2)
                }
              }
            })
          });
          if (patchRes.ok) {
            anySuccess = true;
            state.lastSyncedAt = payload.lastSyncedAt;
            localStorage.setItem(STATE_KEY, JSON.stringify(state));
            ui.syncStatus = isLanServer() ? "Synced: Wi-Fi + Cloud" : "Synced to Cloud";
          }
        }
      } catch {}
    }

    if (!anySuccess && !silent) {
      toast("Offline / local mode saved — use WhatsApp Sync or Cloud Setup when ready.");
    } else if (anySuccess && !silent) {
      toast(ui.syncStatus);
    }
    if (ui.tab === "coach") render();
  }

  async function pullCoachFeedOnStart() {
    if (isLanServer()) {
      try {
        const r = await fetch("./api/coach-feed");
        if (r.ok) {
          COACH_FEED = await r.json();
          ui.syncStatus = "Connected to Home Wi-Fi";
          if (ui.tab === "coach" || ui.tab === "radar") render();
        }
      } catch {}
    } else if (syncCfg.gistId && syncCfg.gistToken) {
      try {
        const r = await fetch(`https://api.github.com/gists/${encodeURIComponent(syncCfg.gistId)}`, {
          headers: { Authorization: `Bearer ${syncCfg.gistToken}` }
        });
        if (r.ok) {
          const g = await r.json();
          if (g.files?.["coach-feed.json"]?.content) {
            COACH_FEED = { ...COACH_FEED, ...JSON.parse(g.files["coach-feed.json"].content) };
          }
          ui.syncStatus = "Cloud Sync Armed";
          if (ui.tab === "coach" || ui.tab === "radar") render();
        }
      } catch {}
    }
  }

  async function buildWhatsAppMessage() {
    const s = computeStats();
    const code = await encodeSyncCode(state);
    const weakDecks = Object.entries(s.byDeck)
      .filter(([, v]) => v.attempted > 0)
      .sort((a, b) => a[1].pct - b[1].pct)
      .slice(0, 2)
      .map(([k, v]) => `${k.toUpperCase()} (${v.pct}%)`)
      .join(", ");
    const latestMock = state.mockHistory?.length
      ? `${state.mockHistory[state.mockHistory.length - 1].title}: ${state.mockHistory[state.mockHistory.length - 1].score}/${state.mockHistory[state.mockHistory.length - 1].total}`
      : "Not taken yet";
    const openDoubts = (state.doubts || []).filter((d) => !d.resolved).length;
    const openReqs = (state.collegeRequests || []).filter((r) => r.status !== "done").length;

    return [
      `*NyayaPath Daily Progress Sync*`,
      `Streak: ${state.streak.count || 0}d | Practiced: ${s.totalAttempted}/${PRACTICE_QS.length} (${s.acc}% accuracy)`,
      `Mistakes Vault: ${(state.wrongIds || []).length} | Latest Mock: ${latestMock}`,
      weakDecks ? `Focus Areas: ${weakDecks}` : "",
      (openDoubts || openReqs) ? `Open Doubts: ${openDoubts} | College Requests: ${openReqs}` : "",
      ``,
      `Paste this SyncCode into Coach PC / Dashboard:`,
      code
    ]
      .filter(Boolean)
      .join("\n");
  }

  // --- Practice Deck Resolution ---
  function buildSprint15() {
    if (ui.sprintIds.length && ui.sprintIds.every((id) => BY_ID[id])) {
      return ui.sprintIds.map((id) => BY_ID[id]);
    }
    const wrong = (state.wrongIds || []).map((id) => BY_ID[id]).filter(Boolean);
    const unseen = PRACTICE_QS.filter((q) => !state.attempts[q.id]);
    const rest = PRACTICE_QS.filter((q) => state.attempts[q.id] && !(state.wrongIds || []).includes(q.id));
    const picked = [...wrong.slice(0, 5), ...unseen.slice(0, 10)];
    for (const q of [...unseen.slice(10), ...rest]) {
      if (picked.length >= 15) break;
      if (!picked.some((x) => x.id === q.id)) picked.push(q);
    }
    ui.sprintIds = picked.slice(0, 15).map((q) => q.id);
    return picked.slice(0, 15);
  }

  function getDeckQuestions() {
    let list;
    if (ui.deck === "sprint15") list = buildSprint15();
    else if (ui.deck === "mistakes") list = (state.wrongIds || []).map((id) => BY_ID[id]).filter(Boolean);
    else if (ui.deck === "bookmarks") list = (state.bookmarks || []).map((id) => BY_ID[id]).filter(Boolean);
    else list = PRACTICE_QS.filter((q) => q.deck === ui.deck);

    if (ui.unattemptedOnly && ui.deck !== "mistakes") {
      list = list.filter((q) => !state.attempts[q.id]);
    }
    return list;
  }

  // --- Practice Tab Renderer ---
  function renderPractice(container) {
    const qs = getDeckQuestions();
    if (ui.qIndex >= qs.length) ui.qIndex = Math.max(0, qs.length - 1);
    const q = qs[ui.qIndex];
    const coachNote = COACH_FEED.coachNote;
    const stats = computeStats();

    let html = `
      ${coachNote ? `
        <div class="coach-banner">
          <div class="cb-head">&#127891; Coach Focus: ${esc(coachNote.headline)}</div>
          <div class="cb-body">${esc(coachNote.message)}</div>
        </div>
      ` : ""}

      <div class="chip-scroll" id="deck-pills">
        ${DECKS.map((d) => {
          let label = d.label;
          if (d.id === "mistakes") label = `Mistakes (${(state.wrongIds || []).length})`;
          if (d.id === "bookmarks") label = `Saved (${(state.bookmarks || []).length})`;
          return `<button class="chip-btn ${ui.deck === d.id ? "active" : ""}" data-deck="${d.id}">${esc(label)}</button>`;
        }).join("")}
      </div>

      <div class="row-between">
        <div class="row-gap">
          <button class="btn btn-sm ${ui.fiftyMode ? "btn-gold" : ""}" id="btn-5050">50-50 Eliminator: ${ui.fiftyMode ? "ON" : "OFF"}</button>
          <button class="btn btn-sm ${ui.unattemptedOnly ? "btn-primary" : ""}" id="btn-unseen">Unattempted Only</button>
        </div>
        <span class="muted">${qs.length ? `Q ${ui.qIndex + 1} of ${qs.length}` : "0 questions"} · Overall ${stats.totalAttempted}/${PRACTICE_QS.length}</span>
      </div>
    `;

    if (!q) {
      html += `
        <div class="card" style="text-align:center;padding:28px 16px">
          <h2>${ui.deck === "mistakes" ? "Mistakes Vault is Clean!" : "All Questions Completed Here!"}</h2>
          <p class="muted">${ui.deck === "mistakes" ? "Zero wrong answers pending review. Pick any subject deck or try a Mock Test!" : "Turn off 'Unattempted Only' to revise or switch to another subject deck."}</p>
          <button class="btn btn-primary" id="btn-reset-filter">Show All Questions</button>
        </div>
      `;
      container.innerHTML = html;
      wirePracticeCommon(qs);
      return;
    }

    const att = state.attempts[q.id];
    const isSaved = (state.bookmarks || []).includes(q.id);
    const elimArr = ui.eliminated[q.id] || [];
    const letters = ["A", "B", "C", "D"];

    html += `
      <div class="q-card">
        <div class="row-between">
          <div class="q-meta">
            <span class="pill pill-accent">${esc(q.id)}</span>
            <span class="pill">${esc(q.subject)}</span>
            <span class="pill pill-gold">${esc(q.yearTag)}</span>
          </div>
          <div class="row-gap">
            <button class="btn btn-sm" id="btn-save-q">${isSaved ? "Saved &#9733;" : "Save &#9734;"}</button>
            <button class="btn btn-sm" id="btn-doubt-q">Ask Doubt</button>
          </div>
        </div>

        <div class="row-gap" style="margin-bottom:6px">
          <span class="law-badge">Old: ${esc(q.oldLawRef)}</span>
          <span class="law-badge" style="color:var(--primary)">New: ${esc(q.newLawRef)}</span>
          <span class="muted">${esc(q.topic)}</span>
        </div>

        <div class="q-text">${esc(q.question)}</div>

        <div class="options-list">
          ${q.options
            .map((opt, idx) => {
              let cls = "opt-btn";
              if (att) {
                if (idx === q.answerIndex) cls += " correct";
                else if (idx === att.selected) cls += " wrong";
              } else if (elimArr.includes(idx)) {
                cls += " eliminated";
              }
              return `
                <div class="opt-row">
                  <button class="${cls}" data-opt="${idx}">
                    <span class="opt-letter">${letters[idx]}</span>
                    <span>${esc(opt)}</span>
                  </button>
                  ${!att && ui.fiftyMode ? `<button class="elim-btn ${elimArr.includes(idx) ? "active" : ""}" data-elim="${idx}" title="Cross out option">X</button>` : ""}
                </div>
              `;
            })
            .join("")}
        </div>

        ${att ? `
          <div class="explain-box ${att.correct ? "" : "was-wrong"}">
            <div class="explain-title" style="color:${att.correct ? "var(--green)" : "var(--amber)"}">
              ${att.correct ? "Correct! Well done." : `Answer: (${letters[q.answerIndex]}) — Let's lock this rule in:`}
            </div>
            <div style="font-size:0.89rem">${esc(q.explanation)}</div>
            <div class="memory-hook"><b>Memory Hook:</b> ${esc(q.memoryHook)}</div>
            <div class="row-between" style="margin-top:10px">
              <span class="muted">Exam Tags: ${(q.examTags || []).join(" · ")}</span>
              <button class="btn btn-sm" id="btn-retry-q">Re-try Q</button>
            </div>
          </div>
        ` : `<div class="muted" style="margin-top:10px">Tap any option for instant Hit-and-Trial feedback & explanation (Zero negative marking!).</div>`}

        <div class="row-between" style="margin-top:16px">
          <button class="btn" id="btn-prev-q" ${ui.qIndex === 0 ? "disabled" : ""}>&#8592; Prev</button>
          <button class="btn btn-primary" id="btn-next-q" ${ui.qIndex >= qs.length - 1 ? "disabled" : ""}>Next &#8594;</button>
        </div>
      </div>
    `;

    container.innerHTML = html;
    wirePracticeCommon(qs, q);
  }

  function wirePracticeCommon(qs, q) {
    document.querySelectorAll("[data-deck]").forEach((btn) => {
      btn.addEventListener("click", () => {
        ui.deck = btn.dataset.deck;
        ui.qIndex = 0;
        if (ui.deck === "sprint15") ui.sprintIds = [];
        render();
      });
    });

    const btn50 = document.getElementById("btn-5050");
    if (btn50) btn50.addEventListener("click", () => { ui.fiftyMode = !ui.fiftyMode; render(); });

    const btnUnseen = document.getElementById("btn-unseen");
    if (btnUnseen) btnUnseen.addEventListener("click", () => { ui.unattemptedOnly = !ui.unattemptedOnly; ui.qIndex = 0; render(); });

    const btnReset = document.getElementById("btn-reset-filter");
    if (btnReset) btnReset.addEventListener("click", () => { ui.unattemptedOnly = false; ui.deck = "cpc"; ui.qIndex = 0; render(); });

    if (!q) return;

    document.querySelectorAll("[data-elim]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.elim);
        const cur = ui.eliminated[q.id] || [];
        ui.eliminated[q.id] = cur.includes(idx) ? cur.filter((x) => x !== idx) : [...cur, idx];
        render();
      });
    });

    document.querySelectorAll("[data-opt]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (state.attempts[q.id]) return;
        const selected = Number(btn.dataset.opt);
        const correct = selected === q.answerIndex;
        const prev = state.attempts[q.id];
        bumpStreak();
        state.attempts[q.id] = {
          selected,
          correct,
          attemptsCount: (prev?.attemptsCount || 0) + 1,
          rightStreak: correct ? (prev?.rightStreak || 0) + 1 : 0,
          ts: new Date().toISOString()
        };
        if (!correct) {
          if (!state.wrongIds.includes(q.id)) state.wrongIds.push(q.id);
        } else if (ui.deck === "mistakes") {
          state.wrongIds = state.wrongIds.filter((id) => id !== q.id);
          toast("Cleared from Mistakes Vault!");
        }
        saveState(true);
        render();
      });
    });

    const btnRetry = document.getElementById("btn-retry-q");
    if (btnRetry) {
      btnRetry.addEventListener("click", () => {
        delete state.attempts[q.id];
        delete ui.eliminated[q.id];
        saveState(false);
        render();
      });
    }

    const btnSave = document.getElementById("btn-save-q");
    if (btnSave) {
      btnSave.addEventListener("click", () => {
        if (state.bookmarks.includes(q.id)) {
          state.bookmarks = state.bookmarks.filter((id) => id !== q.id);
        } else {
          state.bookmarks.push(q.id);
        }
        saveState(true);
        render();
      });
    }

    const btnDoubt = document.getElementById("btn-doubt-q");
    if (btnDoubt) btnDoubt.addEventListener("click", () => openDoubtModal(q));

    const prevBtn = document.getElementById("btn-prev-q");
    const nextBtn = document.getElementById("btn-next-q");
    if (prevBtn) prevBtn.addEventListener("click", () => { if (ui.qIndex > 0) { ui.qIndex--; render(); } });
    if (nextBtn) nextBtn.addEventListener("click", () => { if (ui.qIndex < qs.length - 1) { ui.qIndex++; render(); } });
  }

  function openDoubtModal(q) {
    openModal(`
      <h2>Ask Coach Doubt (${esc(q.id)})</h2>
      <p class="muted">${esc(q.subject)} · ${esc(q.topic)}</p>
      <p style="font-size:0.86rem;background:var(--surface-2);padding:10px;border-radius:10px">${esc(q.question)}</p>
      <label style="display:block;font-size:0.82rem;font-weight:700;margin:10px 0 6px">What confused you or needs clarification?</label>
      <textarea id="doubt-input" placeholder="E.g. Why is BNS s.116(h) 15 days instead of 20 days? Explain Mains angle..."></textarea>
      <div class="row-between" style="margin-top:12px">
        <button class="btn" id="m-cancel">Cancel</button>
        <button class="btn btn-primary" id="m-save-doubt">Save & Sync to Coach</button>
      </div>
    `);
    document.getElementById("m-cancel").onclick = closeModal;
    document.getElementById("m-save-doubt").onclick = () => {
      const note = document.getElementById("doubt-input").value.trim();
      if (!note) return toast("Write your question first.");
      state.doubts.push({
        id: "DB-" + Date.now(),
        qid: q.id,
        topic: `${q.subject} (${q.topic})`,
        questionText: q.question.slice(0, 140),
        note,
        date: todayIso(),
        resolved: false
      });
      saveState(true);
      closeModal();
      toast("Doubt saved & queued for Coach sync!");
    };
  }

  // --- Mocks Tab Renderer ---
  function startMock(id, title, questions, durationMin) {
    if (ui.activeMock?.timerId) clearInterval(ui.activeMock.timerId);
    ui.lastMockReport = null;
    ui.activeMock = {
      id,
      title,
      questions,
      answers: {},
      marked: {},
      idx: 0,
      startedAt: Date.now(),
      durationSec: durationMin * 60,
      remainingSec: durationMin * 60,
      timerId: null
    };
    ui.activeMock.timerId = setInterval(() => {
      if (!ui.activeMock) return;
      ui.activeMock.remainingSec--;
      const timerEl = document.getElementById("mock-timer");
      if (timerEl) timerEl.textContent = formatMMSS(ui.activeMock.remainingSec);
      if (ui.activeMock.remainingSec <= 0) {
        submitMock(true);
      }
    }, 1000);
    render();
  }

  function formatMMSS(sec) {
    const s = Math.max(0, sec);
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
  }

  function submitMock(force = false) {
    const m = ui.activeMock;
    if (!m) return;
    const blankCount = m.questions.filter((q) => m.answers[q.id] === undefined).length;
    if (!force && blankCount > 0) {
      openModal(`
        <h2>Wait! ${blankCount} Blank Question(s)</h2>
        <p>Remember: <b>JPSC Civil Judge Prelims has ZERO negative marking!</b> Leaving ${blankCount} blank throws away free 25–50% hit-and-trial marks.</p>
        <div class="row-between" style="margin-top:14px">
          <button class="btn btn-primary" id="mk-go-back">Go Back & Fill Blanks</button>
          <button class="btn" id="mk-submit-anyway">Submit Anyway</button>
        </div>
      `);
      document.getElementById("mk-go-back").onclick = closeModal;
      document.getElementById("mk-submit-anyway").onclick = () => {
        closeModal();
        submitMock(true);
      };
      return;
    }
    clearInterval(m.timerId);

    let score = 0;
    const subjectStats = {};
    for (const q of m.questions) {
      if (!subjectStats[q.subject]) subjectStats[q.subject] = { total: 0, correct: 0 };
      subjectStats[q.subject].total++;
      const sel = m.answers[q.id];
      const ok = sel === q.answerIndex;
      if (ok) {
        score++;
        subjectStats[q.subject].correct++;
      } else if (sel !== undefined) {
        if (!state.wrongIds.includes(q.id)) state.wrongIds.push(q.id);
      }
    }
    const pct = Math.round((score / m.questions.length) * 100);
    const elapsedSec = Math.round((Date.now() - m.startedAt) / 1000);
    const record = {
      id: "MK-" + Date.now(),
      mockType: m.id,
      title: m.title,
      date: new Date().toISOString(),
      score,
      total: m.questions.length,
      pct,
      durationSec: elapsedSec,
      subjectStats,
      answers: m.answers
    };
    bumpStreak();
    state.mockHistory.push(record);
    ui.lastMockReport = { record, questions: m.questions };
    ui.activeMock = null;
    saveState(true);
    render();
  }

  function renderMocks(container) {
    if (ui.activeMock) {
      const m = ui.activeMock;
      const q = m.questions[m.idx];
      const letters = ["A", "B", "C", "D"];
      const answeredCount = Object.keys(m.answers).length;

      container.innerHTML = `
        <div class="card">
          <div class="row-between">
            <div>
              <h2 style="margin:0">${esc(m.title)}</h2>
              <div class="muted">${answeredCount}/${m.questions.length} Attempted · Zero Negative Marking</div>
            </div>
            <div class="row-gap">
              <span class="pill pill-gold" id="mock-timer">${formatMMSS(m.remainingSec)}</span>
              <button class="btn btn-green btn-sm" id="btn-finish-mock">Finish</button>
            </div>
          </div>
        </div>

        <div class="q-card">
          <div class="row-between">
            <span class="pill pill-accent">Q ${m.idx + 1} / ${m.questions.length} · ${esc(q.subject)}</span>
            <button class="btn btn-sm ${m.marked[q.id] ? "btn-gold" : ""}" id="btn-mark-rev">${m.marked[q.id] ? "Marked &#9873;" : "Mark Review"}</button>
          </div>
          <div class="q-text">${esc(q.question)}</div>
          <div class="options-list">
            ${q.options
              .map((opt, idx) => `
                <button class="opt-btn ${m.answers[q.id] === idx ? "selected" : ""}" data-mopt="${idx}">
                  <span class="opt-letter">${letters[idx]}</span>
                  <span>${esc(opt)}</span>
                </button>
              `)
              .join("")}
          </div>
          <div class="row-between" style="margin-top:16px">
            <button class="btn" id="btn-m-prev" ${m.idx === 0 ? "disabled" : ""}>&#8592; Prev</button>
            <button class="btn btn-primary" id="btn-m-next">${m.idx >= m.questions.length - 1 ? "Review & Submit" : "Next &#8594;"}</button>
          </div>
        </div>

        <div class="card">
          <h3>OMR Question Palette</h3>
          <div class="palette-grid">
            ${m.questions
              .map((pq, i) => {
                let c = "pal-dot";
                if (i === m.idx) c += " cur";
                if (m.marked[pq.id]) c += " rev";
                else if (m.answers[pq.id] !== undefined) c += " ans";
                return `<button class="${c}" data-pal="${i}">${i + 1}</button>`;
              })
              .join("")}
          </div>
        </div>
      `;

      document.querySelectorAll("[data-mopt]").forEach((b) => {
        b.addEventListener("click", () => {
          m.answers[q.id] = Number(b.dataset.mopt);
          render();
        });
      });
      document.getElementById("btn-mark-rev").onclick = () => { m.marked[q.id] = !m.marked[q.id]; render(); };
      document.getElementById("btn-m-prev").onclick = () => { if (m.idx > 0) { m.idx--; render(); } };
      document.getElementById("btn-m-next").onclick = () => {
        if (m.idx < m.questions.length - 1) { m.idx++; render(); }
        else submitMock(false);
      };
      document.getElementById("btn-finish-mock").onclick = () => submitMock(false);
      document.querySelectorAll("[data-pal]").forEach((b) => {
        b.addEventListener("click", () => { m.idx = Number(b.dataset.pal); render(); });
      });
      return;
    }

    if (ui.lastMockReport) {
      const { record, questions } = ui.lastMockReport;
      const letters = ["A", "B", "C", "D"];
      const tierMsg =
        record.pct >= 70
          ? "ELITE CALM ZONE (70%+) — Clears ST cutoff (~32–47%) with huge margin!"
          : record.pct >= 48
            ? "SAFE ABOVE CUTOFF — Clears historical ST bar (~32–47%). Review weak subjects to hit 70%+!"
            : "FOUNDATION ZONE — No stress! Review every wrong explanation below; mistakes auto-added to your Vault.";

      container.innerHTML = `
        <div class="card">
          <div class="row-between">
            <div>
              <h2>${esc(record.title)} — Scorecard</h2>
              <div class="muted">${tierMsg}</div>
            </div>
            <button class="btn btn-sm" id="btn-back-mocks">All Mocks</button>
          </div>
          <div class="stat-grid" style="margin:14px 0">
            <div class="stat-box"><div class="sb-l">Score</div><div class="sb-v" style="color:var(--gold)">${record.score} / ${record.total}</div></div>
            <div class="stat-box"><div class="sb-l">Percentage</div><div class="sb-v" style="color:${record.pct >= 50 ? "var(--green)" : "var(--amber)"}">${record.pct}%</div></div>
            <div class="stat-box"><div class="sb-l">ST Cutoff Benchmark</div><div class="sb-v">~32–47%</div></div>
            <div class="stat-box"><div class="sb-l">Time Taken</div><div class="sb-v">${formatMMSS(record.durationSec)}</div></div>
          </div>

          <h3>Subject Breakdown</h3>
          <table class="simple">
            <thead><tr><th>Subject</th><th>Score</th><th>Accuracy</th></tr></thead>
            <tbody>
              ${Object.entries(record.subjectStats)
                .map(([sub, st]) => {
                  const p = Math.round((st.correct / st.total) * 100);
                  return `<tr><td>${esc(sub)}</td><td>${st.correct}/${st.total}</td><td><b>${p}%</b></td></tr>`;
                })
                .join("")}
            </tbody>
          </table>
        </div>

        <div class="card">
          <h2>Full Question-by-Question Review</h2>
          ${questions
            .map((q, i) => {
              const sel = record.answers[q.id];
              const ok = sel === q.answerIndex;
              return `
                <div style="padding:12px 0;border-bottom:1px solid var(--border)">
                  <div class="row-between">
                    <b>Q${i + 1}. ${esc(q.subject)}</b>
                    <span class="pill ${ok ? "pill-ok" : "pill-warn"}">${ok ? "Correct" : sel === undefined ? "Skipped" : "Wrong"}</span>
                  </div>
                  <div style="margin:6px 0;font-size:0.9rem">${esc(q.question)}</div>
                  <div class="muted">Your Choice: ${sel !== undefined ? `(${letters[sel]}) ${esc(q.options[sel])}` : "None"} · <b>Answer: (${letters[q.answerIndex]}) ${esc(q.options[q.answerIndex])}</b></div>
                  <div style="margin-top:6px;font-size:0.84rem">${esc(q.explanation)}</div>
                  <div class="memory-hook"><b>Hook:</b> ${esc(q.memoryHook)}</div>
                </div>
              `;
            })
            .join("")}
        </div>
      `;
      document.getElementById("btn-back-mocks").onclick = () => { ui.lastMockReport = null; render(); };
      return;
    }

    // Launcher screen
    const pastMocks = [...(state.mockHistory || [])].reverse();
    container.innerHTML = `
      <div class="card">
        <h2>JPSC Civil Judge Exam Simulators (Zero Negative Marking)</h2>
        <p class="muted">Finite, high-yield mock exams matching JPSC's exact 7-subject distribution. Remember: historical ST Prelims cut-off was ~32–47/100; calm 50-50 elimination easily hits 68–75+.</p>

        <div class="q-card" style="margin-top:12px">
          <div class="row-between">
            <div>
              <h3 style="margin:0">Mock Test 1: Foundation Confidence Builder</h3>
              <div class="muted">50 Exclusive MCQs · 60 Minutes · Zero Overlap with Practice Decks</div>
            </div>
            <button class="btn btn-primary" id="start-m1">Start Mock 1</button>
          </div>
        </div>

        <div class="q-card" style="margin-top:12px">
          <div class="row-between">
            <div>
              <h3 style="margin:0">Mock Test 2: Full 10-Yr JPSC Pattern & BNS/BNSS/BSA</h3>
              <div class="muted">50 Exclusive MCQs · 60 Minutes · Transitional & Advanced Traps</div>
            </div>
            <button class="btn btn-primary" id="start-m2">Start Mock 2</button>
          </div>
        </div>

        <div class="q-card" style="margin-top:12px;border-color:var(--gold)">
          <div class="row-between">
            <div>
              <h3 style="margin:0;color:var(--gold)">Full JPSC 100-Question Exam Simulator</h3>
              <div class="muted">100 MCQs (Mock 1 + Mock 2 Combined) · 120 Minutes · Exact JPSC Pattern</div>
            </div>
            <button class="btn btn-gold" id="start-m100">Start 100-Q Exam</button>
          </div>
        </div>
      </div>

      ${pastMocks.length ? `
        <div class="card">
          <h2>Recent Mock Attempts (${pastMocks.length})</h2>
          <table class="simple">
            <thead><tr><th>Mock</th><th>Score</th><th>Date</th></tr></thead>
            <tbody>
              ${pastMocks.slice(0, 8).map((r) => `
                <tr>
                  <td><b>${esc(r.title)}</b></td>
                  <td><span class="pill ${r.pct >= 50 ? "pill-ok" : "pill-warn"}">${r.score}/${r.total} (${r.pct}%)</span></td>
                  <td class="muted">${esc((r.date || "").slice(0, 10))}</td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      ` : ""}
    `;
    document.getElementById("start-m1").onclick = () => startMock("mock1", "Mock 1: Foundation", MOCK1_QS, 60);
    document.getElementById("start-m2").onclick = () => startMock("mock2", "Mock 2: JPSC Pattern", MOCK2_QS, 60);
    document.getElementById("start-m100").onclick = () => startMock("mock100", "Full 100-Q JPSC Exam Sim", [...MOCK1_QS, ...MOCK2_QS], 120);
  }

  // --- Learning Aids Tab Renderer ---
  function renderAids(container) {
    const subTabs = [
      { id: "mentality", label: "Calm Mentality" },
      { id: "bridge", label: "BNS/BNSS/BSA Bridge (60)" },
      { id: "flashcards", label: "Flashcards (60)" },
      { id: "mains", label: "Mains IRAC (12)" },
      { id: "plan", label: "6M & 12M Plan" }
    ];

    let bodyHtml = "";
    if (ui.aidSubTab === "mentality") {
      const mp = AIDS.mentalityPlaybook || {};
      bodyHtml = `
        <div class="card">
          <h2>${esc(mp.title || "Calm Mastery")}</h2>
          <p>${esc(mp.coreThesis || "")}</p>
          ${(mp.threeStepMindset || []).map((s) => `
            <div style="background:var(--surface-2);border-left:4px solid var(--gold);padding:12px;border-radius:10px;margin-bottom:10px">
              <b>${esc(s.step)}</b>
              <div class="muted" style="margin-top:4px">${esc(s.detail)}</div>
            </div>
          `).join("")}
          <h3>4 Coaching Pillars</h3>
          ${(mp.pillars || []).map((p) => `
            <div style="padding:10px;border-bottom:1px solid var(--border)">
              <b>${esc(p.title)}</b>
              <div class="muted">${esc(p.summary)}</div>
            </div>
          `).join("")}
        </div>
      `;
    } else if (ui.aidSubTab === "bridge") {
      const rows = (AIDS.lawBridge || []).filter((r) => {
        if (ui.bridgeFilter !== "ALL" && !r.act.startsWith(ui.bridgeFilter)) return false;
        if (ui.bridgeQuery.trim()) {
          const q = ui.bridgeQuery.toLowerCase();
          return `${r.act} ${r.topic} ${r.oldSec} ${r.newSec} ${r.keyChange}`.toLowerCase().includes(q);
        }
        return true;
      });
      bodyHtml = `
        <div class="card">
          <h2>Old <-> New Criminal Law Converter (${rows.length} shown)</h2>
          <div class="row-gap" style="margin-bottom:10px">
            ${["ALL", "BNS", "BNSS", "BSA"].map((f) => `<button class="chip-btn ${ui.bridgeFilter === f ? "active" : ""}" data-bf="${f}">${f}</button>`).join("")}
          </div>
          <input type="text" id="bridge-search" placeholder="Search section or topic (e.g. 125, 164, 482, snatching, remand)..." value="${esc(ui.bridgeQuery)}" />
          <table class="simple" style="margin-top:10px">
            <thead><tr><th>Topic</th><th>Old</th><th>New 2023</th><th>Key Change</th></tr></thead>
            <tbody>
              ${rows.map((r) => `
                <tr>
                  <td><b>${esc(r.topic)}</b><div class="muted">${esc(r.act)}</div></td>
                  <td><code>${esc(r.oldSec)}</code></td>
                  <td><code style="color:var(--gold)">${esc(r.newSec)}</code></td>
                  <td class="muted">${esc(r.keyChange)}</td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      `;
    } else if (ui.aidSubTab === "flashcards") {
      const cards = (AIDS.flashcards || []).filter((c) => ui.fcCategory === "ALL" || c.category === ui.fcCategory);
      if (ui.fcIndex >= cards.length) ui.fcIndex = 0;
      const cur = cards[ui.fcIndex];
      const isMastered = cur && (state.flashMastered || []).includes(cur.id);
      bodyHtml = `
        <div class="card">
          <div class="row-between">
            <h2 style="margin:0">Rapid Flashcards (${cards.length})</h2>
            <span class="pill pill-ok">Mastered: ${(state.flashMastered || []).length}/${(AIDS.flashcards || []).length}</span>
          </div>
          <div class="chip-scroll" style="margin:10px 0">
            ${["ALL", "Landmark Case", "Legal Maxim", "Statutory Timeline"].map((c) => `<button class="chip-btn ${ui.fcCategory === c ? "active" : ""}" data-fccat="${c}">${c}</button>`).join("")}
          </div>
          ${cur ? `
            <div class="flashcard" id="fc-card">
              <div class="fc-side">${esc(cur.category)} · ${ui.fcIndex + 1}/${cards.length} · ${ui.fcFlipped ? "ANSWER (Tap to flip)" : "PROMPT (Tap to reveal)"}</div>
              <div class="fc-body">${esc(ui.fcFlipped ? cur.back : cur.front)}</div>
            </div>
            <div class="row-between" style="margin-top:14px">
              <button class="btn" id="fc-prev">&#8592; Prev</button>
              <button class="btn ${isMastered ? "btn-green" : "btn-gold"}" id="fc-master">${isMastered ? "Mastered &#10003;" : "Mark Mastered"}</button>
              <button class="btn btn-primary" id="fc-next">Next &#8594;</button>
            </div>
          ` : ""}
        </div>
      `;
    } else if (ui.aidSubTab === "mains") {
      const prompts = (AIDS.mainsTrainer || []).filter((m) => ui.mainsPaper === "ALL" || m.paper.startsWith(ui.mainsPaper));
      bodyHtml = `
        <div class="card">
          <h2>JPSC Mains Answer Writing & Paper IV Language Trainer</h2>
          <p class="muted">Draft concise IRAC answers or translations below—your drafts save automatically and sync to Coach for review!</p>
          <div class="chip-scroll" style="margin-bottom:10px">
            ${["ALL", "Paper I", "Paper II", "Paper III", "Paper IV"].map((p) => `<button class="chip-btn ${ui.mainsPaper === p ? "active" : ""}" data-mp="${p}">${p}</button>`).join("")}
          </div>
          ${prompts.map((m) => `
            <div class="q-card" style="margin-bottom:12px">
              <div class="row-between">
                <span class="pill pill-accent">${esc(m.paper)}</span>
                <span class="pill pill-gold">${m.marks} Marks</span>
              </div>
              <div style="font-weight:700;margin:8px 0">${esc(m.prompt)}</div>
              <details style="margin:8px 0">
                <summary style="cursor:pointer;color:var(--primary);font-weight:700;font-size:0.86rem">View IRAC Model Structure & Rubric</summary>
                <ul style="padding-left:18px;font-size:0.84rem">
                  ${(m.iracOutline || []).map((pt) => `<li style="margin-bottom:5px">${esc(pt)}</li>`).join("")}
                </ul>
                <div class="memory-hook"><b>Rubric:</b> ${esc(m.rubric)}</div>
              </details>
              <textarea data-mains="${esc(m.id)}" placeholder="Write your IRAC practice draft or translation here...">${esc(state.mainsDrafts?.[m.id] || "")}</textarea>
            </div>
          `).join("")}
        </div>
      `;
    } else if (ui.aidSubTab === "plan") {
      const sb = AIDS.studyBlueprint || {};
      bodyHtml = `
        <div class="card">
          <h2>Daily Sustainable Routine (Zero Burnout)</h2>
          ${(sb.dailyCalmRoutine || []).map((r) => `
            <div style="padding:8px 0;border-bottom:1px solid var(--border)">
              <b style="color:var(--gold)">${esc(r.slot)}</b> — <span>${esc(r.activity)}</span>
            </div>
          `).join("")}
        </div>
        <div class="card">
          <h2>6-Month Final Semester Sprint (Dec 2026 – Jun 2027)</h2>
          ${(sb.sixMonthPlan || []).map((m) => `
            <div style="background:var(--surface-2);padding:12px;border-radius:12px;margin-bottom:10px">
              <b>${esc(m.month)}</b> <span class="muted">(${esc(m.hoursPerDay)})</span>
              <ul style="margin:6px 0 0;padding-left:18px;font-size:0.84rem">
                ${m.targets.map((t) => `<li>${esc(t)}</li>`).join("")}
              </ul>
            </div>
          `).join("")}
        </div>
        <div class="card">
          <h2>12-Month Paid Courtroom Bridge (Jul 2027 – Jul 2028)</h2>
          ${(sb.twelveMonthPlan || []).map((q) => `
            <div style="background:var(--surface-2);padding:12px;border-radius:12px;margin-bottom:10px">
              <b>${esc(q.quarter)}</b>
              <div class="muted" style="margin-top:4px">${esc(q.focus)}</div>
            </div>
          `).join("")}
        </div>
      `;
    }

    container.innerHTML = `
      <div class="chip-scroll">
        ${subTabs.map((s) => `<button class="chip-btn ${ui.aidSubTab === s.id ? "active" : ""}" data-aid="${s.id}">${esc(s.label)}</button>`).join("")}
      </div>
      ${bodyHtml}
    `;

    document.querySelectorAll("[data-aid]").forEach((b) => {
      b.addEventListener("click", () => { ui.aidSubTab = b.dataset.aid; render(); });
    });
    document.querySelectorAll("[data-bf]").forEach((b) => {
      b.addEventListener("click", () => { ui.bridgeFilter = b.dataset.bf; render(); });
    });
    const bSearch = document.getElementById("bridge-search");
    if (bSearch) {
      bSearch.addEventListener("input", (e) => {
        ui.bridgeQuery = e.target.value;
        const pos = e.target.selectionStart;
        render();
        const el = document.getElementById("bridge-search");
        if (el) { el.focus(); el.setSelectionRange(pos, pos); }
      });
    }
    document.querySelectorAll("[data-fccat]").forEach((b) => {
      b.addEventListener("click", () => { ui.fcCategory = b.dataset.fccat; ui.fcIndex = 0; ui.fcFlipped = false; render(); });
    });
    const fcCard = document.getElementById("fc-card");
    if (fcCard) fcCard.onclick = () => { ui.fcFlipped = !ui.fcFlipped; render(); };
    const fcPrev = document.getElementById("fc-prev");
    const fcNext = document.getElementById("fc-next");
    const fcMaster = document.getElementById("fc-master");
    if (fcPrev) fcPrev.onclick = () => {
      const cards = (AIDS.flashcards || []).filter((c) => ui.fcCategory === "ALL" || c.category === ui.fcCategory);
      ui.fcIndex = (ui.fcIndex - 1 + cards.length) % cards.length;
      ui.fcFlipped = false;
      render();
    };
    if (fcNext) fcNext.onclick = () => {
      const cards = (AIDS.flashcards || []).filter((c) => ui.fcCategory === "ALL" || c.category === ui.fcCategory);
      ui.fcIndex = (ui.fcIndex + 1) % cards.length;
      ui.fcFlipped = false;
      render();
    };
    if (fcMaster) fcMaster.onclick = () => {
      const cards = (AIDS.flashcards || []).filter((c) => ui.fcCategory === "ALL" || c.category === ui.fcCategory);
      const cur = cards[ui.fcIndex];
      if (!cur) return;
      if (state.flashMastered.includes(cur.id)) state.flashMastered = state.flashMastered.filter((x) => x !== cur.id);
      else state.flashMastered.push(cur.id);
      saveState(true);
      render();
    };
    document.querySelectorAll("[data-mp]").forEach((b) => {
      b.addEventListener("click", () => { ui.mainsPaper = b.dataset.mp; render(); });
    });
    document.querySelectorAll("[data-mains]").forEach((ta) => {
      ta.addEventListener("change", () => {
        state.mainsDrafts[ta.dataset.mains] = ta.value;
        saveState(true);
        toast("Mains draft saved & synced!");
      });
    });
  }

  // --- Exam Radar & 14-Yr Archive Tab ---
  function renderRadar(container) {
    const tracks = COACH_FEED.careerTracks || [];
    const alerts = COACH_FEED.alerts || [];
    const portals = COACH_FEED.portals || [];
    const arch = AIDS.officialArchive;

    container.innerHTML = `
      <div class="card">
        <h2>Zero-Quant Legal Career Radar</h2>
        <p class="muted">All exam portals tracked automatically in Rosy Career OS so you prepare across Judiciary + APP + LADCS + PSU/IBPS SO without extra clutter.</p>
        ${alerts.map((a) => `
          <div style="background:var(--surface-2);border-left:4px solid ${a.severity === "CRITICAL" ? "var(--red)" : "var(--amber)"};padding:10px 12px;border-radius:10px;margin-bottom:8px">
            <b>[${esc(a.severity)}] ${esc(a.title)}</b>
            <div class="muted">${esc(a.detail)}</div>
          </div>
        `).join("")}
      </div>

      <div class="card">
        <h2>Guided Exam Matrix (${tracks.length} Tracks)</h2>
        ${tracks.map((t) => `
          <div style="background:var(--surface-2);border:1px solid ${t.rank === 1 ? "var(--green)" : "var(--border)"};border-radius:12px;padding:12px;margin-bottom:10px">
            <div class="row-between">
              <b>#${t.rank} ${esc(t.name)}</b>
              <span class="pill ${t.rank === 1 ? "pill-ok" : "pill-accent"}">${t.fitScore}/100</span>
            </div>
            <div class="muted" style="margin-top:4px"><b>Pay:</b> ${esc(t.paySummary)}</div>
            <div class="muted"><b>Gate:</b> ${esc(t.entryGate)}</div>
          </div>
        `).join("")}
      </div>

      ${arch ? `
        <div class="card">
          <h2>Official 14-Year JPSC Paper Archive (${arch.summary.verifiedPdfs} Verified PDFs · ${arch.summary.totalPages} Pages)</h2>
          <p class="muted">Years covered: ${(arch.summary.yearsCovered || []).join(", ")}. Full PDF archive stored on family PC & summarized in downloadable workbook PDFs.</p>
          <div class="stat-grid" style="margin:10px 0">
            <div class="stat-box"><div class="sb-l">Civil Judge PT</div><div class="sb-v">${arch.summary.civilJudgePrelimsCount}</div></div>
            <div class="stat-box"><div class="sb-l">Civil Judge Mains</div><div class="sb-v">${arch.summary.civilJudgeMainsCount}</div></div>
            <div class="stat-box"><div class="sb-l">JPSC APP (incl. Kurux)</div><div class="sb-v">${arch.summary.jpscAppCount}</div></div>
          </div>
          <a href="${esc(arch.sourcePortal)}" target="_blank" rel="noopener" class="btn btn-primary" style="display:inline-block;text-decoration:none">Open Official JPSC Paper Portal</a>
        </div>
      ` : ""}

      <div class="card">
        <h2>Official Portal Status Feed</h2>
        <table class="simple">
          <thead><tr><th>Portal</th><th>Latest</th></tr></thead>
          <tbody>
            ${portals.map((p) => `
              <tr>
                <td><a href="${esc(p.url)}" target="_blank" rel="noopener" style="color:var(--primary);font-weight:700">${esc(p.name)}</a><div class="muted">${esc(p.track)}</div></td>
                <td class="muted">${esc(p.topHighlight)}</td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    `;
  }

  // --- Coach, Sem VI College Assistant & Sync Tab ---
  function renderCoach(container) {
    const ca = AIDS.collegeAssistant || {};
    const diss = ca.dissertation || {};
    const stats = computeStats();
    const replies = COACH_FEED.coachNote?.doubtReplies || [];

    container.innerHTML = `
      <div class="card">
        <div class="row-between">
          <div>
            <h2 style="margin:0">Coach Sync Hub</h2>
            <div class="muted">Status: <b>${esc(ui.syncStatus)}</b> · Last synced: ${state.lastSyncedAt ? new Date(state.lastSyncedAt).toLocaleString("en-IN") : "Local only"}</div>
          </div>
          <button class="btn btn-primary btn-sm" id="btn-sync-now">Sync Now</button>
        </div>

        <div class="stat-grid" style="margin:12px 0">
          <div class="stat-box"><div class="sb-l">Practiced</div><div class="sb-v">${stats.totalAttempted}/${PRACTICE_QS.length}</div></div>
          <div class="stat-box"><div class="sb-l">Accuracy</div><div class="sb-v" style="color:var(--green)">${stats.acc}%</div></div>
          <div class="stat-box"><div class="sb-l">Vault</div><div class="sb-v" style="color:var(--amber)">${(state.wrongIds || []).length}</div></div>
          <div class="stat-box"><div class="sb-l">Mocks</div><div class="sb-v">${(state.mockHistory || []).length}</div></div>
        </div>

        <div class="row-gap">
          <button class="btn btn-green" id="btn-wa-share">1-Tap Share Progress on WhatsApp</button>
          <button class="btn" id="btn-copy-code">Copy SyncCode</button>
          <button class="btn" id="btn-cloud-cfg">Cloud Auto-Sync Settings</button>
        </div>

        <details style="margin-top:12px">
          <summary style="cursor:pointer;color:var(--primary);font-weight:700;font-size:0.85rem">Backup / Restore JSON or Paste SyncCode</summary>
          <div style="margin-top:8px;display:grid;gap:8px">
            <div class="row-gap">
              <button class="btn btn-sm" id="btn-export-json">Download Backup JSON</button>
              <label class="btn btn-sm" style="cursor:pointer">Import JSON <input type="file" id="inp-import-json" accept=".json" style="display:none" /></label>
            </div>
            <input type="text" id="inp-synccode" placeholder="Paste RP1Z-... or RP1J-... SyncCode to merge..." />
            <button class="btn btn-sm btn-primary" id="btn-apply-code">Merge SyncCode</button>
          </div>
        </details>
      </div>

      ${replies.length ? `
        <div class="card">
          <h2>Replies from Vikas & AI Coach</h2>
          ${replies.map((r) => `
            <div style="background:var(--surface-2);border-left:4px solid var(--green);padding:10px;border-radius:10px;margin-bottom:8px">
              <b>Re: ${esc(r.topic)}</b>
              <div style="font-size:0.85rem;margin-top:4px">${esc(r.reply)}</div>
            </div>
          `).join("")}
        </div>
      ` : ""}

      <div class="card">
        <h2>Amity Sem VI College & Project Assistant</h2>
        <div class="pill pill-warn" style="margin-bottom:8px">${esc(ca.creditAlert || "")}</div>
        <h3>Recommended LAWDS100 Dissertation</h3>
        <div style="font-weight:700;font-size:0.9rem;margin-bottom:4px">${esc(diss.recommendedTitle || "")}</div>
        <div class="muted" style="margin-bottom:10px">${esc(diss.whyItWins || "")}</div>

        ${(diss.chapters || []).map((ch) => {
          const checked = Boolean(state.dissertationChecks?.[ch.num]);
          return `
            <label class="check-row">
              <input type="checkbox" data-chap="${ch.num}" ${checked ? "checked" : ""} />
              <div>
                <b>Ch. ${ch.num}: ${esc(ch.title)}</b>
                <div class="muted">${esc(ch.tasks)}</div>
              </div>
            </label>
          `;
        }).join("")}

        <h3 style="margin-top:14px">Request College Project / Assignment / Study Help</h3>
        <p class="muted">Need an outline, case summary, moot memorial draft, or Sem VI assignment help? Log it here—it syncs directly to Vikas & your AI Coach!</p>
        <div style="display:grid;gap:8px;margin-top:8px">
          <select id="req-type">
            <option value="Dissertation">LAWDS100 Dissertation Help</option>
            <option value="Moot Court">LAW334 Moot Memorial / Oral Arg</option>
            <option value="Internship Diary">JHALSA / Civil Court Diary</option>
            <option value="College Assignment">Other College Project / Note</option>
          </select>
          <input type="text" id="req-subject" placeholder="Topic / Title (e.g., Sec 71A CNT Limitation Case List)" />
          <textarea id="req-details" placeholder="Deadline, page count, professor instructions..."></textarea>
          <button class="btn btn-gold" id="btn-add-req">Save & Sync Request to Coach</button>
        </div>
      </div>

      <div class="card">
        <h2>JHALSA & Civil Court Practice Diary (${(state.courtDiary || []).length} entries)</h2>
        <div style="display:grid;gap:8px">
          <input type="date" id="diary-date" value="${todayIso()}" />
          <input type="text" id="diary-court" placeholder="Court / Hall (e.g. JHALSA Doranda / Civil Court Ranchi CJM)" />
          <input type="text" id="diary-note" placeholder="Observed case / sections / order sheet summary..." />
          <button class="btn btn-primary btn-sm" id="btn-add-diary">Log Court Day</button>
        </div>
        ${(state.courtDiary || []).slice(-5).reverse().map((d) => `
          <div style="padding:8px 0;border-bottom:1px solid var(--border);font-size:0.84rem">
            <b>${esc(d.date)} · ${esc(d.court)}</b>
            <div class="muted">${esc(d.caseNote)}</div>
          </div>
        `).join("")}
      </div>

      ${(state.doubts?.length || state.collegeRequests?.length) ? `
        <div class="card">
          <h2>Logged Doubts (${state.doubts.length}) & College Requests (${state.collegeRequests.length})</h2>
          ${state.collegeRequests.slice().reverse().map((r) => `
            <div style="padding:8px 0;border-bottom:1px solid var(--border);font-size:0.84rem">
              <span class="pill pill-gold">${esc(r.type)}</span> <b>${esc(r.subject)}</b>
              <div class="muted">${esc(r.details)}</div>
            </div>
          `).join("")}
          ${state.doubts.slice().reverse().map((d) => `
            <div style="padding:8px 0;border-bottom:1px solid var(--border);font-size:0.84rem">
              <span class="pill pill-accent">${esc(d.qid)}</span> <b>${esc(d.topic)}</b>
              <div class="muted">${esc(d.note)}</div>
            </div>
          `).join("")}
        </div>
      ` : ""}
    `;

    document.getElementById("btn-sync-now").onclick = () => syncNow(false);
    document.getElementById("btn-wa-share").onclick = async () => {
      const msg = await buildWhatsAppMessage();
      window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, "_blank", "noopener");
    };
    document.getElementById("btn-copy-code").onclick = async () => {
      const msg = await buildWhatsAppMessage();
      await navigator.clipboard.writeText(msg);
      toast("Progress summary + SyncCode copied!");
    };
    document.getElementById("btn-cloud-cfg").onclick = openCloudConfigModal;

    document.getElementById("btn-export-json").onclick = () => {
      const blob = new Blob([JSON.stringify(buildTelemetryPayload(), null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `nyayapath-backup-${todayIso()}.json`;
      a.click();
    };
    document.getElementById("inp-import-json").onchange = async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const obj = JSON.parse(await file.text());
      mergeSnapshot(obj.state || obj);
      saveState(false);
      toast("Backup restored!");
      render();
    };
    document.getElementById("btn-apply-code").onclick = async () => {
      try {
        const val = document.getElementById("inp-synccode").value;
        const decoded = await decodeSyncCode(val);
        mergeSnapshot(decoded);
        saveState(false);
        toast("SyncCode merged cleanly!");
        render();
      } catch (err) {
        toast("Invalid SyncCode: " + err.message);
      }
    };

    document.querySelectorAll("[data-chap]").forEach((cb) => {
      cb.onchange = () => {
        state.dissertationChecks[cb.dataset.chap] = cb.checked;
        saveState(true);
      };
    });

    document.getElementById("btn-add-req").onclick = () => {
      const type = document.getElementById("req-type").value;
      const subject = document.getElementById("req-subject").value.trim();
      const details = document.getElementById("req-details").value.trim();
      if (!subject) return toast("Enter a topic or title first.");
      state.collegeRequests.push({
        id: "CR-" + Date.now(),
        type,
        subject,
        details: details || "Please help outline/draft this.",
        date: todayIso(),
        status: "open"
      });
      saveState(true);
      toast("College request saved & synced!");
      render();
    };

    document.getElementById("btn-add-diary").onclick = () => {
      const date = document.getElementById("diary-date").value || todayIso();
      const court = document.getElementById("diary-court").value.trim();
      const caseNote = document.getElementById("diary-note").value.trim();
      if (!court || !caseNote) return toast("Enter court & observation note.");
      state.courtDiary.push({ id: "CD-" + Date.now(), date, court, caseNote });
      saveState(true);
      toast("Court diary entry saved!");
      render();
    };
  }

  function openCloudConfigModal() {
    openModal(`
      <h2>Cloud Auto-Sync (Optional One-Time Phone Setup)</h2>
      <p class="muted">When connected on Home Wi-Fi (<code>sync_server.mjs</code>), sync happens automatically without any setup. To ALSO sync automatically over mobile 4G/5G from GitHub Pages, Vikas can enter your private Sync Gist ID & gist-only token once (stored strictly inside this phone's local storage):</p>
      <label style="display:block;font-size:0.8rem;font-weight:700;margin:8px 0 4px">Secret Gist ID</label>
      <input type="text" id="cfg-gist-id" value="${esc(syncCfg.gistId || "")}" placeholder="e.g. a1b2c3d4e5f6..." />
      <label style="display:block;font-size:0.8rem;font-weight:700;margin:10px 0 4px">Fine-Grained Gist Token (stored locally only)</label>
      <input type="password" id="cfg-gist-tok" value="${esc(syncCfg.gistToken || "")}" placeholder="Paste fine-grained gist token" />
      <div class="row-between" style="margin-top:14px">
        <button class="btn" id="cfg-close">Cancel</button>
        <button class="btn btn-primary" id="cfg-save">Save & Test Cloud Sync</button>
      </div>
    `);
    document.getElementById("cfg-close").onclick = closeModal;
    document.getElementById("cfg-save").onclick = async () => {
      syncCfg.gistId = document.getElementById("cfg-gist-id").value.trim();
      syncCfg.gistToken = document.getElementById("cfg-gist-tok").value.trim();
      localStorage.setItem(SYNC_CFG_KEY, JSON.stringify(syncCfg));
      closeModal();
      await syncNow(false);
    };
  }

  function openModal(html) {
    document.getElementById("modal-card").innerHTML = html;
    document.getElementById("modal-backdrop").classList.remove("hidden");
  }
  function closeModal() {
    document.getElementById("modal-backdrop").classList.add("hidden");
  }
  document.getElementById("modal-backdrop").addEventListener("click", (e) => {
    if (e.target.id === "modal-backdrop") closeModal();
  });

  // --- Main Render Router ---
  function render() {
    const view = document.getElementById("main-view");
    document.querySelectorAll(".nav-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.tab === ui.tab);
    });
    if (ui.tab === "practice") renderPractice(view);
    else if (ui.tab === "mocks") renderMocks(view);
    else if (ui.tab === "aids") renderAids(view);
    else if (ui.tab === "radar") renderRadar(view);
    else if (ui.tab === "coach") renderCoach(view);
  }

  // --- Global Bindings & PWA Registration ---
  document.querySelectorAll(".nav-btn").forEach((b) => {
    b.addEventListener("click", () => {
      ui.tab = b.dataset.tab;
      render();
      window.scrollTo({ top: 0, behavior: "instant" });
    });
  });

  document.getElementById("btn-sync-quick").onclick = () => {
    ui.tab = "coach";
    render();
    syncNow(false);
  };

  const savedTheme = localStorage.getItem(THEME_KEY) || "dark";
  document.documentElement.setAttribute("data-theme", savedTheme);
  document.getElementById("btn-theme").textContent = savedTheme === "dark" ? "Day" : "Dark";
  document.getElementById("btn-theme").onclick = () => {
    const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    localStorage.setItem(THEME_KEY, next);
    document.getElementById("btn-theme").textContent = next === "dark" ? "Day" : "Dark";
  };

  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    ui.deferredPrompt = e;
    const btn = document.getElementById("btn-install");
    btn.classList.remove("hidden");
    btn.onclick = async () => {
      ui.deferredPrompt.prompt();
      await ui.deferredPrompt.userChoice;
      ui.deferredPrompt = null;
      btn.classList.add("hidden");
    };
  });

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  }

  updateHeaderStats();
  render();
  pullCoachFeedOnStart();
})();
