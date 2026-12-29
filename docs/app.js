/* ShadowFlow Static PWA UI Controller (GitHub Pages Ready) */

const SPEEDS = [0.75, 0.9, 1.0, 1.15];

const state = {
  tab: "today",
  topics: [],
  topicMap: {},
  lessons: [],
  todayModule: "vlog_basic",
  exploreModule: "vlog_basic",
  exploreCreator: "all",
  exploreTag: "all",
  exploreStars: 0,
  exploreMastery: "all",
  exploreQuery: "",
  hfCategory: "all",
  hfQuery: "",
  lesson: null,
  studioTab: "lyrics", // 'lyrics' | 'practice'
  subMode: "bilingual", // 'blind' | 'bilingual' | 'en' | 'cloze'
  expandedChunkKey: null,
  currentLineIdx: 0,
  loopEnabled: false,
  speedIdx: 2,
  ytReady: false,
  ytPlayer: null,
  srsYtPlayer: null,
  pollTimer: null,
  isRecording: false,
  mediaRecorder: null,
  audioChunks: [],
  lastRecordingUrl: null,
  recognition: null,
  spokenBuffer: "",
  audioCtx: null,
  analyser: null,
  waveRaf: null,
  srsMode: "speak", // 'speak' | 'audio' | 'chinglish'
  practiceScope: "all", // 'all' | 'due' | 'saved'
  practiceTopic: "all",
  practiceRound: [],
  practiceHits: 0,
  practiceMissed: [],
  practiceRec: null,
  practiceListening: false,
  srsAll: [],
  srsIdx: 0,
  srsRevealed: false,
  srsHintLevel: 0,
};

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

function showToast(msg) {
  const el = $("#toast");
  el.textContent = msg;
  el.classList.remove("hidden");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.add("hidden"), 2800);
}

function fmtSec(s) {
  const sec = Math.max(0, Math.floor(s || 0));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
}

function escapeHtml(str = "") {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function masteryLabel(status) {
  return { new: "尚未開始", exposed: "已接觸", practiced: "跟讀中", mastered: "✅ 已吸收" }[status] || "尚未開始";
}

function ytThumb(ytId) {
  return `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`;
}

// ---------- YouTube IFrame API ----------

window.onYouTubeIframeAPIReady = () => {
  state.ytReady = true;
  if (state.lesson) mountStudioPlayer(state.lesson.youtube_id, state.lesson.start_sec);
};

function mountStudioPlayer(videoId, startSec = 0) {
  if (!window.YT || !window.YT.Player) return;
  if (state.ytPlayer && typeof state.ytPlayer.loadVideoById === "function") {
    state.ytPlayer.cueVideoById({ videoId, startSeconds: startSec });
    return;
  }
  state.ytPlayer = new YT.Player("ytPlayerContainer", {
    videoId,
    playerVars: { rel: 0, modestbranding: 1, playsinline: 1, start: Math.floor(startSec) },
    events: {
      onReady: () => state.ytPlayer.setPlaybackRate(SPEEDS[state.speedIdx]),
      onStateChange: (e) => {
        const playing = e.data === YT.PlayerState.PLAYING;
        $("#btnPlayToggle").textContent = playing ? "⏸ 暫停" : "▶ 播放";
        if (playing) startSyncPolling();
        else stopSyncPolling();
      },
    },
  });
}

function playSrsClip(videoId, startSec, endSec) {
  if (!window.YT || !window.YT.Player) {
    showToast("YouTube 播放器載入中，請稍候 1 秒再按一次");
    return;
  }
  clearTimeout(playSrsClip._stopT);
  const durationMs = Math.max(2000, (endSec - startSec + 0.4) * 1000);

  if (state.srsYtPlayer && typeof state.srsYtPlayer.loadVideoById === "function") {
    state.srsYtPlayer.loadVideoById({ videoId, startSeconds: Math.max(0, startSec - 0.15) });
    playSrsClip._stopT = setTimeout(() => {
      try { state.srsYtPlayer.pauseVideo(); } catch (_) {}
    }, durationMs);
  } else {
    state.srsYtPlayer = new YT.Player("srsYtPlayer", {
      height: "1",
      width: "1",
      videoId,
      playerVars: { autoplay: 1, start: Math.floor(startSec), playsinline: 1 },
      events: {
        onReady: (ev) => {
          ev.target.seekTo(Math.max(0, startSec - 0.15), true);
          ev.target.playVideo();
          playSrsClip._stopT = setTimeout(() => {
            try { ev.target.pauseVideo(); } catch (_) {}
          }, durationMs);
        },
      },
    });
  }
}

function startSyncPolling() {
  stopSyncPolling();
  state.pollTimer = setInterval(() => {
    if (!state.ytPlayer || !state.lesson || typeof state.ytPlayer.getCurrentTime !== "function") return;
    const t = state.ytPlayer.getCurrentTime();
    const lines = state.lesson.lines || [];
    if (!lines.length) return;

    if (state.loopEnabled) {
      const activeLine = lines[state.currentLineIdx];
      if (activeLine && t >= activeLine.end_sec + 0.12) {
        state.ytPlayer.seekTo(activeLine.start_sec, true);
        return;
      }
    }

    if (state.subMode === "blind" && t >= state.lesson.end_sec + 0.3) {
      state.ytPlayer.pauseVideo();
      return;
    }

    const foundIdx = lines.findIndex((l) => t >= l.start_sec - 0.25 && t <= l.end_sec + 0.2);
    if (foundIdx !== -1 && foundIdx !== state.currentLineIdx && !state.loopEnabled) {
      state.currentLineIdx = foundIdx;
      highlightActiveLine();
    }
  }, 120);
}

function stopSyncPolling() {
  clearInterval(state.pollTimer);
}

// ---------- Navigation ----------

function switchTab(tab) {
  state.tab = tab;
  $$(".tab-view").forEach((el) => el.classList.toggle("active", el.id === `tab-${tab}`));
  $$(".nav-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
  $$(".rail-mod-btn").forEach((b) => {
    b.classList.toggle("active", tab === "explore" && b.dataset.railmod === state.exploreModule);
  });

  if (tab === "today") loadToday();
  if (tab === "explore") loadExplore();
  if (tab === "studio") {
    if (!state.lesson) {
      const list = window.ShadowEngine.listLessons({});
      if (list.length) openLesson(list[0].id);
    }
  }
  if (tab === "review") loadReviewTab();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function starsText(n) {
  return "⭐️".repeat(Math.max(1, Math.min(3, Number(n) || 2)));
}

function moduleBadge(mod) {
  const map = {
    vlog_basic: ["🎬 Vlog入門", "vlog"],
    vlog_adv: ["💭 Vlog進階", "vlog-adv"],
    workplace: ["💼 職場口語", "work"],
    ielts_ted: ["🎯 雅思＆演講", "ted"],
  };
  const [label, cls] = map[mod] || ["🎬 口語", "vlog"];
  return `<span class="format-chip ${cls}">${label}</span>`;
}

function speakNative(text) {
  if (!window.speechSynthesis) return showToast("此瀏覽器不支援語音朗讀");
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "en-US";
  u.rate = 0.94;
  window.speechSynthesis.speak(u);
}

// ---------- TAB 1: TODAY ----------

function loadToday() {
  const data = window.ShadowEngine.getToday(state.todayModule);
  state.topics = data.topics || [];
  state.topicMap = Object.fromEntries(state.topics.map((t) => [t.id, t]));

  $("#todayMinutesVal").textContent = data.today_minutes.toFixed(1);
  $("#todayGoalLbl").textContent = data.daily_goal_minutes;
  $("#todayDueVal").textContent = data.due_srs_count;
  $("#todayStreakVal").textContent = data.streak_days;
  $("#headerStreak").textContent = `🔥 ${data.streak_days} 天`;
  updateDueBadges(data.due_srs_count);

  const mods = window.ShadowEngine.getModules();
  mods.forEach((m) => {
    const rc = $(`#rc_${m.id}`);
    if (rc) rc.textContent = m.count;
  });

  $("#homeDirectoryGrid").innerHTML = mods
    .map(
      (m) => `
      <button class="dir-card" data-dirmod="${m.id}">
        <div class="dir-card-top">
          <span class="dir-icon">${m.icon}</span>
          <span class="dir-count">${m.count}${m.id === "high_freq" ? " 組" : " 堂"}</span>
        </div>
        <div class="dir-title">${escapeHtml(m.short)}</div>
        <div class="dir-desc">${escapeHtml(m.desc)}</div>
      </button>`
    )
    .join("");

  $$("#homeDirectoryGrid .dir-card").forEach((c) => {
    c.addEventListener("click", () => {
      state.exploreModule = c.dataset.dirmod;
      state.exploreCreator = "all";
      state.exploreTag = "all";
      state.exploreStars = 0;
      state.exploreMastery = "all";
      state.exploreQuery = "";
      if ($("#lessonSearchInput")) $("#lessonSearchInput").value = "";
      switchTab("explore");
    });
  });

  const aiBadge = $("#importAiBadge");
  if (aiBadge) {
    if (data.has_gemini_key) {
      aiBadge.textContent = "✨ Gemini AI 已啟用";
      aiBadge.classList.add("active");
    } else {
      aiBadge.textContent = "⚡ 免費規則模式";
      aiBadge.classList.remove("active");
    }
  }

  const pick = data.daily_pick;
  if (pick) {
    const chips = (pick.preview_chunks || [])
      .map((c) => `<span class="preview-chip">${escapeHtml(c.phrase)} · ${escapeHtml(c.meaning_zh)}</span>`)
      .join("");
    const tagText = (pick.tags || []).slice(0, 3).map((t) => `#${t}`).join(" ");

    $("#dailyPickContainer").innerHTML = `
      <div class="pick-inner">
        <div class="pick-thumb">
          <img src="${ytThumb(pick.youtube_id)}" alt="${escapeHtml(pick.title)}" />
          <span class="thumb-dur">${pick.duration_sec}s</span>
        </div>
        <div class="pick-body">
          <div class="pick-meta-line">${escapeHtml(pick.creator || pick.channel)} · ${escapeHtml(tagText)} · ${starsText(pick.stars)}</div>
          <h3>${escapeHtml(pick.title)}</h3>
          <p class="muted">${escapeHtml(pick.summary_zh)}</p>
          <div class="preview-chips">${chips}</div>
          <div style="margin-top:8px; display:flex; gap:8px; flex-wrap:wrap;">
            <button class="primary-btn" id="startDailyPickBtn">開始跟讀</button>
            <button class="ghost-btn sm" id="goExploreAllBtn">瀏覽同分類 →</button>
          </div>
        </div>
      </div>
    `;
    $("#startDailyPickBtn").addEventListener("click", () => openLesson(pick.id));
    $("#goExploreAllBtn").addEventListener("click", () => {
      state.exploreModule = state.todayModule;
      state.exploreCreator = "all";
      state.exploreTag = "all";
      state.exploreStars = 0;
      state.exploreMastery = "all";
      switchTab("explore");
    });
  }
}

function updateDueBadges(count) {
  [$("#railDueBadge"), $("#mobileDueBadge")].forEach((b) => {
    if (!b) return;
    b.textContent = count;
    b.classList.toggle("hidden", count <= 0);
  });
}

// ---------- TAB 2: EXPLORE & IMPORT ----------

function loadExplore() {
  state.topics = window.ShadowEngine.getTopics();
  state.topicMap = Object.fromEntries(state.topics.map((t) => [t.id, t]));

  const modules = window.ShadowEngine.getModules();
  modules.forEach((m) => {
    const rc = $(`#rc_${m.id}`);
    if (rc) rc.textContent = m.count;
  });
  $$(".rail-mod-btn").forEach((b) => {
    b.classList.toggle("active", state.tab === "explore" && b.dataset.railmod === state.exploreModule);
  });

  $("#exploreModuleStrip").innerHTML = modules
    .map(
      (m) => `
      <button class="mod-tab ${state.exploreModule === m.id ? "active" : ""}" data-mod="${m.id}">
        <span>${m.icon} ${m.short}</span>
        <em class="mod-cnt">${m.count}</em>
      </button>`
    )
    .join("");

  $$("#exploreModuleStrip .mod-tab").forEach((b) => {
    b.addEventListener("click", () => {
      state.exploreModule = b.dataset.mod;
      state.exploreCreator = "all";
      state.exploreTag = "all";
      state.exploreStars = 0;
      state.exploreMastery = "all";
      loadExplore();
    });
  });

  const isHf = state.exploreModule === "high_freq";
  $("#videoSearchRow").classList.toggle("hidden", isHf);
  $("#videoCatalogSection").classList.toggle("hidden", isHf);
  $("#highFreqSection").classList.toggle("hidden", !isHf);

  if (isHf) {
    renderHighFreqSection();
    return;
  }

  const facets = window.ShadowEngine.getFilterFacets(state.exploreModule);
  const activeFilterCount =
    (state.exploreCreator !== "all" ? 1 : 0) +
    (state.exploreTag !== "all" ? 1 : 0) +
    (state.exploreStars > 0 ? 1 : 0) +
    (state.exploreMastery !== "all" ? 1 : 0);

  const fBtn = $("#toggleMobileFiltersBtn");
  fBtn.textContent = activeFilterCount > 0 ? `🎛️ 篩選 (${activeFilterCount})` : "🎛️ 篩選";
  fBtn.classList.toggle("has-active", activeFilterCount > 0);

  // Quick single-line tag rail always visible above cards on mobile
  $("#quickTagRail").innerHTML = [
    `<button class="q-tag ${state.exploreTag === "all" ? "active" : ""}" data-qt="all">全部話題</button>`,
    ...facets.tags.map(
      (t) => `<button class="q-tag ${state.exploreTag === t.name ? "active" : ""}" data-qt="${escapeHtml(t.name)}">#${escapeHtml(t.name)}</button>`
    ),
  ].join("");
  $$("#quickTagRail .q-tag").forEach((b) => {
    b.addEventListener("click", () => {
      state.exploreTag = b.dataset.qt;
      loadExplore();
    });
  });

  $("#facetCreatorPills").innerHTML = [
    `<button class="f-pill ${state.exploreCreator === "all" ? "active" : ""}" data-c="all">全部</button>`,
    ...facets.creators.map(
      (c) => `<button class="f-pill ${state.exploreCreator === c.name ? "active" : ""}" data-c="${escapeHtml(c.name)}">${escapeHtml(c.name)} (${c.count})</button>`
    ),
  ].join("");
  $$("#facetCreatorPills .f-pill").forEach((b) => {
    b.addEventListener("click", () => {
      state.exploreCreator = b.dataset.c;
      loadExplore();
    });
  });

  $("#facetTagPills").innerHTML = [
    `<button class="f-pill ${state.exploreTag === "all" ? "active" : ""}" data-tg="all">全部</button>`,
    ...facets.tags.map(
      (t) => `<button class="f-pill ${state.exploreTag === t.name ? "active" : ""}" data-tg="${escapeHtml(t.name)}">${escapeHtml(t.name)} (${t.count})</button>`
    ),
  ].join("");
  $$("#facetTagPills .f-pill").forEach((b) => {
    b.addEventListener("click", () => {
      state.exploreTag = b.dataset.tg;
      loadExplore();
    });
  });

  $$("#facetStarPills .f-pill").forEach((b) => {
    b.classList.toggle("active", Number(b.dataset.stars) === state.exploreStars);
  });
  $$("#facetMasteryPills .f-pill").forEach((b) => {
    b.classList.toggle("active", b.dataset.mastery === state.exploreMastery);
  });

  const q = (state.exploreQuery || "").trim().toLowerCase();
  const base = window.ShadowEngine.listLessons({
    module: state.exploreModule,
    creator: state.exploreCreator,
    tag: state.exploreTag,
    stars: state.exploreStars,
    mastery: state.exploreMastery,
  });
  state.lessons = q
    ? base.filter(
        (l) =>
          l.title.toLowerCase().includes(q) ||
          (l.creator || l.channel || "").toLowerCase().includes(q) ||
          (l.tags || []).some((t) => t.toLowerCase().includes(q)) ||
          (l.summary_zh || "").toLowerCase().includes(q)
      )
    : base;
  renderExploreGrid();
}

function renderHighFreqSection() {
  const res = window.ShadowEngine.getHighFreqExpressions(state.hfCategory, state.hfQuery);
  $("#hfCategoryPills").innerHTML = [
    `<button class="f-pill ${state.hfCategory === "all" ? "active" : ""}" data-cat="all">全部 (${res.total})</button>`,
    ...res.categories.map(
      (cat) => `<button class="f-pill ${state.hfCategory === cat ? "active" : ""}" data-cat="${escapeHtml(cat)}">${escapeHtml(cat)}</button>`
    ),
  ].join("");

  $$("#hfCategoryPills .f-pill").forEach((b) => {
    b.addEventListener("click", () => {
      state.hfCategory = b.dataset.cat;
      renderHighFreqSection();
    });
  });

  const grid = $("#hfCardsGrid");
  if (!res.items.length) {
    grid.innerHTML = `<div class="empty-state">找不到符合關鍵字的高頻表達，換個詞搜尋看看！</div>`;
    return;
  }

  grid.innerHTML = res.items
    .map(
      (x) => `
      <div class="hf-card clickable-hf" data-hfid="${x.id}">
        <div class="hf-top">
          <span class="topic-chip">${escapeHtml(x.category)}</span>
          <div style="display:flex; gap:6px;">
            <button class="ghost-btn sm hf-speak-btn" data-text="${escapeHtml(x.phrase)}">🔊 發音</button>
            <button class="ghost-btn sm hf-open-btn" data-hfid="${x.id}">🎭 實戰延伸 →</button>
          </div>
        </div>
        <div class="hf-phrase">${escapeHtml(x.phrase)}</div>
        <div style="font-weight:700; font-size:14px;">${escapeHtml(x.meaning_zh)}</div>
        <div class="contrast-line">別再直譯：<s>${escapeHtml(x.chinglish)}</s></div>
        <div class="speech-tip">🗣️ 連音提示：${escapeHtml(x.tip)}</div>
        <div class="hf-example">
          <div><b>例：</b>${escapeHtml(x.example)} <button class="inline-speak" data-text="${escapeHtml(x.example)}">🔊</button></div>
          <div class="muted" style="font-size:12px;">${escapeHtml(x.example_zh)}</div>
        </div>
      </div>`
    )
    .join("");

  $$("#hfCardsGrid .hf-speak-btn, #hfCardsGrid .inline-speak").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      speakNative(btn.dataset.text);
    });
  });
  $$("#hfCardsGrid .hf-open-btn, #hfCardsGrid .clickable-hf").forEach((el) => {
    el.addEventListener("click", () => {
      const expr = res.items.find((x) => x.id === el.dataset.hfid);
      if (expr) openHfDetailDrawer(expr);
    });
  });
}

// ---------- High-Frequency Scenario Drawer & 4-Turn Interactive Roleplay ----------

const rpState = {
  expr: null,
  scenario: null,
  dialogue: [],
  active: false,
  turnIdx: 0,
  rec: null,
};

function stopRoleplay() {
  rpState.active = false;
  if (rpState.rec) {
    try { rpState.rec.stop(); } catch (_) {}
    rpState.rec = null;
  }
  window.speechSynthesis?.cancel();
}

function openHfDetailDrawer(expr) {
  stopRoleplay();
  const scenario = window.resolveScenarioForExpr ? window.resolveScenarioForExpr(expr) : null;
  if (!scenario) return;

  rpState.expr = expr;
  rpState.scenario = scenario;
  rpState.dialogue = [...scenario.dialogue];
  rpState.active = false;
  rpState.turnIdx = 0;

  $("#hfdCategory").textContent = `${expr.category} · ${scenario.title}`;
  $("#hfdPhrase").textContent = expr.phrase;
  $("#hfdMeaning").textContent = expr.meaning_zh;
  $("#hfdContrast").innerHTML = expr.chinglish ? `避開中式直譯：<s>${escapeHtml(expr.chinglish)}</s>` : "";
  $("#hfdTip").textContent = `🗣️ 連音/重音：${expr.tip || "自然連讀帶過功能詞"}`;

  // 1. Real YouTube Clips (YouGlish exact phrase + YouTube scenario search + related in-app Vlogs!)
  const cleanQ = expr.phrase.replace(/[?!.,]/g, "").trim();
  $("#hfdYouglishLink").href = `https://youglish.com/pronounce/${encodeURIComponent(cleanQ)}/english/us`;
  $("#hfdYtSearchLink").href = `https://www.youtube.com/results?search_query=${encodeURIComponent(scenario.yt_query)}`;

  const allLessons = window.ShadowEngine.listLessons({});
  const matchedVlogs = (scenario.related_lesson_ids || [])
    .map((ytId) => allLessons.find((l) => l.youtube_id === ytId))
    .filter(Boolean)
    .slice(0, 2);

  $("#hfdRelatedVlogs").innerHTML = matchedVlogs.length
    ? `<div class="muted" style="font-size:12px; margin:8px 0 5px;">站內相關實境跟讀課（點擊直接進跟讀室）：</div>` +
      matchedVlogs
        .map(
          (l) => `
        <button class="related-vlog-pill" data-lid="${l.id}">
          <span>🎧 ${escapeHtml(l.creator || l.channel)} · ${escapeHtml(l.title.split("—")[0].trim())}</span>
          <em>→</em>
        </button>`
        )
        .join("")
    : "";

  $$("#hfdRelatedVlogs .related-vlog-pill").forEach((btn) => {
    btn.addEventListener("click", () => {
      $("#hfDetailModal").classList.add("hidden");
      stopRoleplay();
      openLesson(Number(btn.dataset.lid));
    });
  });

  // 2. Related Modifiers / Word Swaps Toolkit
  $("#hfdModTitle").textContent = `🧩 ${scenario.title.replace(/^[^\s]+\s*/, "")}延伸替換詞（點一下聽發音）`;
  $("#hfdModifiersGrid").innerHTML = (scenario.modifiers || [])
    .map(
      (m) => `
      <button class="mod-chip-btn" data-en="${escapeHtml(m.en)}">
        <b>${escapeHtml(m.en)}</b>
        <span>${escapeHtml(m.zh)}</span>
      </button>`
    )
    .join("");
  $$("#hfdModifiersGrid .mod-chip-btn").forEach((b) => {
    b.addEventListener("click", () => speakNative(b.dataset.en.split("/")[0].trim()));
  });

  // 3. Dialogue & Roleplay setup
  const settings = window.ShadowEngine.getSettings();
  $("#btnAiGenDialogue").classList.toggle("hidden", !settings.has_gemini_key);
  $("#roleplayDock").classList.add("hidden");
  $("#rpFeedback").classList.add("hidden");
  $("#btnStartRoleplay").textContent = "🎭 輪流語音對練";

  renderHfDialogue();
  $("#hfDetailModal").classList.remove("hidden");
}

function renderHfDialogue() {
  $("#hfdDialogueBox").innerHTML = rpState.dialogue
    .map((line, i) => {
      const isCurrent = rpState.active && i === rpState.turnIdx;
      const isDone = rpState.active && i < rpState.turnIdx;
      return `
        <div class="dlg-row ${line.role} ${isCurrent ? "current" : ""} ${isDone ? "done" : ""}" data-didx="${i}">
          <div class="dlg-speaker">${escapeHtml(line.speaker)} ${isCurrent && line.role === "you" ? "· 👈 輪到你說！" : ""}</div>
          <div class="dlg-bubble">
            <div class="dlg-en">${escapeHtml(line.en)}</div>
            <div class="dlg-zh">${escapeHtml(line.zh)}</div>
          </div>
        </div>`;
    })
    .join("");

  $$("#hfdDialogueBox .dlg-row").forEach((row) => {
    row.addEventListener("click", () => {
      const idx = Number(row.dataset.didx);
      if (rpState.dialogue[idx]) speakNative(rpState.dialogue[idx].en);
    });
  });
}

function runRoleplayTurn() {
  if (!rpState.active) return;
  if (rpState.turnIdx >= rpState.dialogue.length) {
    rpState.active = false;
    $("#rpStatusText").textContent = "🎉 太棒了！你已完成整段 4 回合真實對話！";
    $("#btnRpSpeak").classList.add("hidden");
    $("#btnRpNext").textContent = "🔁 再練一遍";
    renderHfDialogue();
    return;
  }

  renderHfDialogue();
  const cur = rpState.dialogue[rpState.turnIdx];
  $("#rpFeedback").classList.add("hidden");

  if (cur.role === "other") {
    $("#btnRpSpeak").classList.add("hidden");
    $("#btnRpListenModel").classList.add("hidden");
    $("#btnRpNext").textContent = "跳過 ⏭";
    $("#rpStatusText").textContent = `🔊 ${cur.speaker} 正在說話…`;
    if (window.speechSynthesis) {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(cur.en);
      u.lang = "en-US";
      u.rate = 0.94;
      u.onend = () => {
        if (!rpState.active) return;
        rpState.turnIdx++;
        runRoleplayTurn();
      };
      window.speechSynthesis.speak(u);
    } else {
      setTimeout(() => {
        if (rpState.active) { rpState.turnIdx++; runRoleplayTurn(); }
      }, 1500);
    }
  } else {
    $("#btnRpSpeak").classList.remove("hidden");
    $("#btnRpSpeak").textContent = "🎙️ 按下開口回話";
    $("#btnRpListenModel").classList.remove("hidden");
    $("#btnRpNext").textContent = "下一句 ⏭";
    $("#rpStatusText").textContent = "👉 輪到你回話！看著上方右邊氣泡直接開口說：";
  }
}

function speakRoleplayUserTurn() {
  const cur = rpState.dialogue[rpState.turnIdx];
  if (!cur) return;
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRec) return showToast("此瀏覽器不支援語音辨識，請先點「🔊 聽示範」跟著唸再按「下一句」！");

  const btn = $("#btnRpSpeak");
  const fb = $("#rpFeedback");
  let heard = "";
  const rec = new SpeechRec();
  rec.lang = "en-US";
  rec.interimResults = true;
  rec.onstart = () => {
    btn.classList.add("recording");
    btn.textContent = "🎙️ 聆聽中… 說完自動核對";
  };
  rec.onresult = (ev) => {
    let t = "";
    for (let i = 0; i < ev.results.length; i++) t += ev.results[i][0].transcript + " ";
    heard = t.trim();
    $("#rpStatusText").textContent = `你說：「${heard}」`;
  };
  rec.onend = () => {
    btn.classList.remove("recording");
    btn.textContent = "🎙️ 再說一次";
    if (!heard) return;
    const chk = window.ShadowEngine.checkSpokenAnswer(cur.en, heard);
    fb.classList.remove("hidden");
    if (chk.score >= 65) {
      fb.className = "drill-feedback ok";
      fb.innerHTML = `✅ <strong>漂亮！（命中 ${chk.score}%）</strong> 馬上進入下一回合！`;
      setTimeout(() => {
        if (rpState.active) { rpState.turnIdx++; runRoleplayTurn(); }
      }, 1100);
    } else {
      fb.className = "drill-feedback warn";
      fb.innerHTML = `💡 命中 ${chk.score}% — 可按「再說一次」多練一遍，或直接按「下一句 ⏭」繼續！`;
    }
  };
  rpState.rec = rec;
  try { rec.start(); } catch (_) {}
}

async function generateAiDialogueForExpr() {
  const expr = rpState.expr;
  if (!expr) return;
  const btn = $("#btnAiGenDialogue");
  btn.disabled = true;
  btn.textContent = "AI 生成中…";
  try {
    const res = await window.ShadowEngine.generateScenarioDialogue(expr);
    if (res && Array.isArray(res.dialogue) && res.dialogue.length >= 2) {
      rpState.dialogue = res.dialogue;
      rpState.active = false;
      rpState.turnIdx = 0;
      $("#roleplayDock").classList.add("hidden");
      renderHfDialogue();
      showToast("✨ 已生成這句表達的全新 4 回合對話！");
    } else {
      showToast("無法生成新對話，請確認設定裡的 Gemini API Key");
    }
  } finally {
    btn.disabled = false;
    btn.textContent = "✨ AI 換新對話";
  }
}

function renderExploreGrid() {
  const grid = $("#exploreLessonGrid");
  if (!state.lessons.length) {
    grid.innerHTML = `<div class="empty-state">找不到符合條件的課程，試著清除搜尋字或切換篩選條件！</div>`;
    return;
  }
  grid.innerHTML = state.lessons
    .map((l) => {
      const tagsHtml = (l.tags || []).slice(0, 3).map((tg) => `<span class="soft-tag">#${escapeHtml(tg)}</span>`).join("");
      const dotText = { new: "• 未學", exposed: "• 已接觸", practiced: "• 跟讀中", mastered: "✓ 已吸收" }[l.mastery_status] || "• 未學";
      return `
        <article class="lesson-card" data-id="${l.id}">
          <div class="lesson-card-thumb">
            <img src="${ytThumb(l.youtube_id)}" alt="${escapeHtml(l.title)}" loading="lazy" />
            <span class="thumb-dur">${l.duration_sec}s</span>
          </div>
          <div class="lesson-card-body">
            <div class="lesson-card-creator">
              <span>${escapeHtml(l.creator || l.channel)} · ${starsText(l.stars)}</span>
              <span class="status-dot ${l.mastery_status}">${dotText}</span>
            </div>
            <div class="lesson-card-title">${escapeHtml(l.title)}</div>
            <div class="lesson-card-tags">${tagsHtml}</div>
          </div>
        </article>
      `;
    })
    .join("");

  $$("#exploreLessonGrid .lesson-card").forEach((card) => {
    card.addEventListener("click", () => openLesson(Number(card.dataset.id)));
  });
}

async function handleImportSubmit(e) {
  e.preventDefault();
  const btn = $("#importSubmitBtn");
  const fb = $("#importFeedback");
  const url = $("#ytUrlInput").value.trim();
  const module = $("#importModuleSelect").value;
  const topic = $("#importTopicSelect").value;
  const customTags = $("#importCustomTags").value.trim();
  const transcriptText = $("#importTranscriptInput").value.trim();

  btn.disabled = true;
  btn.textContent = "正在解析與拆解道地語塊…";
  fb.classList.add("hidden");

  try {
    const lesson = await window.ShadowEngine.importLesson({ url, topic, module, stars: 2, customTags, transcriptText, startSec: 0 });
    fb.textContent = `✅ 建立成功！已切分 ${lesson.lines.length} 句與 ${lesson.chunks.length} 個語塊（${lesson.analyzed_by === "gemini" ? "Gemini AI 深度拆解" : "本地規則模式"}）。`;
    fb.className = "import-feedback ok";
    $("#ytUrlInput").value = "";
    $("#importCustomTags").value = "";
    $("#importTranscriptInput").value = "";
    state.exploreModule = module;
    state.exploreCreator = "all";
    state.exploreTag = "all";
    loadExplore();
    setTimeout(() => openLesson(lesson.id), 650);
  } catch (err) {
    fb.textContent = `❌ ${err.message}`;
    fb.className = "import-feedback err";
  } finally {
    btn.disabled = false;
    btn.textContent = "✨ 解析並建立跟讀課";
  }
}

// ---------- TAB 3: UNIFIED MINIMALIST SHADOWING STUDIO ----------

function openLesson(lessonId) {
  const lesson = window.ShadowEngine.getLesson(lessonId);
  if (!lesson) return showToast("找不到該課程");

  state.lesson = lesson;
  state.currentLineIdx = 0;
  state.loopEnabled = false;
  state.lastRecordingUrl = null;
  state.studioTab = "lyrics";
  state.subMode = "bilingual";
  state.expandedChunkKey = null;

  $("#btnLoopToggle").textContent = "🔁 循環";
  $("#btnLoopToggle").classList.remove("active");
  $("#btnCompareAudio").classList.add("hidden");
  $("#shadowResultBox").classList.add("hidden");
  $("#outputEvalResult").classList.add("hidden");
  $("#outputUserInput").value = "";

  switchTab("studio");
  renderStudioHeader();
  setStudioTab("lyrics");
  setSubMode("bilingual");
  mountStudioPlayer(lesson.youtube_id, lesson.start_sec);
}

function renderStudioHeader() {
  const l = state.lesson;
  if (!l) return;
  $("#studioEmpty").classList.add("hidden");
  $("#studioWorkspace").classList.remove("hidden");

  $("#studioTopicChip").textContent = l.creator || l.channel || "YouTube";
  $("#studioDiffChip").textContent = `${starsText(l.stars)} · ${l.duration_sec}s`;
  const mChip = $("#studioMasteryChip");
  mChip.textContent = masteryLabel(l.mastery_status);
  mChip.className = `mastery-chip ${l.mastery_status}`;
  $("#studioTitle").textContent = l.title;
  $("#studioWhyAuthentic").textContent = l.why_authentic || l.summary_zh;

  renderUnifiedTranscript();
  renderPracticeSubtab();
}

function setStudioTab(tabName) {
  state.studioTab = tabName;
  $$("#studioSubtabs .subtab-btn").forEach((b) => b.classList.toggle("active", b.dataset.stab === tabName));
  $("#studioTab-lyrics").classList.toggle("hidden", tabName !== "lyrics");
  $("#studioTab-practice").classList.toggle("hidden", tabName !== "practice");
}

function setSubMode(mode) {
  state.subMode = mode;
  $$("#subModePills .sm-pill").forEach((b) => b.classList.toggle("active", b.dataset.submode === mode));
  $("#blindModeCard").classList.toggle("hidden", mode !== "blind");
  $("#unifiedTranscriptList").classList.toggle("hidden", mode === "blind");
  if (mode !== "blind") renderUnifiedTranscript();
}

function highlightChunksInteractive(text, chunks, lineIdx) {
  let html = escapeHtml(text);
  (chunks || []).forEach((c, ci) => {
    const clean = c.phrase.replace(/\s*\+\s*V-ing/i, "").trim();
    if (!clean || clean.length < 3) return;
    const re = new RegExp(`(${clean.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "ig");
    html = html.replace(re, `<span class="inline-chunk tap-chunk" data-lidx="${lineIdx}" data-cidx="${ci}" title="點擊看道地解析">$1</span>`);
  });
  return html;
}

function renderUnifiedTranscript() {
  const l = state.lesson;
  if (!l) return;
  const lines = l.lines || [];
  const chunks = l.chunks || [];
  const doneCount = lines.filter((x) => x.best_score >= 70).length;
  $("#studioProgressLbl").textContent = `已達標 ${doneCount} / ${lines.length} 句`;

  const phraseWords = new Set(
    chunks.flatMap((c) => c.phrase.toLowerCase().replace(/\+\s*v-ing/gi, "").split(/[^a-z']+/).filter((w) => w.length > 2))
  );

  $("#unifiedTranscriptList").innerHTML = lines
    .map((ln, idx) => {
      let enHtml = "";
      if (state.subMode === "cloze") {
        enHtml = ln.text_en
          .split(/(\s+)/)
          .map((token) => {
            if (/^\s+$/.test(token)) return token;
            const clean = token.toLowerCase().replace(/[^a-z']/g, "");
            return phraseWords.has(clean)
              ? `<span class="masked-word" title="點擊偷看">${escapeHtml(token)}</span>`
              : escapeHtml(token);
          })
          .join("");
      } else {
        enHtml = highlightChunksInteractive(ln.text_en, chunks, idx);
      }

      // Check if an inline chunk popover is expanded for this sentence
      let inlineCardHtml = "";
      if (state.expandedChunkKey && state.expandedChunkKey.startsWith(`${idx}:`)) {
        const ci = Number(state.expandedChunkKey.split(":")[1]);
        const c = chunks[ci];
        if (c) {
          inlineCardHtml = `
            <div class="inline-popover" onclick="event.stopPropagation()">
              <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
                <b style="color:var(--ink);">${escapeHtml(c.phrase)}</b>
                <div style="display:flex; gap:6px; align-items:center;">
                  <button class="ghost-btn sm pop-speak" data-txt="${escapeHtml(c.phrase)}">🔊</button>
                  <button class="icon-btn pop-close" style="width:26px;height:26px;font-size:12px;">✕</button>
                </div>
              </div>
              <div style="font-size:13.5px; font-weight:600; margin-top:3px;">${escapeHtml(c.meaning_zh)}</div>
              ${c.chinglish_contrast ? `<div class="contrast-line">避免直譯：<s>${escapeHtml(c.chinglish_contrast)}</s></div>` : ""}
              ${c.connected_speech ? `<div class="speech-tip" style="margin-top:4px;">🗣️ ${escapeHtml(c.connected_speech)}</div>` : ""}
            </div>`;
        }
      }

      return `
        <div class="t-line ${idx === state.currentLineIdx ? "active" : ""}" data-idx="${idx}">
          <div class="t-line-top">
            <span class="t-time">${fmtSec(ln.start_sec)}</span>
            ${ln.best_score > 0 ? `<span class="t-score-badge">${Math.round(ln.best_score)}%</span>` : ""}
          </div>
          <div class="t-en">${enHtml}</div>
          ${state.subMode === "bilingual" && ln.text_zh ? `<div class="t-zh">${escapeHtml(ln.text_zh)}</div>` : ""}
          ${state.subMode === "bilingual" && ln.phonetic_tip ? `<div class="t-tip">🗣️ ${escapeHtml(ln.phonetic_tip)}</div>` : ""}
          ${inlineCardHtml}
        </div>`;
    })
    .join("");

  $$("#unifiedTranscriptList .t-line").forEach((el) => {
    el.addEventListener("click", () => jumpToLine(Number(el.dataset.idx), true));
  });
  $$("#unifiedTranscriptList .tap-chunk").forEach((el) => {
    el.addEventListener("click", (e) => {
      e.stopPropagation();
      const key = `${el.dataset.lidx}:${el.dataset.cidx}`;
      state.expandedChunkKey = state.expandedChunkKey === key ? null : key;
      renderUnifiedTranscript();
    });
  });
  $$("#unifiedTranscriptList .masked-word").forEach((mw) => {
    mw.addEventListener("click", (e) => {
      e.stopPropagation();
      mw.classList.toggle("revealed");
    });
  });
  $$("#unifiedTranscriptList .pop-speak").forEach((b) => {
    b.addEventListener("click", (e) => {
      e.stopPropagation();
      speakNative(b.dataset.txt.replace(/\s*\+\s*v-ing/gi, ""));
    });
  });
  $$("#unifiedTranscriptList .pop-close").forEach((b) => {
    b.addEventListener("click", (e) => {
      e.stopPropagation();
      state.expandedChunkKey = null;
      renderUnifiedTranscript();
    });
  });
}

function renderPracticeSubtab() {
  const l = state.lesson;
  if (!l) return;
  const chunks = l.chunks || [];

  $("#chunkCardsList").innerHTML = chunks.length
    ? chunks
        .map(
          (c) => `
        <div class="chunk-card">
          <div class="chunk-top">
            <div>
              <span class="chunk-phrase">${escapeHtml(c.phrase)}</span>
              <span class="reg-tag">${escapeHtml(c.register_tag)}</span>
            </div>
            <button class="ghost-btn sm chunk-speak-btn" data-text="${escapeHtml(c.phrase)}">🔊 發音</button>
          </div>
          <div style="font-size:14px; font-weight:600;">${escapeHtml(c.meaning_zh)}</div>
          ${c.chinglish_contrast ? `<div class="contrast-line">避免中式直譯：<s>${escapeHtml(c.chinglish_contrast)}</s> → <b>${escapeHtml(c.phrase)}</b></div>` : ""}
          ${c.connected_speech ? `<div class="speech-tip">🗣️ 連音/重音：${escapeHtml(c.connected_speech)}</div>` : ""}
          ${c.example_en ? `<div style="font-size:12.5px; color:var(--ink-secondary);">例：${escapeHtml(c.example_en)}<br/><span class="muted">${escapeHtml(c.example_zh || "")}</span></div>` : ""}
        </div>`
        )
        .join("")
    : `<p class="muted">本課尚未拆解出語塊，你可以點右上角「+ 手動新增」補充筆記！</p>`;

  $$("#chunkCardsList .chunk-speak-btn").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      speakNative(btn.dataset.text.replace(/\s*\+\s*v-ing/gi, ""));
    });
  });

  // Quick Comprehension Quiz
  const qs = l.gist_questions || [];
  const qBox = $("#gistQuizList");
  qBox.innerHTML = qs.length
    ? qs
        .map(
          (q, qi) => `
        <div class="quiz-q" data-qi="${qi}">
          <div class="quiz-q-title">Q${qi + 1}. ${escapeHtml(q.question)}</div>
          ${q.options
            .map(
              (opt, oi) => `
            <label class="quiz-opt" data-oi="${oi}">
              <input type="radio" name="gist_q_${qi}" value="${oi}" />
              <span>${escapeHtml(opt)}</span>
            </label>`
            )
            .join("")}
          <div class="quiz-exp hidden" id="gistExp_${qi}">💡 ${escapeHtml(q.explanation || "")}</div>
        </div>`
        )
        .join("")
    : `<p class="muted">本課無額外選擇題，直接練習下方情境造句吧！</p>`;

  // Output Challenge
  const prompt = l.output_prompt || {};
  $("#outputScenarioTitle").textContent = prompt.scenario_zh || "用本課道地表達說出 1～2 句與你生活相關的話：";
  const targets = prompt.target_chunks || chunks.slice(0, 3).map((c) => c.phrase);
  $("#outputTargetChips").innerHTML = targets.map((t) => `<span class="preview-chip">${escapeHtml(t)}</span>`).join("");
  $("#outputSampleAnswer").textContent = prompt.sample_native_answer || "試著先自己造句，系統會提供道地改寫建議！";
}

function submitGistQuiz() {
  const qs = state.lesson.gist_questions || [];
  let correct = 0;
  qs.forEach((q, qi) => {
    const checked = document.querySelector(`input[name="gist_q_${qi}"]:checked`);
    const chosen = checked ? Number(checked.value) : -1;
    const qBox = document.querySelector(`.quiz-q[data-qi="${qi}"]`);
    qBox.querySelectorAll(".quiz-opt").forEach((optEl) => {
      const oi = Number(optEl.dataset.oi);
      optEl.classList.remove("correct", "wrong");
      if (oi === q.answer_index) optEl.classList.add("correct");
      else if (oi === chosen) optEl.classList.add("wrong");
    });
    $(`#gistExp_${qi}`)?.classList.remove("hidden");
    if (chosen === q.answer_index) correct++;
  });
  state.lesson = window.ShadowEngine.updateStage(
    state.lesson.id,
    2,
    qs.length ? Math.round((correct / qs.length) * 100) : 100
  );
  showToast(qs.length ? `答對 ${correct}/${qs.length} 題！` : "已完成檢核！");
}

function jumpToLine(idx, autoPlay = true) {
  const lines = state.lesson?.lines || [];
  if (!lines.length) return;
  state.currentLineIdx = Math.max(0, Math.min(lines.length - 1, idx));
  highlightActiveLine();
  const target = lines[state.currentLineIdx];
  if (state.ytPlayer && typeof state.ytPlayer.seekTo === "function") {
    state.ytPlayer.seekTo(target.start_sec, true);
    state.ytPlayer.setPlaybackRate(SPEEDS[state.speedIdx]);
    if (autoPlay) state.ytPlayer.playVideo();
  }
}

function highlightActiveLine() {
  $$(".t-line").forEach((el) => {
    el.classList.toggle("active", Number(el.dataset.idx) === state.currentLineIdx);
  });
}

// ---------- Audio Recording, Waveform & Shadowing Accuracy ----------

async function toggleShadowRecording() {
  if (state.isRecording) {
    stopShadowRecording();
    return;
  }
  const line = state.lesson?.lines?.[state.currentLineIdx];
  if (!line) return;

  if (state.ytPlayer && typeof state.ytPlayer.pauseVideo === "function") state.ytPlayer.pauseVideo();

  state.spokenBuffer = "";
  state.audioChunks = [];
  $("#shadowResultBox").classList.add("hidden");
  $("#recordingPanel").classList.remove("hidden");
  $("#sttLiveText").textContent = `目標句：「${line.text_en}」— 請開始跟讀…`;

  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    state.mediaRecorder = new MediaRecorder(stream);
    state.mediaRecorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) state.audioChunks.push(ev.data);
    };
    state.mediaRecorder.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      const blob = new Blob(state.audioChunks, { type: "audio/webm" });
      if (state.lastRecordingUrl) URL.revokeObjectURL(state.lastRecordingUrl);
      state.lastRecordingUrl = URL.createObjectURL(blob);
      $("#btnCompareAudio").classList.remove("hidden");
    };
    state.mediaRecorder.start();
    startWaveform(stream);
  } catch (err) {
    showToast("無法啟動麥克風，請允許瀏覽器使用麥克風權限（HTTPS 下支援手機錄音）");
    $("#recordingPanel").classList.add("hidden");
    return;
  }

  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (SpeechRec) {
    const rec = new SpeechRec();
    rec.lang = "en-US";
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (event) => {
      let full = "";
      for (let i = 0; i < event.results.length; i++) full += event.results[i][0].transcript + " ";
      state.spokenBuffer = full.trim();
      $("#sttLiveText").textContent = `🎙️ 辨識中：${state.spokenBuffer}`;
    };
    rec.onerror = () => {};
    try { rec.start(); } catch (_) {}
    state.recognition = rec;
  } else {
    $("#sttLiveText").textContent = "🎙️ 錄音中…（此瀏覽器無內建語音辨識，結束後仍可原音對比回放！）";
  }

  state.isRecording = true;
  $("#btnRecordShadow").classList.add("recording");
  $("#recBtnLabel").textContent = "⏹ 停止錄音並評分";
}

async function stopShadowRecording() {
  state.isRecording = false;
  $("#btnRecordShadow").classList.remove("recording");
  $("#recBtnLabel").textContent = "🎙️ 跟讀當前句";
  stopWaveform();

  if (state.recognition) {
    try { state.recognition.stop(); } catch (_) {}
    state.recognition = null;
  }
  if (state.mediaRecorder && state.mediaRecorder.state !== "inactive") state.mediaRecorder.stop();

  await new Promise((r) => setTimeout(r, 380));
  $("#recordingPanel").classList.add("hidden");

  const line = state.lesson?.lines?.[state.currentLineIdx];
  if (!line) return;

  if (!state.spokenBuffer) {
    $("#shadowResultBox").innerHTML = `
      <div><strong>🎧 錄音已完成！</strong>可點右方「原音 vs 己音」直接對比自己的語調與連音。</div>
      <div class="muted" style="margin-top:4px;">（若未偵測到英文語音辨識，建議使用 Chrome / Safari 並大聲清晰跟讀）</div>`;
    $("#shadowResultBox").classList.remove("hidden");
    return;
  }

  const res = window.ShadowEngine.checkShadowing(state.lesson.id, line.id, state.spokenBuffer);
  state.lesson = window.ShadowEngine.getLesson(state.lesson.id);

  const tokensHtml = (res.tokens || [])
    .map((t) => `<span class="${t.matched ? "tok-ok" : "tok-miss"}">${escapeHtml(t.word)}</span>`)
    .join("");

  $("#shadowResultBox").innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px;">
      <strong>🎯 跟讀準確率：${res.score}%</strong>
      <span class="muted">辨識結果：「${escapeHtml(state.spokenBuffer)}」</span>
    </div>
    <div class="diff-tokens">${tokensHtml}</div>
    <div style="color:#0f766e; font-weight:600;">${escapeHtml(res.feedback)}</div>`;
  $("#shadowResultBox").classList.remove("hidden");
  renderUnifiedTranscript();
  highlightActiveLine();
}

function startWaveform(stream) {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    state.audioCtx = new AudioCtx();
    const src = state.audioCtx.createMediaStreamSource(stream);
    state.analyser = state.audioCtx.createAnalyser();
    state.analyser.fftSize = 128;
    src.connect(state.analyser);

    const canvas = $("#waveCanvas");
    const ctx = canvas.getContext("2d");
    const data = new Uint8Array(state.analyser.frequencyBinCount);

    const draw = () => {
      state.waveRaf = requestAnimationFrame(draw);
      state.analyser.getByteFrequencyData(data);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const barW = canvas.width / data.length;
      for (let i = 0; i < data.length; i++) {
        const h = Math.max(3, (data[i] / 255) * canvas.height);
        ctx.fillStyle = i % 2 === 0 ? "#818cf8" : "#2dd4bf";
        ctx.fillRect(i * barW, (canvas.height - h) / 2, barW - 2, h);
      }
    };
    draw();
  } catch (_) {}
}

function stopWaveform() {
  cancelAnimationFrame(state.waveRaf);
  if (state.audioCtx) {
    try { state.audioCtx.close(); } catch (_) {}
    state.audioCtx = null;
  }
}

function playCompareAudio() {
  const line = state.lesson?.lines?.[state.currentLineIdx];
  if (!line || !state.lastRecordingUrl) return;
  const durMs = Math.max(1500, (line.end_sec - line.start_sec + 0.25) * 1000);
  showToast("🎧 先播原音 → 緊接著播放你的錄音對比！");

  if (state.ytPlayer && typeof state.ytPlayer.seekTo === "function") {
    state.ytPlayer.setPlaybackRate(1.0);
    state.ytPlayer.seekTo(line.start_sec, true);
    state.ytPlayer.playVideo();
    setTimeout(() => {
      try { state.ytPlayer.pauseVideo(); } catch (_) {}
      new Audio(state.lastRecordingUrl).play();
    }, durMs);
  } else {
    new Audio(state.lastRecordingUrl).play();
  }
}

// ---------- Stage 4 Output Evaluation ----------

function dictateIntoInput(targetEl) {
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRec) return showToast("此瀏覽器不支援語音輸入，請直接打字輸入！");
  const rec = new SpeechRec();
  rec.lang = "en-US";
  rec.interimResults = false;
  showToast("🎤 請用英文說出你的句子…");
  rec.onresult = (e) => {
    const txt = e.results[0][0].transcript;
    targetEl.value = targetEl.value ? `${targetEl.value} ${txt}` : txt;
    showToast("✅ 已轉成文字，可微調後送出評估！");
  };
  rec.onerror = () => showToast("未偵測到語音，請再試一次");
  rec.start();
}

async function submitOutputChallenge() {
  const txt = $("#outputUserInput").value.trim();
  if (!txt) return showToast("請先輸入或口說你的英文句子！");

  const btn = $("#btnEvalOutput");
  btn.disabled = true;
  btn.textContent = "正在評估道地度…";

  const prompt = state.lesson.output_prompt || {};
  const targets = prompt.target_chunks || state.lesson.chunks.slice(0, 3).map((c) => c.phrase);

  try {
    const res = await window.ShadowEngine.evaluateOutput({
      lessonId: state.lesson.id,
      userSentence: txt,
      targetPhrases: targets,
      scenarioZh: prompt.scenario_zh || "",
    });

    $("#outputEvalResult").innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center;">
        <strong>✨ 道地自然度：${res.naturalness_score} 分</strong>
        <span class="reg-tag">${res.powered_by === "gemini" ? "Gemini AI 評析" : "本地智慧評析"}</span>
      </div>
      <p style="margin:6px 0; font-size:14px;">${escapeHtml(res.feedback_zh)}</p>
      <div class="rewrite-box">
        <div style="font-size:11px; color:#4f46e5;">母語者道地改寫參考：</div>
        <div>${escapeHtml(res.native_rewrite)}</div>
      </div>
      <p class="muted" style="font-size:12px; margin-top:6px;">💡 ${escapeHtml(res.why_better_zh)}</p>`;
    $("#outputEvalResult").classList.remove("hidden");
    state.lesson = window.ShadowEngine.getLesson(state.lesson.id);
    renderStudioHeader();
    showToast("🎉 恭喜通過 Stage 4 輸出驗證，本課已標記為「已吸收」！");
  } finally {
    btn.disabled = false;
    btn.textContent = "✨ 送出評估＋母語者改寫";
  }
}

// ---------- TAB 4: VOICE-FIRST SPEAKING PRACTICE GYM ----------

function shuffleArr(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function loadReviewTab(keepRound = false) {
  stopPracticeMic();
  const srsData = window.ShadowEngine.getDueSrs();
  state.srsAll = srsData.all || [];
  updateDueBadges(srsData.due_count);
  $("#srsCountTag").textContent = srsData.due_count > 0 ? `(${srsData.due_count})` : "";
  $("#allCardsCountLbl").textContent = `${srsData.total_count} 張`;

  const res = window.ShadowEngine.getPracticePool({
    scope: state.practiceScope,
    topic: state.practiceTopic,
  });

  $("#scopeAllCnt").textContent = `(${res.total_all})`;
  $("#scopeDueCnt").textContent = `(${res.due_count})`;

  $$("#practiceScopePills .f-pill").forEach((b) => {
    b.classList.toggle("active", b.dataset.scope === state.practiceScope);
  });
  $$("#practiceModeTabs .pm-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.srsmode === state.srsMode);
  });

  if (!keepRound) {
    // Prioritize weak/due items first when in 'all' scope, then random fresh items (10 per round)
    let ordered = shuffleArr(res.pool);
    if (state.practiceScope === "all") {
      const dueFirst = shuffleArr(res.pool.filter((x) => x.is_due || x.is_weak)).slice(0, 3);
      const dueKeys = new Set(dueFirst.map((x) => x.key));
      const rest = shuffleArr(res.pool.filter((x) => !dueKeys.has(x.key)));
      ordered = [...dueFirst, ...rest].slice(0, 10);
    } else {
      ordered = ordered.slice(0, 10);
    }
    state.practiceRound = ordered;
    state.srsIdx = 0;
    state.practiceHits = 0;
    state.practiceMissed = [];
    state.srsRevealed = false;
    state.srsHintLevel = 0;
  }

  renderSrsDeck();
  renderAllSrsCards();
  loadStatsDashboard();
}

function stopPracticeMic() {
  state.practiceListening = false;
  if (state.practiceRec) {
    try { state.practiceRec.stop(); } catch (_) {}
    state.practiceRec = null;
  }
}

function buildHintText(phrase, level) {
  const clean = String(phrase || "").replace(/\s*\+\s*v-ing/gi, "").trim();
  const words = clean.split(/\s+/);
  if (level === 1) {
    return words.map((w) => w[0] + "_".repeat(Math.max(1, w.length - 1))).join("  ");
  }
  return words.map((w, i) => (i === 0 ? w : w[0] + "_".repeat(Math.max(1, w.length - 1)))).join("  ");
}

function renderSrsDeck() {
  stopPracticeMic();
  const container = $("#srsDeckContainer");
  const pool = state.practiceRound || [];
  const total = pool.length;

  $("#roundProgressWrap").classList.toggle("hidden", total === 0);

  if (!total) {
    const emptyMsg =
      state.practiceScope === "due"
        ? "目前沒有到期錯題！切換到「🔥 全部題庫」直接挑戰全站 140+ 個道地表達吧。"
        : "這個篩選範圍目前沒有題目，試著切換「全部題庫」或「全部主題」！";
    container.innerHTML = `
      <div class="empty-state">
        <p>${emptyMsg}</p>
        <button class="primary-btn sm" id="switchAllScopeBtn">🔥 切換全部題庫開始考我</button>
      </div>`;
    $("#switchAllScopeBtn")?.addEventListener("click", () => {
      state.practiceScope = "all";
      state.practiceTopic = "all";
      $("#practiceTopicSelect").value = "all";
      loadReviewTab(false);
    });
    return;
  }

  // Round Completed Summary Screen!
  if (state.srsIdx >= total) {
    $("#roundProgressLbl").textContent = `回合完成（${total} / ${total} 題）`;
    $("#roundScoreLbl").textContent = `答對 ${state.practiceHits} / ${total} 題`;
    $("#roundProgressFill").style.width = "100%";

    const acc = Math.round((state.practiceHits / total) * 100);
    const missedHtml = state.practiceMissed.length
      ? `
        <div class="missed-recap">
          <div style="font-size:12.5px; font-weight:700; color:var(--ink-muted); margin-bottom:8px;">本回合卡關表達（已自動排入明日複習）：</div>
          ${state.practiceMissed
            .map(
              (m) => `
              <div class="missed-row">
                <div><b>${escapeHtml(m.phrase)}</b> <span class="muted">— ${escapeHtml(m.meaning_zh)}</span></div>
                <button class="ghost-btn sm recap-speak" data-txt="${escapeHtml(m.phrase)}">🔊</button>
              </div>`
            )
            .join("")}
        </div>`
      : `<p style="color:var(--teal); font-weight:700; margin:12px 0;">🔥 全部命中！你的道地英文反應超快！</p>`;

    container.innerHTML = `
      <div class="srs-card-stage" style="text-align:center;">
        <div style="font-size:38px;">${acc >= 80 ? "🏆" : "💪"}</div>
        <h3 style="margin:6px 0 4px;">本回合口說戰報：${acc}% 命中</h3>
        <p class="muted">共完成 ${total} 題，一次說對 ${state.practiceHits} 題</p>
        ${missedHtml}
        <div style="display:flex; gap:8px; justify-content:center; flex-wrap:wrap; margin-top:16px;">
          ${state.practiceMissed.length ? `<button class="ghost-btn" id="retryMissedBtn">🔁 立刻重練這 ${state.practiceMissed.length} 題</button>` : ""}
          <button class="primary-btn" id="restartSrsBtn">🎲 再抽 10 題繼續練</button>
        </div>
      </div>`;

    $$(".recap-speak").forEach((b) => b.addEventListener("click", () => speakNative(b.dataset.txt)));
    $("#retryMissedBtn")?.addEventListener("click", () => {
      state.practiceRound = [...state.practiceMissed];
      state.srsIdx = 0;
      state.practiceHits = 0;
      state.practiceMissed = [];
      state.srsRevealed = false;
      state.srsHintLevel = 0;
      renderSrsDeck();
    });
    $("#restartSrsBtn").addEventListener("click", () => loadReviewTab(false));
    return;
  }

  const card = pool[state.srsIdx];
  const pct = Math.round(((state.srsIdx + 1) / total) * 100);
  $("#roundProgressLbl").textContent = `第 ${state.srsIdx + 1} / ${total} 題`;
  $("#roundScoreLbl").textContent = `本回合答對 ${state.practiceHits} 題`;
  $("#roundProgressFill").style.width = `${pct}%`;

  const cleanPhrase = card.phrase.replace(/\s*\+\s*V-ing/i, "").trim();
  const safeRe = new RegExp(cleanPhrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "ig");
  const clozeSentence = escapeHtml(card.context_sentence || card.phrase).replace(
    safeRe,
    `<span class="cloze-blank">________</span>`
  );

  let modeBody = "";

  if (state.srsMode === "speak") {
    // VOICE-FIRST SPEAKING MODE — super clean, big mic button front and center!
    modeBody = `
      <div class="drill-meta-row">
        <span class="soft-tag">${escapeHtml(card.source_label)}</span>
        <span class="muted">請用英文直接開口說出這個意思</span>
      </div>
      <div class="drill-prompt-zh">${escapeHtml(card.meaning_zh)}</div>
      ${
        card.chinglish_contrast
          ? `<div class="drill-trap">避開中式直譯：<s>${escapeHtml(card.chinglish_contrast)}</s></div>`
          : ""
      }
      <div id="hintDisplayBox" class="hint-box hidden"></div>

      <div class="voice-stage">
        <button class="big-mic-btn" id="btnBigSpeak">
          <span class="mic-ico">🎙️</span>
          <span id="bigSpeakLbl">按下開始開口說</span>
        </button>
        <div class="voice-live-box hidden" id="voiceLiveBox">正在聆聽…</div>
      </div>

      <div class="voice-aux-row">
        <button class="ghost-btn sm" id="btnGiveHint">💡 給字首提示</button>
        <button class="ghost-btn sm" id="btnRevealSrs">👀 直接看答案</button>
      </div>
    `;
  } else if (state.srsMode === "audio") {
    // SILENT-FRIENDLY AUDIO CLOZE MODE
    modeBody = `
      <div class="drill-meta-row">
        <span class="soft-tag">${escapeHtml(card.source_label)}</span>
        <span class="muted">先聽原音，打字填出漏掉的道地語塊</span>
      </div>
      <div style="margin:12px 0;">
        <button class="primary-btn sm" id="btnPlaySrsClip">
          ${card.youtube_id ? `▶ 播放原片原音（${fmtSec(card.start_sec)}）` : "🔊 播放美式例句發音"}
        </button>
      </div>
      <div class="srs-cloze-sentence">${clozeSentence}</div>
      <div class="muted" style="margin-bottom:12px;">中文提示：${escapeHtml(card.meaning_zh)}</div>
      <div class="srs-input-row">
        <input type="text" id="srsAnswerInput" placeholder="輸入你聽到的道地英文表達..." autocomplete="off" />
        <button class="primary-btn sm" id="btnCheckSrsAns">核對</button>
      </div>
      <div class="voice-aux-row">
        <button class="ghost-btn sm" id="btnGiveHint">💡 字首提示</button>
        <button class="ghost-btn sm" id="btnRevealSrs">👀 看答案</button>
      </div>
      <div id="hintDisplayBox" class="hint-box hidden"></div>
    `;
  } else {
    // SILENT-FRIENDLY CHINGLISH -> NATIVE MODE
    modeBody = `
      <div class="drill-meta-row">
        <span class="soft-tag">${escapeHtml(card.source_label)}</span>
        <span class="muted">把中式想法換成道地母語說法（打字）</span>
      </div>
      <div class="drill-prompt-zh">${escapeHtml(card.meaning_zh)}</div>
      ${
        card.chinglish_contrast
          ? `<div class="drill-trap">別再直譯說：<s>${escapeHtml(card.chinglish_contrast)}</s></div>`
          : ""
      }
      <div class="srs-input-row" style="margin-top:14px;">
        <input type="text" id="srsAnswerInput" placeholder="輸入更道地的英文說法..." autocomplete="off" />
        <button class="primary-btn sm" id="btnCheckSrsAns">核對</button>
      </div>
      <div class="voice-aux-row">
        <button class="ghost-btn sm" id="btnGiveHint">💡 字首提示</button>
        <button class="ghost-btn sm" id="btnRevealSrs">👀 看答案</button>
      </div>
      <div id="hintDisplayBox" class="hint-box hidden"></div>
    `;
  }

  container.innerHTML = `
    <div class="srs-card-stage">
      ${modeBody}
      <div id="srsCheckBadge" class="drill-feedback hidden"></div>

      <div class="srs-reveal ${state.srsRevealed ? "" : "hidden"}" id="srsRevealBox">
        <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap;">
          <div style="font-size:21px; font-weight:800; color:var(--ink);">${escapeHtml(card.phrase)}</div>
          <div style="display:flex; gap:6px;">
            <button class="ghost-btn sm" id="btnSpeakModel">🔊 聽標準發音</button>
            ${card.youtube_id ? `<button class="ghost-btn sm" id="btnReplayYt">▶ 聽原片</button>` : ""}
          </div>
        </div>
        ${card.connected_speech ? `<div class="speech-tip" style="margin:8px 0;">🗣️ 連音提示：${escapeHtml(card.connected_speech)}</div>` : ""}
        <div class="hf-example" style="margin-top:8px;">
          <div><b>原片 / 實戰例句：</b>${escapeHtml(card.context_sentence)}</div>
          ${card.example_zh ? `<div class="muted" style="font-size:12px;">${escapeHtml(card.example_zh)}</div>` : ""}
        </div>

        <div style="margin-top:14px; font-size:12px; font-weight:700; color:var(--ink-muted);">這題對你來說多順口？（系統會自動決定幾天後再考你）</div>
        <div class="rating-grid three-cols">
          <button class="rate-btn q1" data-q="1"><b>還不熟</b><small>明天再考我</small></button>
          <button class="rate-btn q2" data-q="3"><b>想一下會</b><small>幾天後複習</small></button>
          <button class="rate-btn q4" data-q="4"><b>秒答超順</b><small>拉長間隔</small></button>
        </div>
      </div>
    </div>`;

  let gotItRight = false;

  const showReveal = () => {
    state.srsRevealed = true;
    $("#srsRevealBox")?.classList.remove("hidden");
  };

  // Hint button
  $("#btnGiveHint")?.addEventListener("click", () => {
    state.srsHintLevel = Math.min(2, state.srsHintLevel + 1);
    const hb = $("#hintDisplayBox");
    hb.textContent = `💡 提示：${buildHintText(card.phrase, state.srsHintLevel)}`;
    hb.classList.remove("hidden");
  });

  // Reveal button
  $("#btnRevealSrs")?.addEventListener("click", () => {
    showReveal();
    speakNative(cleanPhrase);
  });

  // Audio playback buttons
  const playClip = () => {
    if (card.youtube_id) playSrsClip(card.youtube_id, card.start_sec, card.end_sec);
    else speakNative(card.context_sentence || cleanPhrase);
  };
  $("#btnPlaySrsClip")?.addEventListener("click", playClip);
  $("#btnReplayYt")?.addEventListener("click", playClip);
  $("#btnSpeakModel")?.addEventListener("click", () => speakNative(cleanPhrase));

  // Voice-First Big Mic Button (Speak Mode)
  $("#btnBigSpeak")?.addEventListener("click", () => {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      showToast("此瀏覽器不支援語音辨識，建議改用 Chrome / Safari，或切到「中式翻道地」打字練習！");
      return;
    }

    if (state.practiceListening) {
      stopPracticeMic();
      return;
    }

    const btn = $("#btnBigSpeak");
    const lbl = $("#bigSpeakLbl");
    const live = $("#voiceLiveBox");
    let heard = "";

    const rec = new SpeechRec();
    rec.lang = "en-US";
    rec.continuous = false;
    rec.interimResults = true;

    rec.onstart = () => {
      state.practiceListening = true;
      btn.classList.add("listening");
      lbl.textContent = "聆聽中… 說完自動核對（點此停止）";
      live.classList.remove("hidden");
      live.textContent = "🎙️ 請直接用英文說出來…";
    };

    rec.onresult = (ev) => {
      let txt = "";
      for (let i = 0; i < ev.results.length; i++) txt += ev.results[i][0].transcript + " ";
      heard = txt.trim();
      live.textContent = `你說：「${heard}」`;
    };

    rec.onend = () => {
      state.practiceListening = false;
      btn.classList.remove("listening");
      lbl.textContent = "🎙️ 再說一次";
      if (!heard) {
        live.textContent = "沒有收到聲音，再點一次大聲說看看！";
        return;
      }
      const chk = window.ShadowEngine.checkSpokenAnswer(card.phrase, heard);
      const badge = $("#srsCheckBadge");
      badge.classList.remove("hidden");
      if (chk.passed) {
        gotItRight = true;
        badge.className = "drill-feedback ok";
        badge.innerHTML = `✅ <strong>漂亮！命中 ${chk.score}%</strong>（辨識：「${escapeHtml(heard)}」）`;
        showReveal();
      } else {
        badge.className = "drill-feedback warn";
        const toks = (chk.tokens || []).map((t) => `<span class="${t.matched ? "tok-ok" : "tok-miss"}">${escapeHtml(t.word)}</span>`).join(" ");
        badge.innerHTML = `
          <div>💡 <strong>差一點（${chk.score}%）</strong>— 你說了：「${escapeHtml(heard)}」</div>
          <div class="diff-tokens" style="margin-top:6px;">${toks}</div>
          <div class="muted" style="font-size:12px;">可按「再說一次」直接挑戰，或看下方解答跟著唸一遍！</div>`;
        showReveal();
      }
    };

    rec.onerror = () => {
      state.practiceListening = false;
      btn.classList.remove("listening");
      lbl.textContent = "🎙️ 按下開始開口說";
      live.textContent = "麥克風無法收音，請確認已允許麥克風權限。";
    };

    state.practiceRec = rec;
    try { rec.start(); } catch (_) {}
  });

  // Text answer check (Audio Cloze & Chinglish modes)
  const checkTyped = () => {
    const val = ($("#srsAnswerInput")?.value || "").trim();
    if (!val) return showToast("請先輸入答案，或點「看答案」");
    const chk = window.ShadowEngine.checkSpokenAnswer(card.phrase, val);
    const badge = $("#srsCheckBadge");
    badge.classList.remove("hidden");
    if (chk.passed) {
      gotItRight = true;
      badge.className = "drill-feedback ok";
      badge.innerHTML = `✅ <strong>答對了！（命中 ${chk.score}%）</strong>`;
    } else {
      badge.className = "drill-feedback warn";
      badge.innerHTML = `👀 <strong>差一點！</strong> 道地說法是 <b>${escapeHtml(card.phrase)}</b>`;
    }
    showReveal();
  };
  $("#btnCheckSrsAns")?.addEventListener("click", checkTyped);
  $("#srsAnswerInput")?.addEventListener("keydown", (e) => {
    if (e.key === "Enter") checkTyped();
  });

  // Rating & next card
  $$(".rate-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const q = Number(btn.dataset.q);
      const passed = q >= 3 || gotItRight;
      const res = window.ShadowEngine.recordPracticeAttempt(card, q, passed);
      if (q === 1) {
        state.practiceMissed.push(card);
      } else {
        state.practiceHits++;
      }
      showToast(q === 1 ? "已加入錯題，明天再考你！" : `記住了！${res.interval_days} 天後再複習`);
      state.srsIdx++;
      state.srsRevealed = false;
      state.srsHintLevel = 0;

      const latest = window.ShadowEngine.getDueSrs();
      state.srsAll = latest.all;
      updateDueBadges(latest.due_count);
      renderSrsDeck();
      renderAllSrsCards();
      loadStatsDashboard();
    });
  });
}

function renderAllSrsCards() {
  const el = $("#allSrsCardsList");
  if (!state.srsAll.length) {
    el.innerHTML = `<p class="muted">尚無收藏語塊。</p>`;
    return;
  }
  const lvlMap = { practicing: "練習中", retained: "已留存", mastered: "🏆 已內化" };
  el.innerHTML = state.srsAll
    .map((c) => {
      const tMeta = state.topicMap[c.topic] || { icon: "📌", name_zh: c.topic };
      return `
        <div class="mini-card">
          <div>
            <div style="font-weight:800; color:var(--primary);">${escapeHtml(c.phrase)}</div>
            <div style="font-size:13px;">${escapeHtml(c.meaning_zh)}</div>
            <div class="muted" style="font-size:11px;">${tMeta.icon} ${tMeta.name_zh} · 已複習 ${c.repetitions} 次 · 間隔 ${c.interval_days} 天</div>
          </div>
          <span class="mastery-chip ${c.mastery_level === "mastered" ? "mastered" : c.mastery_level === "retained" ? "practiced" : "exposed"}">
            ${lvlMap[c.mastery_level] || "練習中"}
          </span>
        </div>`;
    })
    .join("");
}

function loadStatsDashboard() {
  const s = window.ShadowEngine.getStats();
  $("#statsSummaryGrid").innerHTML = `
    <div class="stat-box"><div class="big">${s.streak_days} 天</div><div class="lbl">連續學習天數 🔥</div></div>
    <div class="stat-box"><div class="big">${s.total_minutes}m</div><div class="lbl">累積高密度練習</div></div>
    <div class="stat-box"><div class="big">${s.chunks_retained}</div><div class="lbl">跨日留存語塊</div></div>
    <div class="stat-box"><div class="big">${s.chunks_mastered}</div><div class="lbl">可主動輸出內化 🏆</div></div>`;

  $("#topicStatsList").innerHTML = (s.topics || [])
    .map(
      (t) => `
      <div class="topic-stat-row">
        <div class="topic-stat-top">
          <span>${t.icon} ${t.name_zh}</span>
          <span style="color:${t.color};">吸收率 ${t.absorption_pct}%</span>
        </div>
        <div class="bar-track">
          <div class="bar-fill" style="width:${Math.max(4, t.absorption_pct)}%; background:${t.color};"></div>
        </div>
        <div class="topic-stat-sub">
          <span>課程：${t.lesson_count} 堂</span>
          <span>跟讀過：${t.practiced_count}</span>
          <span>已吸收：${t.mastered_lessons}</span>
          <span>SRS 語塊：${t.srs_total}（留存 ${t.retained_chunks}）</span>
        </div>
      </div>`
    )
    .join("");
}

// ---------- Settings, Backup & Custom Chunk Modals ----------

function openSettingsModal() {
  const s = window.ShadowEngine.getSettings();
  $("#dailyGoalInput").value = s.daily_goal_minutes;
  $("#geminiKeyInput").value = "";
  $("#geminiKeyStatus").textContent = s.has_gemini_key
    ? `目前狀態：✨ 已設定 Key（${s.gemini_key_masked}）`
    : "目前狀態：免 Key 模式（不填也完全可用）";
  $("#settingsModal").classList.remove("hidden");
}

function saveSettings() {
  window.ShadowEngine.updateSettings({
    daily_goal_minutes: Number($("#dailyGoalInput").value || 10),
    gemini_api_key: $("#geminiKeyInput").value.trim() || undefined,
  });
  $("#settingsModal").classList.add("hidden");
  showToast("✅ 設定已儲存！");
  loadToday();
}

function exportBackup() {
  const json = window.ShadowEngine.exportBackupJson();
  const blob = new Blob([json], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `shadowflow-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  showToast("✅ 已下載學習進度備份檔！");
}

function importBackupFile(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      window.ShadowEngine.importBackupJson(reader.result);
      showToast("✅ 已還原學習進度與 SRS 記憶庫！");
      $("#settingsModal").classList.add("hidden");
      loadToday();
      loadExplore();
    } catch (err) {
      showToast("❌ 匯入失敗：" + err.message);
    }
  };
  reader.readAsText(file);
}

function saveCustomChunk() {
  const phrase = $("#customPhraseInput").value.trim();
  if (!phrase || !state.lesson) return showToast("請輸入英文道地表達！");
  const line = state.lesson.lines?.[state.currentLineIdx] || {};
  window.ShadowEngine.addCustomChunk({
    lessonId: state.lesson.id,
    lineSeq: state.currentLineIdx,
    phrase,
    meaningZh: $("#customMeaningInput").value.trim(),
    chinglishContrast: $("#customChinglishInput").value.trim(),
    contextSentence: line.text_en || "",
    startSec: line.start_sec || state.lesson.start_sec,
    endSec: line.end_sec || state.lesson.end_sec,
  });
  $("#customChunkModal").classList.add("hidden");
  $("#customPhraseInput").value = "";
  $("#customMeaningInput").value = "";
  $("#customChinglishInput").value = "";
  state.lesson = window.ShadowEngine.getLesson(state.lesson.id);
  renderPracticeSubtab();
  renderUnifiedTranscript();
  updateDueBadges(window.ShadowEngine.getDueSrs().due_count);
  showToast("✅ 已新增，並自動納入「口說實戰」題庫！");
}

// ---------- Init ----------

function init() {
  $$(".nav-btn").forEach((b) => b.addEventListener("click", () => switchTab(b.dataset.tab)));
  $$(".rail-mod-btn").forEach((b) => {
    b.addEventListener("click", () => {
      state.exploreModule = b.dataset.railmod;
      state.exploreCreator = "all";
      state.exploreTag = "all";
      state.exploreStars = 0;
      state.exploreMastery = "all";
      state.exploreQuery = "";
      if ($("#lessonSearchInput")) $("#lessonSearchInput").value = "";
      switchTab("explore");
    });
  });
  $$("#todayChannelToggle .ch-mini-btn").forEach((b) => {
    b.addEventListener("click", () => {
      state.todayModule = b.dataset.mod;
      $$("#todayChannelToggle .ch-mini-btn").forEach((x) => x.classList.toggle("active", x === b));
      loadToday();
    });
  });
  $("#kpiDueCard").addEventListener("click", () => switchTab("review"));
  $("#quickImportLink").addEventListener("click", () => {
    switchTab("explore");
    const det = document.querySelector(".import-collapsible");
    if (det) det.open = true;
    setTimeout(() => $("#ytUrlInput").focus(), 200);
  });
  $("#lessonSearchInput").addEventListener("input", (e) => {
    state.exploreQuery = e.target.value;
    loadExplore();
  });
  $("#toggleMobileFiltersBtn").addEventListener("click", () => {
    $("#facetBoxPanel").classList.toggle("mobile-collapsed");
  });
  $$("#facetStarPills .f-pill").forEach((b) => {
    b.addEventListener("click", () => {
      state.exploreStars = Number(b.dataset.stars);
      loadExplore();
    });
  });
  $$("#facetMasteryPills .f-pill").forEach((b) => {
    b.addEventListener("click", () => {
      state.exploreMastery = b.dataset.mastery;
      loadExplore();
    });
  });
  $("#hfSearchInput").addEventListener("input", (e) => {
    state.hfQuery = e.target.value;
    renderHighFreqSection();
  });
  $("#goSelectLessonBtn").addEventListener("click", () => switchTab("explore"));
  $("#importForm").addEventListener("submit", handleImportSubmit);

  // Unified Studio Subtabs & Subtitle Modes
  $("#btnBackExplore").addEventListener("click", () => switchTab("explore"));
  $$("#studioSubtabs .subtab-btn").forEach((b) => {
    b.addEventListener("click", () => setStudioTab(b.dataset.stab));
  });
  $$("#subModePills .sm-pill").forEach((b) => {
    b.addEventListener("click", () => setSubMode(b.dataset.submode));
  });
  $("#btnExitBlind").addEventListener("click", () => setSubMode("bilingual"));

  const playBlind = (speed) => {
    if (!state.lesson || !state.ytPlayer) return;
    state.ytPlayer.setPlaybackRate(speed);
    state.ytPlayer.seekTo(state.lesson.start_sec, true);
    state.ytPlayer.playVideo();
    showToast(`🎧 播放中（${speed}x），專心聽語調與連音！`);
  };
  $("#btnBlindPlayNormal").addEventListener("click", () => playBlind(1.0));
  $("#btnBlindPlaySlow").addEventListener("click", () => playBlind(0.85));
  $("#btnSubmitGist").addEventListener("click", submitGistQuiz);

  $("#btnPrevLine").addEventListener("click", () => jumpToLine(state.currentLineIdx - 1, true));
  $("#btnNextLine").addEventListener("click", () => jumpToLine(state.currentLineIdx + 1, true));
  $("#btnPlayToggle").addEventListener("click", () => {
    if (!state.ytPlayer || typeof state.ytPlayer.getPlayerState !== "function") return;
    if (state.ytPlayer.getPlayerState() === YT.PlayerState.PLAYING) state.ytPlayer.pauseVideo();
    else state.ytPlayer.playVideo();
  });
  $("#btnLoopToggle").addEventListener("click", () => {
    state.loopEnabled = !state.loopEnabled;
    $("#btnLoopToggle").textContent = state.loopEnabled ? "🔁 循環中" : "🔁 循環";
    $("#btnLoopToggle").classList.toggle("active", state.loopEnabled);
    if (state.loopEnabled) jumpToLine(state.currentLineIdx, true);
  });
  $("#btnSpeedCycle").addEventListener("click", () => {
    state.speedIdx = (state.speedIdx + 1) % SPEEDS.length;
    const sp = SPEEDS[state.speedIdx];
    $("#btnSpeedCycle").textContent = `${sp}x`;
    if (state.ytPlayer && typeof state.ytPlayer.setPlaybackRate === "function") {
      state.ytPlayer.setPlaybackRate(sp);
    }
  });
  $("#btnRecordShadow").addEventListener("click", toggleShadowRecording);
  $("#btnCompareAudio").addEventListener("click", playCompareAudio);

  $("#btnDictateOutput").addEventListener("click", () => dictateIntoInput($("#outputUserInput")));
  $("#btnEvalOutput").addEventListener("click", submitOutputChallenge);

  $$(".subtab-btn").forEach((b) => {
    b.addEventListener("click", () => {
      $$(".subtab-btn").forEach((x) => x.classList.toggle("active", x === b));
      $("#subtab-srs").classList.toggle("hidden", b.dataset.subtab !== "srs");
      $("#subtab-stats").classList.toggle("hidden", b.dataset.subtab !== "stats");
      if (b.dataset.subtab === "stats") loadStatsDashboard();
    });
  });
  $$("#practiceModeTabs .pm-btn").forEach((b) => {
    b.addEventListener("click", () => {
      state.srsMode = b.dataset.srsmode;
      $$("#practiceModeTabs .pm-btn").forEach((x) => x.classList.toggle("active", x === b));
      state.srsRevealed = false;
      state.srsHintLevel = 0;
      renderSrsDeck();
    });
  });
  $$("#practiceScopePills .f-pill").forEach((b) => {
    b.addEventListener("click", () => {
      state.practiceScope = b.dataset.scope;
      loadReviewTab(false);
    });
  });
  $("#practiceTopicSelect").addEventListener("change", (e) => {
    state.practiceTopic = e.target.value;
    loadReviewTab(false);
  });
  $("#btnShuffleRound").addEventListener("click", () => {
    loadReviewTab(false);
    showToast("🎲 已重新抽取新的一組 10 題！");
  });

  $("#openSettingsBtnDesktop").addEventListener("click", openSettingsModal);
  $("#openSettingsBtnMobile").addEventListener("click", openSettingsModal);
  $("#openGuideBtnMobile").addEventListener("click", () => switchTab("guide"));
  $$("#guideSubtabs .subtab-btn").forEach((b) => {
    b.addEventListener("click", () => {
      $$("#guideSubtabs .subtab-btn").forEach((x) => x.classList.toggle("active", x === b));
      $$(".guide-panel").forEach((p) => p.classList.toggle("hidden", p.id !== `gtab-${b.dataset.gtab}`));
    });
  });
  $("#closeSettingsBtn").addEventListener("click", () => $("#settingsModal").classList.add("hidden"));
  $("#saveSettingsBtn").addEventListener("click", saveSettings);
  $("#clearKeyBtn").addEventListener("click", () => {
    window.ShadowEngine.updateSettings({ clear_key: true });
    openSettingsModal();
    loadToday();
    showToast("已清除 Gemini API Key");
  });
  $("#exportBackupBtn").addEventListener("click", exportBackup);
  $("#importBackupBtn").addEventListener("click", () => $("#importBackupFile").click());
  $("#importBackupFile").addEventListener("change", (e) => {
    if (e.target.files?.[0]) importBackupFile(e.target.files[0]);
  });

  $("#btnOpenCustomChunk").addEventListener("click", () => $("#customChunkModal").classList.remove("hidden"));
  $("#closeCustomChunkBtn").addEventListener("click", () => $("#customChunkModal").classList.add("hidden"));
  $("#saveCustomChunkBtn").addEventListener("click", saveCustomChunk);

  // High-Frequency Scenario Drawer & Roleplay events
  $("#closeHfDetailBtn").addEventListener("click", () => {
    stopRoleplay();
    $("#hfDetailModal").classList.add("hidden");
  });
  $("#hfDetailModal").addEventListener("click", (e) => {
    if (e.target.id === "hfDetailModal") {
      stopRoleplay();
      $("#hfDetailModal").classList.add("hidden");
    }
  });
  $("#hfdSpeakMain").addEventListener("click", () => {
    if (rpState.expr) speakNative(rpState.expr.phrase);
  });
  $("#btnStartRoleplay").addEventListener("click", () => {
    stopRoleplay();
    rpState.active = true;
    rpState.turnIdx = 0;
    $("#roleplayDock").classList.remove("hidden");
    runRoleplayTurn();
  });
  $("#btnRpSpeak").addEventListener("click", speakRoleplayUserTurn);
  $("#btnRpListenModel").addEventListener("click", () => {
    const cur = rpState.dialogue[rpState.turnIdx];
    if (cur) speakNative(cur.en);
  });
  $("#btnRpNext").addEventListener("click", () => {
    if (!rpState.active) {
      rpState.active = true;
      rpState.turnIdx = 0;
      runRoleplayTurn();
      return;
    }
    window.speechSynthesis?.cancel();
    rpState.turnIdx++;
    runRoleplayTurn();
  });
  $("#btnAiGenDialogue").addEventListener("click", generateAiDialogueForExpr);

  loadToday();
  loadExplore();
}

document.addEventListener("DOMContentLoaded", init);
