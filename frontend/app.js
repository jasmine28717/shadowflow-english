/* ShadowFlow — Mobile-First Scientific English Shadowing PWA */

const SPEEDS = [0.75, 0.9, 1.0, 1.15];

const state = {
  tab: "today",
  topics: [],
  topicMap: {},
  lessons: [],
  exploreTopic: "all",
  lesson: null,
  stage: 1,
  currentLineIdx: 0,
  loopEnabled: false,
  speedIdx: 2, // 1.0x
  maskMode: "chunks",
  ytReady: false,
  ytPlayer: null,
  srsYtPlayer: null,
  pollTimer: null,
  // Recording & STT
  isRecording: false,
  mediaRecorder: null,
  audioChunks: [],
  lastRecordingUrl: null,
  recognition: null,
  spokenBuffer: "",
  audioCtx: null,
  analyser: null,
  waveRaf: null,
  // SRS
  srsMode: "mixed",
  srsDue: [],
  srsAll: [],
  srsIdx: 0,
  srsRevealed: false,
};

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

// ---------- Helpers ----------

async function api(path, opts = {}) {
  const res = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    ...opts,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.detail || `Request failed (${res.status})`);
  }
  return data;
}

function showToast(msg) {
  const el = $("#toast");
  el.textContent = msg;
  el.classList.remove("hidden");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.add("hidden"), 2800);
}

function fmtSec(s) {
  const sec = Math.max(0, Math.floor(s || 0));
  const m = Math.floor(sec / 60);
  const r = sec % 60;
  return `${m}:${String(r).padStart(2, "0")}`;
}

function escapeHtml(str = "") {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function masteryLabel(status) {
  return {
    new: "尚未開始",
    exposed: "已接觸",
    practiced: "跟讀中",
    mastered: "✅ 已吸收",
  }[status] || "尚未開始";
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
    playerVars: {
      rel: 0,
      modestbranding: 1,
      playsinline: 1,
      start: Math.floor(startSec),
    },
    events: {
      onReady: () => {
        state.ytPlayer.setPlaybackRate(SPEEDS[state.speedIdx]);
      },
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
  const durationMs = Math.max(2000, ((endSec - startSec) + 0.4) * 1000);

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

    // A-B single-sentence loop
    if (state.loopEnabled && state.stage !== 1) {
      const activeLine = lines[state.currentLineIdx];
      if (activeLine && t >= activeLine.end_sec + 0.12) {
        state.ytPlayer.seekTo(activeLine.start_sec, true);
        return;
      }
    }

    // Stop cleanly at end of curated excerpt in blind listening
    if (state.stage === 1 && t >= state.lesson.end_sec + 0.3) {
      state.ytPlayer.pauseVideo();
      return;
    }

    // Highlight matching transcript line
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
  $$(".en-nav .nav-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));

  if (tab === "today") loadToday();
  if (tab === "explore") loadExplore();
  if (tab === "studio") {
    if (!state.lesson && state.lessons.length) openLesson(state.lessons[0].id);
    else if (!state.lesson) loadExplore().then(() => { if (state.lessons.length) openLesson(state.lessons[0].id); });
  }
  if (tab === "review") loadReviewTab();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

// ---------- TAB 1: TODAY ----------

async function loadToday() {
  try {
    const data = await api("/api/today");
    state.topics = data.topics || [];
    state.topicMap = Object.fromEntries(state.topics.map((t) => [t.id, t]));

    $("#todayMinutesVal").textContent = data.today_minutes.toFixed(1);
    $("#todayGoalLbl").textContent = data.daily_goal_minutes;
    $("#todayDueVal").textContent = data.due_srs_count;
    $("#todayStreakVal").textContent = data.streak_days;
    $("#headerStreak").textContent = `🔥 ${data.streak_days} 天`;
    updateDueBadges(data.due_srs_count);

    $("#quickReviewSub").textContent =
      data.due_srs_count > 0
        ? `目前有 ${data.due_srs_count} 個道地語塊到期，花 3 分鐘鎖進長期記憶`
        : `目前共收藏 ${data.total_srs_count} 個語塊，可隨時進行強化複習`;

    const aiBadge = $("#importAiBadge");
    if (data.has_gemini_key) {
      aiBadge.textContent = "✨ Gemini AI 已啟用";
      aiBadge.classList.add("active");
    } else {
      aiBadge.textContent = "⚡ 免費規則模式";
      aiBadge.classList.remove("active");
    }

    const pick = data.daily_pick;
    if (pick) {
      const tMeta = state.topicMap[pick.topic] || { icon: "🎯", name_zh: pick.topic };
      const chips = (pick.preview_chunks || [])
        .map((c) => `<span class="preview-chip">${escapeHtml(c.phrase)} · ${escapeHtml(c.meaning_zh)}</span>`)
        .join("");

      $("#dailyPickContainer").innerHTML = `
        <div class="pick-inner">
          <div class="pick-thumb">
            <img src="${ytThumb(pick.youtube_id)}" alt="${escapeHtml(pick.title)}" />
            <div class="pick-thumb-overlay">
              <span class="topic-chip">${tMeta.icon} ${tMeta.name_zh}</span>
              <span class="diff-chip">${escapeHtml(pick.difficulty)} · ${pick.duration_sec}s</span>
            </div>
          </div>
          <div class="pick-body">
            <h3>${escapeHtml(pick.title)}</h3>
            <p class="muted">${escapeHtml(pick.summary_zh)}</p>
            <div class="preview-chips">${chips}</div>
            <div style="margin-top:6px;">
              <button class="primary-btn" id="startDailyPickBtn">🎧 開始今日四階段跟讀</button>
            </div>
          </div>
        </div>
      `;
      $("#startDailyPickBtn").addEventListener("click", () => openLesson(pick.id));
    }
  } catch (err) {
    showToast("載入首頁失敗：" + err.message);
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

async function loadExplore() {
  if (!state.topics.length) {
    state.topics = await api("/api/topics");
    state.topicMap = Object.fromEntries(state.topics.map((t) => [t.id, t]));
  }
  const pillsHtml = [
    `<button class="topic-pill ${state.exploreTopic === "all" ? "active" : ""}" data-t="all">🌐 全部主題</button>`,
    ...state.topics.map(
      (t) =>
        `<button class="topic-pill ${state.exploreTopic === t.id ? "active" : ""}" data-t="${t.id}">${t.icon} ${t.name_zh}</button>`
    ),
  ].join("");
  $("#exploreTopicPills").innerHTML = pillsHtml;
  $$("#exploreTopicPills .topic-pill").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.exploreTopic = btn.dataset.t;
      loadExplore();
    });
  });

  const q = state.exploreTopic === "all" ? "" : `?topic=${state.exploreTopic}`;
  state.lessons = await api(`/api/lessons${q}`);
  renderExploreGrid();
}

function renderExploreGrid() {
  const grid = $("#exploreLessonGrid");
  if (!state.lessons.length) {
    grid.innerHTML = `<div class="empty-state">這個主題還沒有課程，試著在上方貼上一個 YouTube 連結匯入吧！</div>`;
    return;
  }
  grid.innerHTML = state.lessons
    .map((l) => {
      const tMeta = state.topicMap[l.topic] || { icon: "🎬", name_zh: l.topic };
      return `
        <article class="lesson-card" data-id="${l.id}">
          <div class="lesson-card-thumb">
            <img src="${ytThumb(l.youtube_id)}" alt="${escapeHtml(l.title)}" loading="lazy" />
          </div>
          <div class="lesson-card-body">
            <div class="lesson-card-meta">
              <span class="topic-chip">${tMeta.icon} ${tMeta.name_zh}</span>
              <span class="diff-chip">${escapeHtml(l.difficulty)} · ${l.duration_sec}s</span>
              <span class="mastery-chip ${l.mastery_status}">${masteryLabel(l.mastery_status)}</span>
            </div>
            <div class="lesson-card-title">${escapeHtml(l.title)}</div>
            <p class="muted" style="font-size:12px;">${escapeHtml(l.channel)} · ${l.chunk_count} 個道地語塊 · ${l.line_count} 句</p>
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
  const topic = $("#importTopicSelect").value;
  const startSec = Number($("#importStartSec").value || 0);
  const endSec = Number($("#importEndSec").value || 90);

  btn.disabled = true;
  btn.textContent = "正在擷取字幕與拆解…";
  fb.classList.add("hidden");

  try {
    const lesson = await api("/api/lessons/import", {
      method: "POST",
      body: JSON.stringify({
        url,
        topic,
        start_sec: startSec,
        end_sec: endSec > startSec ? endSec : startSec + 90,
      }),
    });
    fb.textContent = `✅ 匯入成功！已解析 ${lesson.lines.length} 句與 ${lesson.chunks.length} 個語塊（${lesson.analyzed_by === "gemini" ? "Gemini AI 深度拆解" : "本地智慧規則模式"}）。`;
    fb.className = "import-feedback ok";
    $("#ytUrlInput").value = "";
    await loadExplore();
    setTimeout(() => openLesson(lesson.id), 650);
  } catch (err) {
    fb.textContent = `❌ ${err.message}`;
    fb.className = "import-feedback err";
  } finally {
    btn.disabled = false;
    btn.textContent = "自動抓字幕成課";
  }
}

// ---------- TAB 3: SHADOWING STUDIO ----------

async function openLesson(lessonId) {
  try {
    const lesson = await api(`/api/lessons/${lessonId}`);
    state.lesson = lesson;
    state.currentLineIdx = 0;
    state.loopEnabled = false;
    state.lastRecordingUrl = null;
    $("#btnLoopToggle").textContent = "🔁 循環:關";
    $("#btnLoopToggle").classList.remove("active");
    $("#btnCompareAudio").disabled = true;
    $("#shadowResultBox").classList.add("hidden");
    $("#outputEvalResult").classList.add("hidden");
    $("#outputUserInput").value = "";

    // Start at Stage 1 if brand new, otherwise resume where user left off
    const resumeStage = lesson.stage_completed >= 2 ? Math.min(4, lesson.stage_completed) : 1;
    switchTab("studio");
    renderStudioHeader();
    setStudioStage(resumeStage);
    mountStudioPlayer(lesson.youtube_id, lesson.start_sec);
  } catch (err) {
    showToast("無法開啟課程：" + err.message);
  }
}

function renderStudioHeader() {
  const l = state.lesson;
  if (!l) return;
  $("#studioEmpty").classList.add("hidden");
  $("#studioWorkspace").classList.remove("hidden");

  const tMeta = state.topicMap[l.topic] || { icon: "🎯", name_zh: l.topic };
  $("#studioTopicChip").textContent = `${tMeta.icon} ${tMeta.name_zh}`;
  $("#studioDiffChip").textContent = `${l.difficulty} · ${l.duration_sec}s`;
  const mChip = $("#studioMasteryChip");
  mChip.textContent = masteryLabel(l.mastery_status);
  mChip.className = `mastery-chip ${l.mastery_status}`;
  $("#studioTitle").textContent = l.title;
  $("#studioWhyAuthentic").textContent = l.why_authentic || l.summary_zh;

  $$("#stageStepper .stage-pill").forEach((pill) => {
    const s = Number(pill.dataset.stage);
    pill.classList.toggle("done", s <= l.stage_completed);
  });

  renderStage1Gist();
  renderStage2Deconstruct();
  renderStage3Shadowing();
  renderStage4Output();
}

function setStudioStage(stageNum) {
  state.stage = stageNum;
  $$("#stageStepper .stage-pill").forEach((p) => {
    p.classList.toggle("active", Number(p.dataset.stage) === stageNum);
  });
  [1, 2, 3, 4].forEach((n) => {
    $(`#stagePanel-${n}`).classList.toggle("hidden", n !== stageNum);
  });
  $("#blindOverlay").classList.toggle("hidden", stageNum !== 1);
  $("#shadowControlDock").classList.toggle("hidden", stageNum === 1);
  highlightActiveLine();
}

function renderStage1Gist() {
  const qs = state.lesson.gist_questions || [];
  const box = $("#gistQuizList");
  if (!qs.length) {
    box.innerHTML = `<p class="muted">盲聽完畢後直接點擊下方按鈕進入 Stage 2 道地解構！</p>`;
    return;
  }
  box.innerHTML = qs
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
          </label>
        `
          )
          .join("")}
        <div class="quiz-exp hidden" id="gistExp_${qi}">💡 ${escapeHtml(q.explanation || "")}</div>
      </div>
    `
    )
    .join("");
}

async function submitGistQuiz() {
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

  await api(`/api/lessons/${state.lesson.id}/stage`, {
    method: "POST",
    body: JSON.stringify({ stage: 2, score: qs.length ? Math.round((correct / qs.length) * 100) : 100 }),
  });
  state.lesson.stage_completed = Math.max(state.lesson.stage_completed, 2);
  showToast(qs.length ? `盲聽答對 ${correct}/${qs.length} 題！已解鎖 Stage 2` : "進入 Stage 2 道地解構！");
  setTimeout(() => setStudioStage(2), 900);
}

function highlightChunksInText(text, chunks) {
  let html = escapeHtml(text);
  (chunks || []).forEach((c) => {
    const clean = c.phrase.replace(/\s*\+\s*V-ing/i, "").trim();
    if (!clean || clean.length < 3) return;
    const re = new RegExp(`(${clean.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "ig");
    html = html.replace(re, `<span class="inline-chunk">$1</span>`);
  });
  return html;
}

function renderStage2Deconstruct() {
  const chunks = state.lesson.chunks || [];
  const lines = state.lesson.lines || [];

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
            <button class="srs-toggle-btn ${c.in_srs ? "saved" : ""}" data-cid="${c.id}">
              ${c.in_srs ? "⭐ 已在複習庫" : "☆ 加入 SRS"}
            </button>
          </div>
          <div style="font-size:14px; font-weight:600;">${escapeHtml(c.meaning_zh)}</div>
          ${
            c.chinglish_contrast
              ? `<div class="contrast-line">避免中式直譯：<s>${escapeHtml(c.chinglish_contrast)}</s> → <b>${escapeHtml(c.phrase)}</b></div>`
              : ""
          }
          ${c.connected_speech ? `<div class="speech-tip">🗣️ 連音/重音：${escapeHtml(c.connected_speech)}</div>` : ""}
          ${c.example_en ? `<div style="font-size:12px; color:#334155;">例：${escapeHtml(c.example_en)}<br/><span class="muted">${escapeHtml(c.example_zh || "")}</span></div>` : ""}
        </div>
      `
        )
        .join("")
    : `<p class="muted">本課尚未拆解出語塊，你可以點右上角「+ 手動新增語塊」收藏喜歡的說法！</p>`;

  $$("#chunkCardsList .srs-toggle-btn").forEach((btn) => {
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      const cid = Number(btn.dataset.cid);
      const res = await api(`/api/chunks/${cid}/toggle-srs`, { method: "POST" });
      const ch = state.lesson.chunks.find((x) => x.id === cid);
      if (ch) ch.in_srs = res.in_srs ? 1 : 0;
      renderStage2Deconstruct();
      showToast(res.in_srs ? "⭐ 已加入 SRS 間隔重複記憶庫！" : "已從複習庫移除");
    });
  });

  $("#transcriptListStage2").innerHTML = lines
    .map(
      (ln, idx) => `
      <div class="t-line" data-idx="${idx}">
        <div class="t-line-top">
          <span class="t-time">▶ ${fmtSec(ln.start_sec)} – ${fmtSec(ln.end_sec)}</span>
          ${ln.is_key_sentence ? `<span class="topic-chip">道地金句</span>` : ""}
        </div>
        <div class="t-en">${highlightChunksInText(ln.text_en, chunks)}</div>
        ${ln.text_zh ? `<div class="t-zh">${escapeHtml(ln.text_zh)}</div>` : ""}
        ${ln.phonetic_tip ? `<div class="t-tip">💡 ${escapeHtml(ln.phonetic_tip)}</div>` : ""}
      </div>
    `
    )
    .join("");

  bindTranscriptClicks("#transcriptListStage2");
}

function renderStage3Shadowing() {
  const lines = state.lesson.lines || [];
  const chunks = state.lesson.chunks || [];
  const doneCount = lines.filter((l) => l.best_score >= 70).length;
  $("#stage3ProgressText").textContent = `已達標 ${doneCount} / ${lines.length} 句（點選任一句開啟單句循環跟讀）`;

  $("#transcriptListStage3").innerHTML = lines
    .map(
      (ln, idx) => `
      <div class="t-line" data-idx="${idx}">
        <div class="t-line-top">
          <span class="t-time">第 ${idx + 1} 句 · ${fmtSec(ln.start_sec)}</span>
          ${
            ln.best_score > 0
              ? `<span class="t-score-badge">最高 ${Math.round(ln.best_score)}%（練過 ${ln.practice_count} 次）</span>`
              : `<span class="t-time">尚未錄音評分</span>`
          }
        </div>
        <div class="t-en">${highlightChunksInText(ln.text_en, chunks)}</div>
        ${ln.phonetic_tip ? `<div class="t-tip">🗣️ ${escapeHtml(ln.phonetic_tip)}</div>` : ""}
      </div>
    `
    )
    .join("");

  bindTranscriptClicks("#transcriptListStage3");
}

function renderStage4Output() {
  const lines = state.lesson.lines || [];
  const chunks = state.lesson.chunks || [];
  const phraseWords = new Set(
    chunks
      .flatMap((c) => c.phrase.toLowerCase().replace(/\+\s*v-ing/gi, "").split(/[^a-z']+/).filter((w) => w.length > 2))
  );

  $("#transcriptListStage4").innerHTML = lines
    .map((ln, idx) => {
      let maskedHtml = "";
      if (state.maskMode === "none") {
        maskedHtml = escapeHtml(ln.text_en);
      } else {
        maskedHtml = ln.text_en
          .split(/(\s+)/)
          .map((token) => {
            if (/^\s+$/.test(token)) return token;
            const clean = token.toLowerCase().replace(/[^a-z']/g, "");
            if (state.maskMode === "chunks") {
              if (phraseWords.has(clean)) {
                return `<span class="masked-word" title="點擊偷看">${escapeHtml(token)}</span>`;
              }
              return escapeHtml(token);
            }
            // blind mode: reveal first letter only
            if (clean.length <= 2) return escapeHtml(token);
            return `${escapeHtml(token[0])}<span class="masked-word" title="點擊偷看">${escapeHtml(token.slice(1))}</span>`;
          })
          .join("");
      }
      return `
        <div class="t-line" data-idx="${idx}">
          <div class="t-line-top"><span class="t-time">▶ 第 ${idx + 1} 句 · ${fmtSec(ln.start_sec)}</span></div>
          <div class="t-en">${maskedHtml}</div>
          <div class="t-zh">${escapeHtml(ln.text_zh || "")}</div>
        </div>
      `;
    })
    .join("");

  bindTranscriptClicks("#transcriptListStage4");
  $$("#transcriptListStage4 .masked-word").forEach((mw) => {
    mw.addEventListener("click", (e) => {
      e.stopPropagation();
      mw.classList.toggle("revealed");
    });
  });

  const prompt = state.lesson.output_prompt || {};
  $("#outputScenarioTitle").textContent = prompt.scenario_zh || "用本課道地表達說出 1～2 句與你生活相關的話：";
  const targets = prompt.target_chunks || chunks.slice(0, 3).map((c) => c.phrase);
  $("#outputTargetChips").innerHTML = targets
    .map((t) => `<span class="preview-chip">🎯 ${escapeHtml(t)}</span>`)
    .join("");
  $("#outputSampleAnswer").textContent = prompt.sample_native_answer || "試著先自己造句，系統會提供道地改寫建議！";
}

function bindTranscriptClicks(containerSel) {
  $$(`${containerSel} .t-line`).forEach((el) => {
    el.addEventListener("click", () => {
      const idx = Number(el.dataset.idx);
      jumpToLine(idx, true);
    });
  });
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

  if (state.ytPlayer && typeof state.ytPlayer.pauseVideo === "function") {
    state.ytPlayer.pauseVideo();
  }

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
      $("#btnCompareAudio").disabled = false;
    };
    state.mediaRecorder.start();
    startWaveform(stream);
  } catch (err) {
    showToast("無法啟動麥克風（手機區網需 HTTPS，電腦 localhost 可直接使用）");
    $("#recordingPanel").classList.add("hidden");
    return;
  }

  // Start Web Speech API recognition if available
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (SpeechRec) {
    const rec = new SpeechRec();
    rec.lang = "en-US";
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (event) => {
      let full = "";
      for (let i = 0; i < event.results.length; i++) {
        full += event.results[i][0].transcript + " ";
      }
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
  $("#recBtnLabel").textContent = "🎙️ 錄音跟讀＋評分";
  stopWaveform();

  if (state.recognition) {
    try { state.recognition.stop(); } catch (_) {}
    state.recognition = null;
  }
  if (state.mediaRecorder && state.mediaRecorder.state !== "inactive") {
    state.mediaRecorder.stop();
  }

  // Brief delay for final STT result flush
  await new Promise((r) => setTimeout(r, 380));
  $("#recordingPanel").classList.add("hidden");

  const line = state.lesson?.lines?.[state.currentLineIdx];
  if (!line) return;

  if (!state.spokenBuffer) {
    $("#shadowResultBox").innerHTML = `
      <div><strong>🎧 錄音已完成！</strong>可點右方「原音 vs 己音」直接對比自己的語調與連音。</div>
      <div class="muted" style="margin-top:4px;">（若未偵測到英文語音辨識，請確認使用 Chrome / Edge 並大聲清晰跟讀）</div>
    `;
    $("#shadowResultBox").classList.remove("hidden");
    return;
  }

  try {
    const res = await api("/api/shadowing/check", {
      method: "POST",
      body: JSON.stringify({
        lesson_id: state.lesson.id,
        line_id: line.id,
        spoken_text: state.spokenBuffer,
      }),
    });
    line.best_score = res.line_best_score;
    line.practice_count = (line.practice_count || 0) + 1;

    const tokensHtml = (res.tokens || [])
      .map((t) => `<span class="${t.matched ? "tok-ok" : "tok-miss"}">${escapeHtml(t.word)}</span>`)
      .join("");

    $("#shadowResultBox").innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center;">
        <strong>🎯 跟讀準確率：${res.score}%</strong>
        <span class="muted">辨識結果：「${escapeHtml(state.spokenBuffer)}」</span>
      </div>
      <div class="diff-tokens">${tokensHtml}</div>
      <div style="color:#0f766e; font-weight:600;">${escapeHtml(res.feedback)}</div>
    `;
    $("#shadowResultBox").classList.remove("hidden");
    renderStage3Shadowing();
    highlightActiveLine();
  } catch (err) {
    showToast("評分失敗：" + err.message);
  }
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
      const audio = new Audio(state.lastRecordingUrl);
      audio.play();
    }, durMs);
  } else {
    new Audio(state.lastRecordingUrl).play();
  }
}

// ---------- Stage 4 Output Evaluation ----------

function dictateIntoInput(targetEl) {
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRec) {
    showToast("此瀏覽器不支援語音輸入，請直接打字輸入！");
    return;
  }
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
  if (!txt) {
    showToast("請先輸入或口說你的英文句子！");
    return;
  }
  const btn = $("#btnEvalOutput");
  btn.disabled = true;
  btn.textContent = "正在評估道地度…";

  const prompt = state.lesson.output_prompt || {};
  const targets = prompt.target_chunks || state.lesson.chunks.slice(0, 3).map((c) => c.phrase);

  try {
    const res = await api("/api/output/evaluate", {
      method: "POST",
      body: JSON.stringify({
        lesson_id: state.lesson.id,
        user_sentence: txt,
        target_phrases: targets,
        scenario_zh: prompt.scenario_zh || "",
      }),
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
      <p class="muted" style="font-size:12px; margin-top:6px;">💡 ${escapeHtml(res.why_better_zh)}</p>
    `;
    $("#outputEvalResult").classList.remove("hidden");
    state.lesson.stage_completed = 4;
    state.lesson.mastery_status = "mastered";
    renderStudioHeader();
    showToast("🎉 恭喜通過 Stage 4 輸出驗證，本課已標記為「已吸收」！");
  } catch (err) {
    showToast("評估失敗：" + err.message);
  } finally {
    btn.disabled = false;
    btn.textContent = "✨ 送出評估＋母語者改寫";
  }
}

// ---------- TAB 4: SRS REVIEW & TOPIC MASTERY ----------

async function loadReviewTab() {
  const data = await api("/api/srs/due?include_all=true");
  state.srsDue = data.due || [];
  state.srsAll = data.all || [];
  state.srsIdx = 0;
  state.srsRevealed = false;
  updateDueBadges(data.due_count);
  $("#srsCountTag").textContent = data.due_count > 0 ? `(${data.due_count})` : "";
  $("#allCardsCountLbl").textContent = `共 ${data.total_count} 張語塊卡`;

  renderSrsDeck();
  renderAllSrsCards();
  loadStatsDashboard();
}

function pickQuizTypeForCard(card, idx) {
  if (state.srsMode !== "mixed") return state.srsMode;
  return ["audio", "chinglish", "output"][idx % 3];
}

function renderSrsDeck() {
  const container = $("#srsDeckContainer");
  const pool = state.srsDue.length ? state.srsDue : state.srsAll;

  if (!pool.length) {
    container.innerHTML = `<div class="empty-state">目前還沒有收藏任何道地語塊！去「跟讀室 Stage 2」點擊 ⭐ 加入你想記住的道地表達吧。</div>`;
    return;
  }

  if (state.srsIdx >= pool.length) {
    container.innerHTML = `
      <div class="srs-card-stage" style="text-align:center;">
        <div style="font-size:40px;">🎉</div>
        <h3>今日到期語塊複習完成！</h3>
        <p class="muted">間隔重複演算法已自動為每個語塊排好下次黃金複習日。</p>
        <button class="primary-btn" id="restartSrsBtn" style="margin-top:10px;">再複習全部語塊一輪</button>
      </div>
    `;
    $("#restartSrsBtn").addEventListener("click", () => {
      state.srsDue = [];
      state.srsIdx = 0;
      state.srsRevealed = false;
      renderSrsDeck();
    });
    return;
  }

  const card = pool[state.srsIdx];
  const qType = pickQuizTypeForCard(card, state.srsIdx);
  const cleanPhrase = card.phrase.replace(/\s*\+\s*V-ing/i, "").trim();
  const clozeSentence = escapeHtml(card.context_sentence || card.phrase).replace(
    new RegExp(cleanPhrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "ig"),
    `<span class="cloze-blank">________</span>`
  );

  let questionHtml = "";
  if (qType === "audio") {
    questionHtml = `
      <span class="srs-q-badge">🎧 原音聽寫填空（Audio Cloze） · 第 ${state.srsIdx + 1}/${pool.length} 題</span>
      <p class="muted">點擊播放原 YouTube 片段該句原音，聽出空白處的道地語塊！</p>
      <button class="primary-btn sm" id="btnPlaySrsClip" style="margin:8px 0;">▶ 播放原片原音（${fmtSec(card.start_sec)}）</button>
      <div class="srs-cloze-sentence">${clozeSentence}</div>
      <div class="muted" style="margin-bottom:10px;">中文提示：${escapeHtml(card.meaning_zh)}</div>
      <div class="srs-input-row">
        <input type="text" id="srsAnswerInput" placeholder="輸入或口說聽到的道地語塊..." />
        <button class="ghost-btn sm" id="btnSrsDictate">🎤</button>
        <button class="primary-btn sm" id="btnCheckSrsAns">核對</button>
      </div>
    `;
  } else if (qType === "chinglish") {
    questionHtml = `
      <span class="srs-q-badge">🔄 中式翻道地（Chinglish → Native） · 第 ${state.srsIdx + 1}/${pool.length} 題</span>
      <div style="font-size:18px; font-weight:700; margin:10px 0;">中文語意：${escapeHtml(card.meaning_zh)}</div>
      ${
        card.chinglish_contrast
          ? `<div class="contrast-line" style="font-size:14px; margin-bottom:12px;">別再直譯說：<s>${escapeHtml(card.chinglish_contrast)}</s> — 母語者會怎麼說？</div>`
          : ""
      }
      <div class="srs-input-row">
        <input type="text" id="srsAnswerInput" placeholder="輸入或口說更道地的英文說法..." />
        <button class="ghost-btn sm" id="btnSrsDictate">🎤</button>
        <button class="primary-btn sm" id="btnCheckSrsAns">核對</button>
      </div>
    `;
  } else {
    questionHtml = `
      <span class="srs-q-badge">✍️ 微情境主動造句（Micro-Output） · 第 ${state.srsIdx + 1}/${pool.length} 題</span>
      <div style="font-size:18px; font-weight:800; color:var(--primary); margin:8px 0;">${escapeHtml(card.phrase)}</div>
      <div class="muted" style="margin-bottom:10px;">意思：${escapeHtml(card.meaning_zh)} — 請用這個語塊造一句跟自己生活相關的英文！</div>
      <div class="srs-input-row">
        <input type="text" id="srsAnswerInput" placeholder="輸入或口說你的造句..." />
        <button class="ghost-btn sm" id="btnSrsDictate">🎤</button>
        <button class="primary-btn sm" id="btnCheckSrsOutput">AI 檢查</button>
      </div>
      <div id="srsOutputFb" class="hidden"></div>
    `;
  }

  container.innerHTML = `
    <div class="srs-card-stage">
      ${!state.srsDue.length ? `<div class="muted" style="margin-bottom:8px;">✨ 今日到期已清空 — 以下為自由強化複習模式</div>` : ""}
      ${questionHtml}
      <div id="srsCheckBadge" class="hidden" style="margin-bottom:10px; font-weight:700;"></div>
      <button class="ghost-btn full-w ${state.srsRevealed ? "hidden" : ""}" id="btnRevealSrs">顯示完整解析與自評</button>

      <div class="srs-reveal ${state.srsRevealed ? "" : "hidden"}" id="srsRevealBox">
        <div style="font-size:20px; font-weight:800; color:var(--primary);">${escapeHtml(card.phrase)}</div>
        <div style="font-weight:600; margin:4px 0;">${escapeHtml(card.meaning_zh)}</div>
        ${card.connected_speech ? `<div class="speech-tip" style="margin:6px 0;">🗣️ ${escapeHtml(card.connected_speech)}</div>` : ""}
        <div class="muted">原片語境：${escapeHtml(card.context_sentence)}</div>
        <div style="margin-top:12px; font-size:12px; font-weight:700; color:var(--ink-muted);">根據剛剛的提取流暢度評分（SM-2 自動排程下次複習）：</div>
        <div class="rating-grid">
          <button class="rate-btn q1" data-q="1"><b>忘記了</b><small>1 天後重練</small></button>
          <button class="rate-btn q2" data-q="2"><b>有點卡</b><small>縮短間隔</small></button>
          <button class="rate-btn q3" data-q="3"><b>記住了</b><small>標準曲線</small></button>
          <button class="rate-btn q4" data-q="4"><b>超直覺</b><small>拉長間隔</small></button>
        </div>
      </div>
    </div>
  `;

  let outputPassed = false;

  $("#btnPlaySrsClip")?.addEventListener("click", () => {
    playSrsClip(card.youtube_id, card.start_sec, card.end_sec);
  });

  $("#btnSrsDictate")?.addEventListener("click", () => {
    dictateIntoInput($("#srsAnswerInput"));
  });

  $("#btnCheckSrsAns")?.addEventListener("click", () => {
    const val = ($("#srsAnswerInput")?.value || "").trim().toLowerCase();
    const target = cleanPhrase.toLowerCase();
    const badge = $("#srsCheckBadge");
    badge.classList.remove("hidden");
    if (val && (val.includes(target) || target.includes(val) && val.length >= 4)) {
      badge.style.color = "var(--teal)";
      badge.textContent = "✅ 精準命中道地語塊！";
    } else {
      badge.style.color = "var(--amber)";
      badge.textContent = `👀 差一點點！參考答案是「${card.phrase}」`;
    }
    state.srsRevealed = true;
    $("#srsRevealBox").classList.remove("hidden");
    $("#btnRevealSrs").classList.add("hidden");
  });

  $("#btnCheckSrsOutput")?.addEventListener("click", async () => {
    const val = ($("#srsAnswerInput")?.value || "").trim();
    if (!val) return showToast("請先輸入或說出造句！");
    const fb = $("#srsOutputFb");
    fb.classList.remove("hidden");
    fb.innerHTML = `<div class="muted">正在檢查自然度…</div>`;
    try {
      const res = await api("/api/output/evaluate", {
        method: "POST",
        body: JSON.stringify({
          card_id: card.id,
          user_sentence: val,
          target_phrases: [cleanPhrase],
          scenario_zh: `使用「${card.phrase}（${card.meaning_zh}）」造一個自然英文句子`,
        }),
      });
      outputPassed = res.naturalness_score >= 65;
      fb.innerHTML = `
        <div class="eval-result" style="margin:8px 0 12px;">
          <b>自然度 ${res.naturalness_score} 分</b> — ${escapeHtml(res.feedback_zh)}
          <div class="rewrite-box">${escapeHtml(res.native_rewrite)}</div>
        </div>
      `;
      state.srsRevealed = true;
      $("#srsRevealBox").classList.remove("hidden");
      $("#btnRevealSrs").classList.add("hidden");
    } catch (err) {
      fb.textContent = err.message;
    }
  });

  $("#btnRevealSrs")?.addEventListener("click", () => {
    state.srsRevealed = true;
    $("#srsRevealBox").classList.remove("hidden");
    $("#btnRevealSrs").classList.add("hidden");
  });

  $$(".rate-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const q = Number(btn.dataset.q);
      const res = await api(`/api/srs/${card.id}/review`, {
        method: "POST",
        body: JSON.stringify({ quality: q, output_passed: outputPassed }),
      });
      showToast(`已排程！下次複習：${res.interval_days} 天後`);
      state.srsIdx++;
      state.srsRevealed = false;
      renderSrsDeck();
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
        </div>
      `;
    })
    .join("");
}

async function loadStatsDashboard() {
  const s = await api("/api/stats");
  $("#statsSummaryGrid").innerHTML = `
    <div class="stat-box"><div class="big">${s.streak_days} 天</div><div class="lbl">連續學習天數 🔥</div></div>
    <div class="stat-box"><div class="big">${s.total_minutes}m</div><div class="lbl">累積高密度練習</div></div>
    <div class="stat-box"><div class="big">${s.chunks_retained}</div><div class="lbl">跨日留存語塊</div></div>
    <div class="stat-box"><div class="big">${s.chunks_mastered}</div><div class="lbl">可主動輸出內化 🏆</div></div>
  `;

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
      </div>
    `
    )
    .join("");
}

// ---------- Settings & Custom Chunk Modals ----------

async function openSettingsModal() {
  const s = await api("/api/settings");
  $("#lanUrlCode").textContent = s.lan_url;
  $("#dailyGoalInput").value = s.daily_goal_minutes;
  $("#geminiKeyInput").value = "";
  $("#geminiKeyStatus").textContent = s.has_gemini_key
    ? `目前狀態：✨ 已設定 Key（${s.gemini_key_masked}）`
    : "目前狀態：免 Key 模式（不填也完全可用）";
  $("#settingsModal").classList.remove("hidden");
}

async function saveSettings() {
  const payload = {
    daily_goal_minutes: Number($("#dailyGoalInput").value || 10),
  };
  const keyVal = $("#geminiKeyInput").value.trim();
  if (keyVal) payload.gemini_api_key = keyVal;

  await api("/api/settings", { method: "POST", body: JSON.stringify(payload) });
  $("#settingsModal").classList.add("hidden");
  showToast("✅ 設定已儲存！");
  loadToday();
}

async function saveCustomChunk() {
  const phrase = $("#customPhraseInput").value.trim();
  if (!phrase || !state.lesson) return showToast("請輸入英文道地表達！");
  const line = state.lesson.lines?.[state.currentLineIdx] || {};
  await api("/api/chunks/custom", {
    method: "POST",
    body: JSON.stringify({
      lesson_id: state.lesson.id,
      line_seq: state.currentLineIdx,
      phrase,
      meaning_zh: $("#customMeaningInput").value.trim(),
      chinglish_contrast: $("#customChinglishInput").value.trim(),
      context_sentence: line.text_en || "",
      start_sec: line.start_sec || state.lesson.start_sec,
      end_sec: line.end_sec || state.lesson.end_sec,
    }),
  });
  $("#customChunkModal").classList.add("hidden");
  $("#customPhraseInput").value = "";
  $("#customMeaningInput").value = "";
  $("#customChinglishInput").value = "";
  const updated = await api(`/api/lessons/${state.lesson.id}`);
  state.lesson = updated;
  renderStage2Deconstruct();
  showToast("⭐ 已收藏並加入 SRS 間隔複習！");
}

// ---------- Wire Events & Init ----------

function init() {
  window.switchTab = switchTab;
  window.showToast = showToast;
  $$(".en-nav .nav-btn").forEach((b) => b.addEventListener("click", () => switchTab(b.dataset.tab)));

  $("#goExploreLink").addEventListener("click", () => switchTab("explore"));
  $("#quickReviewTile").addEventListener("click", () => switchTab("review"));
  $("#quickImportTile").addEventListener("click", () => {
    switchTab("explore");
    setTimeout(() => $("#ytUrlInput").focus(), 200);
  });
  $("#goSelectLessonBtn").addEventListener("click", () => switchTab("explore"));

  $("#importForm").addEventListener("submit", handleImportSubmit);

  // Studio stage pills
  $$("#stageStepper .stage-pill").forEach((p) => {
    p.addEventListener("click", () => setStudioStage(Number(p.dataset.stage)));
  });

  // Blind listening play buttons
  const playBlind = (speed) => {
    if (!state.lesson || !state.ytPlayer) return;
    state.ytPlayer.setPlaybackRate(speed);
    state.ytPlayer.seekTo(state.lesson.start_sec, true);
    state.ytPlayer.playVideo();
    showToast(`🎧 盲聽播放中（${speed}x），專心聽大意！`);
  };
  $("#blindPlayBtn").addEventListener("click", () => playBlind(1.0));
  $("#btnBlindPlayNormal").addEventListener("click", () => playBlind(1.0));
  $("#btnBlindPlaySlow").addEventListener("click", () => playBlind(0.85));
  $("#btnSubmitGist").addEventListener("click", submitGistQuiz);
  $("#btnGoStage3").addEventListener("click", () => setStudioStage(3));
  $("#btnGoStage4").addEventListener("click", () => setStudioStage(4));

  // Shadowing Control Dock
  $("#btnPrevLine").addEventListener("click", () => jumpToLine(state.currentLineIdx - 1, true));
  $("#btnNextLine").addEventListener("click", () => jumpToLine(state.currentLineIdx + 1, true));
  $("#btnPlayToggle").addEventListener("click", () => {
    if (!state.ytPlayer || typeof state.ytPlayer.getPlayerState !== "function") return;
    if (state.ytPlayer.getPlayerState() === YT.PlayerState.PLAYING) state.ytPlayer.pauseVideo();
    else state.ytPlayer.playVideo();
  });
  $("#btnLoopToggle").addEventListener("click", () => {
    state.loopEnabled = !state.loopEnabled;
    $("#btnLoopToggle").textContent = state.loopEnabled ? "🔁 循環:開" : "🔁 循環:關";
    $("#btnLoopToggle").classList.toggle("active", state.loopEnabled);
    if (state.loopEnabled) jumpToLine(state.currentLineIdx, true);
  });
  $("#btnSpeedCycle").addEventListener("click", () => {
    state.speedIdx = (state.speedIdx + 1) % SPEEDS.length;
    const sp = SPEEDS[state.speedIdx];
    $("#btnSpeedCycle").textContent = `⚡ ${sp}x`;
    if (state.ytPlayer && typeof state.ytPlayer.setPlaybackRate === "function") {
      state.ytPlayer.setPlaybackRate(sp);
    }
  });
  $("#btnRecordShadow").addEventListener("click", toggleShadowRecording);
  $("#btnCompareAudio").addEventListener("click", playCompareAudio);

  // Stage 4 Masking & Output
  $$(".mask-btn").forEach((b) => {
    b.addEventListener("click", () => {
      state.maskMode = b.dataset.mask;
      $$(".mask-btn").forEach((x) => x.classList.toggle("active", x === b));
      renderStage4Output();
    });
  });
  $("#btnDictateOutput").addEventListener("click", () => dictateIntoInput($("#outputUserInput")));
  $("#btnEvalOutput").addEventListener("click", submitOutputChallenge);

  // Review Subtabs & SRS modes
  $$(".subtab-btn").forEach((b) => {
    b.addEventListener("click", () => {
      $$(".subtab-btn").forEach((x) => x.classList.toggle("active", x === b));
      $("#subtab-srs").classList.toggle("hidden", b.dataset.subtab !== "srs");
      $("#subtab-stats").classList.toggle("hidden", b.dataset.subtab !== "stats");
      if (b.dataset.subtab === "stats") loadStatsDashboard();
    });
  });
  $$(".mode-chip").forEach((b) => {
    b.addEventListener("click", () => {
      state.srsMode = b.dataset.srsmode;
      $$(".mode-chip").forEach((x) => x.classList.toggle("active", x === b));
      state.srsRevealed = false;
      renderSrsDeck();
    });
  });

  // Modals
  $("#openSettingsBtnDesktop").addEventListener("click", openSettingsModal);
  $("#openSettingsBtnMobile").addEventListener("click", openSettingsModal);
  $("#closeSettingsBtn").addEventListener("click", () => $("#settingsModal").classList.add("hidden"));
  $("#saveSettingsBtn").addEventListener("click", saveSettings);
  $("#copyLanBtn").addEventListener("click", () => {
    navigator.clipboard?.writeText($("#lanUrlCode").textContent);
    showToast("已複製手機連線網址！");
  });

  $("#btnOpenCustomChunk").addEventListener("click", () => $("#customChunkModal").classList.remove("hidden"));
  $("#closeCustomChunkBtn").addEventListener("click", () => $("#customChunkModal").classList.add("hidden"));
  $("#saveCustomChunkBtn").addEventListener("click", saveCustomChunk);

  loadToday();
  loadExplore();
}

document.addEventListener("DOMContentLoaded", init);
