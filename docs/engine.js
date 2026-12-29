/* ShadowFlow Static Engine — 100% Client-Side Storage, SM-2 SRS, LCS Shadowing Diff,
   YouTube Transcript Parser & Direct Browser Gemini API Integration (GitHub Pages Ready) */

(function () {
  const STORAGE_KEY = "shadowflow_v1_state";

  const COMMON_IDIOMS = [
    ["figure out", "想清楚、搞懂", "understand / find the answer", "Casual", "fi-ger-out（r 連音到 out）"],
    ["turn out", "結果竟然是、最後證明", "the final result is", "Neutral", "tur-nout（n 連音到 out）"],
    ["end up", "最後落得、結果變成", "finally become", "Casual", "en-dup（d 連音到 up）"],
    ["kind of", "有點、某種程度上", "a little bit", "Casual", "kinda（口語弱讀連音）"],
    ["sort of", "有點像是", "a little like", "Casual", "sorta（口語弱讀連音）"],
    ["a lot of", "很多、大量", "many / much", "Neutral", "a lodda（t 閃音化＋of 弱讀）"],
    ["going to", "打算、將要", "will", "Casual", "gonna（日常口語必學弱讀）"],
    ["want to", "想要", "want to", "Casual", "wanna（t 省略連音）"],
    ["have to", "必須、不得不", "must", "Neutral", "hafta（v 清音化為 f）"],
    ["out of", "用光、出於、從…出來", "from / no more", "Neutral", "oudda（t 閃音＋of 弱讀）"],
    ["in terms of", "就…而言、在…方面", "about / regarding", "Business", "in term-zov（s 濁化連音）"],
    ["make sense", "合理、說得通", "be reasonable", "Neutral", "make sense（k 輕爆破）"],
    ["take for granted", "視為理所當然", "think it is normal", "Neutral", "take fer granted（for 弱讀 fer）"],
    ["on the other hand", "另一方面", "however / but", "Neutral", "on the-yother hand（元音間加滑音 y）"],
    ["at the end of the day", "說到底、歸根究柢", "finally / actually", "Casual", "at the-yend-ov the day"],
    ["pull off", "成功做到（難事）", "succeed in doing", "Casual", "pu-loff（l 連音到 off）"],
    ["catch up", "敘舊、趕上進度", "talk / follow", "Casual", "ca-chup（ch 連音到 up）"],
    ["come up with", "想出（點子/方案）", "think of an idea", "Business", "co-mup with（m 連音到 up）"],
    ["pay off", "得到回報、值得", "get good results", "Neutral", "pa-yoff（y 滑音連音）"],
    ["break down", "拆解分析；故障", "analyze / stop working", "Business", "break down（k 失去爆破）"],
    ["point out", "指出、點出", "say / mention", "Neutral", "poin-tout（t 連音到 out）"],
    ["work out", "順利解決；健身", "be okay / exercise", "Casual", "wor-kout（k 連音到 out）"],
    ["get rid of", "擺脫、除掉", "throw away / stop having", "Casual", "get ri-dov（d 連音到 of）"],
    ["in the long run", "從長遠來看", "in the future", "Business", "in the long run"],
    ["better off", "做…反而比較好、更明智", "more good to", "Casual", "be-dder-off（美式閃音連讀）"],
  ];

  function nowIso() {
    return new Date().toISOString();
  }

  function todayDateStr(offsetDays = 0) {
    const d = new Date();
    d.setDate(d.getDate() + offsetDays);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function hydrateSeedLesson(src, nextIds, srsCards, allowStarterSrs) {
    const lid = nextIds.lesson++;
    const lines = (src.lines || []).map((ln) => ({
      id: nextIds.line++,
      lesson_id: lid,
      seq: ln.seq,
      start_sec: ln.start_sec,
      end_sec: ln.end_sec,
      text_en: ln.text_en,
      text_zh: ln.text_zh || "",
      phonetic_tip: ln.phonetic_tip || "",
      is_key_sentence: ln.is_key_sentence || 0,
      best_score: 0,
      practice_count: 0,
    }));

    const lineMap = Object.fromEntries(lines.map((l) => [l.seq, l]));
    const chunks = (src.chunks || []).map((ch, idx) => {
      const cid = nextIds.chunk++;
      const refLine = lineMap[ch.line_seq] || lines[0] || { start_sec: src.start_sec, end_sec: src.end_sec, text_en: ch.example_en };
      const autoEnroll = allowStarterSrs && idx === 0 && src.format === "vlog" && ["2xMAsJ2tzQ8", "XnbCSboujF4", "ScnAiHZRcL8"].includes(src.youtube_id) ? 1 : 0;

      if (autoEnroll) {
        srsCards.push({
          id: nextIds.card++,
          chunk_id: cid,
          lesson_id: lid,
          youtube_id: src.youtube_id,
          phrase: ch.phrase,
          meaning_zh: ch.meaning_zh,
          chinglish_contrast: ch.chinglish_contrast || "",
          context_sentence: refLine.text_en || ch.example_en || "",
          connected_speech: ch.connected_speech || "",
          start_sec: refLine.start_sec,
          end_sec: refLine.end_sec,
          topic: src.topic,
          ease_factor: 2.5,
          interval_days: 0,
          repetitions: 0,
          output_passed: 0,
          due_at: nowIso(),
          last_reviewed_at: null,
        });
      }

      return {
        id: cid,
        lesson_id: lid,
        line_seq: ch.line_seq,
        phrase: ch.phrase,
        meaning_zh: ch.meaning_zh,
        chinglish_contrast: ch.chinglish_contrast || "",
        register_tag: ch.register_tag || "Casual",
        connected_speech: ch.connected_speech || "",
        example_en: ch.example_en || "",
        example_zh: ch.example_zh || "",
        start_sec: refLine.start_sec,
        end_sec: refLine.end_sec,
        in_srs: autoEnroll,
      };
    });

    return {
      id: lid,
      youtube_id: src.youtube_id,
      title: src.title,
      channel: src.channel || "YouTube",
      creator: src.creator || src.channel || "YouTube",
      topic: src.topic,
      module: src.module || (src.format === "vlog" ? "vlog_basic" : "ielts_ted"),
      format: src.format || "ted",
      stars: src.stars || 2,
      subtopic: src.subtopic || "",
      tags: Array.isArray(src.tags) && src.tags.length ? src.tags : [src.subtopic || "綜合"],
      difficulty: src.difficulty || "B2",
      duration_sec: src.duration_sec || 60,
      start_sec: src.start_sec || 0,
      end_sec: src.end_sec || 60,
      summary_zh: src.summary_zh || "",
      why_authentic: src.why_authentic || "",
      gist_questions: src.gist_questions || [],
      output_prompt: src.output_prompt || {},
      is_curated: 1,
      stage_completed: 0,
      best_shadow_score: 0,
      mastery_status: "new",
      last_practiced_at: null,
      lines,
      chunks,
    };
  }

  function buildInitialDB() {
    const nextIds = { lesson: 1, line: 1, chunk: 1, card: 1 };
    const srsCards = [];
    const lessons = (window.SHADOWFLOW_SEED_LESSONS || []).map((src) =>
      hydrateSeedLesson(src, nextIds, srsCards, true)
    );
    return {
      version: 4,
      nextIds,
      lessons,
      srsCards,
      savedHighFreqIds: [],
      practiceLogs: [],
      settings: {
        gemini_api_key: "",
        daily_goal_minutes: 10,
        target_level: "B2",
      },
    };
  }

  function migrateDB(db) {
    let changed = false;
    const seedByYt = Object.fromEntries((window.SHADOWFLOW_SEED_LESSONS || []).map((s) => [s.youtube_id, s]));

    if (!Array.isArray(db.savedHighFreqIds)) {
      db.savedHighFreqIds = [];
      changed = true;
    }

    // Backfill module/creator/tags/format/stars/subtopic on existing lessons
    db.lessons.forEach((l) => {
      const s = seedByYt[l.youtube_id];
      if (!l.format) {
        l.format = s?.format || (l.is_curated ? "ted" : "vlog");
        changed = true;
      }
      if (!l.module) {
        l.module = s?.module || (l.format === "vlog" ? "vlog_basic" : "ielts_ted");
        changed = true;
      }
      if (!l.creator) {
        l.creator = s?.creator || l.channel || "YouTube";
        changed = true;
      }
      if (!Array.isArray(l.tags) || !l.tags.length) {
        l.tags = s?.tags || [l.subtopic || "綜合"];
        changed = true;
      }
      if (!l.stars) {
        l.stars = s?.stars || 2;
        changed = true;
      }
      if (!l.subtopic) {
        l.subtopic = s?.subtopic || "";
        changed = true;
      }
      // Sync curated module/tags if upgraded from v1/v2
      if (s && l.is_curated) {
        if (l.module !== s.module) { l.module = s.module; changed = true; }
        if (l.creator !== s.creator) { l.creator = s.creator; changed = true; }
        if (JSON.stringify(l.tags) !== JSON.stringify(s.tags)) { l.tags = s.tags; changed = true; }
      }
    });

    // Append any newly added curated lessons without wiping progress
    const existingYtIds = new Set(db.lessons.map((l) => l.youtube_id));
    (window.SHADOWFLOW_SEED_LESSONS || []).forEach((src) => {
      if (!existingYtIds.has(src.youtube_id)) {
        const added = hydrateSeedLesson(src, db.nextIds, db.srsCards, false);
        db.lessons.unshift(added);
        changed = true;
      }
    });

    if (db.version !== 4) {
      db.version = 4;
      changed = true;
    }
    if (changed) saveDB(db);
    return db;
  }

  function loadDB() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.lessons) && parsed.lessons.length) {
          return migrateDB(parsed);
        }
      }
    } catch (_) {}
    const fresh = buildInitialDB();
    saveDB(fresh);
    return fresh;
  }

  function saveDB(db) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  }

  // ---------- Scientific Algorithms ----------

  function computeSM2(quality, easeFactor, intervalDays, repetitions) {
    const q = Math.max(1, Math.min(4, Number(quality) || 3));
    const sm2Q = { 1: 1, 2: 3, 3: 4, 4: 5 }[q];
    let newReps, newInterval, newEf;

    if (sm2Q < 3) {
      newReps = 0;
      newInterval = 1;
      newEf = Math.max(1.3, easeFactor - 0.2);
    } else {
      if (repetitions === 0) newInterval = q <= 3 ? 1 : 3;
      else if (repetitions === 1) newInterval = q <= 3 ? 3 : 6;
      else if (repetitions === 2) newInterval = q <= 3 ? 7 : 12;
      else {
        const mult = easeFactor * (q === 2 ? 0.85 : q === 4 ? 1.2 : 1.0);
        newInterval = Math.max(1, Math.round(intervalDays * mult));
      }
      newReps = repetitions + 1;
      newEf = easeFactor + (0.1 - (5 - sm2Q) * (0.08 + (5 - sm2Q) * 0.02));
      newEf = Math.round(Math.max(1.3, Math.min(3.0, newEf)) * 100) / 100;
    }

    const due = new Date(Date.now() + newInterval * 86400 * 1000).toISOString();
    return { ease_factor: newEf, interval_days: newInterval, repetitions: newReps, due_at: due };
  }

  function classifyChunkMastery(repetitions, outputPassed) {
    if (repetitions >= 3 && outputPassed >= 1) return "mastered";
    if (repetitions >= 2) return "retained";
    return "practicing";
  }

  function computeShadowingDiff(expected, spoken) {
    const norm = (s) =>
      String(s || "")
        .toLowerCase()
        .replace(/[^a-z0-9'\s]/g, " ")
        .split(/\s+/)
        .map((w) => w.replace(/^'+|'+$/g, ""))
        .filter(Boolean);

    const exp = norm(expected);
    const spk = norm(spoken);
    if (!exp.length) return { score: 100, tokens: [], missed: [], feedback: "完成跟讀！" };

    const n = exp.length;
    const m = spk.length;
    const dp = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
    for (let i = n - 1; i >= 0; i--) {
      for (let j = m - 1; j >= 0; j--) {
        dp[i][j] = exp[i] === spk[j] ? 1 + dp[i + 1][j + 1] : Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }

    const matched = new Set();
    let i = 0, j = 0;
    while (i < n && j < m) {
      if (exp[i] === spk[j]) {
        matched.add(i);
        i++;
        j++;
      } else if (dp[i + 1][j] >= dp[i][j + 1]) i++;
      else j++;
    }

    const tokens = exp.map((w, idx) => ({ word: w, matched: matched.has(idx) }));
    const missed = tokens.filter((t) => !t.matched).map((t) => t.word).slice(0, 8);
    const score = Math.round((matched.size / n) * 1000) / 10;

    let feedback = "先開啟單句循環 + 0.75x 慢速拆解連音，不用急著一次跟完。";
    if (score >= 90) feedback = "發音與節奏非常精準！試著用 1.15x 挑戰母語超速流暢度。";
    else if (score >= 80) feedback = "已達標！注意標紅的弱讀/連音字詞，再跟讀一次會更自然。";
    else if (score >= 60) feedback = "抓到大半節奏了，建議切到 0.75x 聽清楚漏掉的關鍵詞後重練。";

    return { score, matched_count: matched.size, total_words: n, tokens, missed, feedback };
  }

  function computeStreak(logs) {
    if (!logs.length) return 0;
    const dates = new Set(logs.map((l) => l.date_str));
    let streak = 0;
    let offset = dates.has(todayDateStr(0)) ? 0 : -1;
    while (dates.has(todayDateStr(offset))) {
      streak++;
      offset--;
    }
    return streak;
  }

  // ---------- YouTube & Transcript Parsing ----------

  function extractYoutubeId(urlOrId) {
    const s = (urlOrId || "").trim();
    if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;
    const m = s.match(/(?:v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/)([A-Za-z0-9_-]{11})/);
    return m ? m[1] : null;
  }

  async function fetchYoutubeOembed(videoId) {
    try {
      const resp = await fetch(`https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${videoId}&format=json`);
      if (resp.ok) {
        const d = await resp.json();
        return { title: d.title || `YouTube Lesson (${videoId})`, channel: d.author_name || "YouTube" };
      }
    } catch (_) {}
    return { title: `YouTube Lesson (${videoId})`, channel: "YouTube" };
  }

  /**
   * Parses pasted YouTube transcript (supports both YouTube "Show transcript" format:
   *   0:16
   *   A few years ago, I felt like...
   * or inline format:
   *   0:16 A few years ago...
   * or plain English sentences without timestamps).
   */
  function parseTranscriptText(rawText, startSec = 0) {
    const text = (rawText || "").trim();
    if (!text) return [];
    const linesRaw = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const tsOnlyRe = /^(\d{1,2}:)?\d{1,2}:\d{2}$/;
    const tsPrefixRe = /^((\d{1,2}:)?\d{1,2}:\d{2})\s+(.+)$/;

    const toSec = (ts) => {
      const parts = ts.split(":").map(Number);
      if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
      return parts[0] * 60 + parts[1];
    };

    const entries = [];
    let pendingTs = null;

    for (const ln of linesRaw) {
      if (tsOnlyRe.test(ln)) {
        pendingTs = toSec(ln);
        continue;
      }
      const m = ln.match(tsPrefixRe);
      if (m) {
        entries.push({ start: toSec(m[1]), text: m[3].trim() });
        pendingTs = null;
      } else if (pendingTs !== null) {
        entries.push({ start: pendingTs, text: ln });
        pendingTs = null;
      } else {
        entries.push({ start: null, text: ln });
      }
    }

    const hasTs = entries.some((e) => e.start !== null);
    if (!hasTs) {
      // Split plain text into sentences and assign estimated timing (~4.5s per sentence)
      const joined = entries.map((e) => e.text).join(" ");
      const sentences = joined.match(/[^.!?]+[.!?]*/g) || [joined];
      let cur = Math.max(0, Number(startSec) || 0);
      return sentences
        .map((s) => s.trim())
        .filter((s) => s.length > 2)
        .slice(0, 28)
        .map((s) => {
          const dur = Math.max(3.5, Math.min(10, Math.round((s.split(/\s+/).length / 2.6) * 10) / 10));
          const item = { start_sec: Math.round(cur * 10) / 10, end_sec: Math.round((cur + dur) * 10) / 10, text_en: s };
          cur += dur;
          return item;
        });
    }

    // Merge short timestamped lines into natural shadowing sentences
    const withSec = entries.filter((e) => e.start !== null);
    const merged = [];
    let bufText = [];
    let bufStart = null;

    for (let i = 0; i < withSec.length; i++) {
      const cur = withSec[i];
      const nextStart = i + 1 < withSec.length ? withSec[i + 1].start : cur.start + 4.5;
      if (bufStart === null) bufStart = cur.start;
      bufText.push(cur.text);
      const joined = bufText.join(" ").replace(/\s+/g, " ").trim();
      const endsSent = /[.!?]["']?$/.test(cur.text);
      const longEnough = nextStart - bufStart >= 5.5 || joined.split(/\s+/).length >= 14;
      if (endsSent || longEnough || i === withSec.length - 1) {
        merged.push({
          start_sec: bufStart,
          end_sec: Math.max(bufStart + 2.5, nextStart),
          text_en: joined,
        });
        bufText = [];
        bufStart = null;
      }
    }
    return merged.slice(0, 28);
  }

  // ---------- Gemini Direct Browser API + Local Fallback ----------

  async function geminiGenerateJson(apiKey, prompt) {
    if (!apiKey) return null;
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
    try {
      const resp = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.4, responseMimeType: "application/json" },
        }),
      });
      if (!resp.ok) return null;
      const data = await resp.json();
      const txt = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      return txt ? JSON.parse(txt) : null;
    } catch (_) {
      return null;
    }
  }

  function fallbackAnalyze(title, topic, rawLines) {
    const lines = [];
    const chunks = [];
    const seen = new Set();

    rawLines.forEach((ln, idx) => {
      const lower = ln.text_en.toLowerCase();
      let tip = "功能詞（to/for/of/and）請弱讀帶過，重音放在名詞與動詞上。";
      let isKey = 0;

      if (/\b(going to|want to|kind of|sort of|a lot of|out of)\b/.test(lower)) {
        tip = "注意美式口語弱讀連音（gonna / wanna / kinda / a lodda），一氣呵成帶過！";
      }

      COMMON_IDIOMS.forEach(([phrase, zh, chinglish, reg, speech]) => {
        if (lower.includes(phrase) && !seen.has(phrase)) {
          seen.add(phrase);
          isKey = 1;
          chunks.push({
            line_seq: idx,
            phrase,
            meaning_zh: zh,
            chinglish_contrast: chinglish,
            register_tag: reg,
            connected_speech: speech,
            example_en: ln.text_en,
            example_zh: `原片語境（${zh}）`,
            start_sec: ln.start_sec,
            end_sec: ln.end_sec,
          });
        }
      });

      lines.push({
        seq: idx,
        start_sec: ln.start_sec,
        end_sec: ln.end_sec,
        text_en: ln.text_en,
        text_zh: "（於設定填入 Gemini API Key 可自動生成逐句中文翻譯與深度解析）",
        phonetic_tip: tip,
        is_key_sentence: isKey,
      });
    });

    if (!chunks.length && lines.length) {
      lines.slice(0, 3).forEach((ln) => {
        const snippet = ln.text_en.split(/\s+/).slice(0, 5).join(" ");
        chunks.push({
          line_seq: ln.seq,
          phrase: snippet,
          meaning_zh: "本片段重點跟讀語塊（可點擊加入 SRS 複習）",
          chinglish_contrast: "逐字生硬直譯",
          register_tag: "Natural",
          connected_speech: "模仿原片語調起伏與停頓節奏",
          example_en: ln.text_en,
          example_zh: "原片語境例句",
          start_sec: ln.start_sec,
          end_sec: ln.end_sec,
        });
      });
    }

    return {
      summary_zh: `自訂匯入的 ${lines.length} 句 YouTube 語料片段（主題：${topic}），已完成時間軸分句，可直接進行四階段 Shadowing。`,
      why_authentic: "真實 YouTube 講者自然語速與轉折，最適合搭配單句循環與錄音比對內化語感。",
      lines,
      chunks: chunks.slice(0, 8),
      gist_questions: [
        {
          question: `盲聽完《${title}》這段精華後，講者的主要溝通目的最接近？`,
          options: ["分享觀點、經驗或深入拆解一個現象", "純粹播報氣象或數字清單", "推銷產品的制式廣告詞"],
          answer_index: 0,
          explanation: "先抓講者立場與核心大意，再進 Stage 2 精讀道地表達吸收度最高。",
        },
      ],
      output_prompt: {
        scenario_zh: `想像你正在跟朋友聊「${title}」，用 1～2 句自然英文分享看法，並盡量帶入本課語塊。`,
        target_chunks: chunks.slice(0, 3).map((c) => c.phrase),
        sample_native_answer: "Honestly, when it comes to this topic, I think it really makes sense to look at the bigger picture.",
      },
      analyzed_by: "local_rules",
    };
  }

  async function analyzeWithGeminiOrFallback(apiKey, title, topic, rawLines) {
    if (!apiKey) return fallbackAnalyze(title, topic, rawLines);

    const compact = rawLines.map((l, i) => ({ seq: i, start_sec: l.start_sec, end_sec: l.end_sec, text_en: l.text_en }));
    const prompt = `你是頂尖的台灣雙語英文 Shadowing 教練。請分析以下 YouTube 影片《${title}》（主題：${topic}）的英文逐字稿，協助 B2 學習者吸收道地母語表達。

逐字稿 JSON：
${JSON.stringify(compact)}

請嚴格回傳一個 JSON 物件：
{
  "summary_zh": "2句繁體中文簡介",
  "why_authentic": "1句繁體中文說明最值得模仿的口語亮點",
  "lines": [{"seq":0,"text_zh":"自然流暢繁體中文翻譯","phonetic_tip":"連音弱讀重音提示(25字內)","is_key_sentence":1}],
  "chunks": [{"line_seq":0,"phrase":"原句中的道地片語(英文)","meaning_zh":"繁體中文語意","chinglish_contrast":"台灣常見直譯英文","register_tag":"Casual/Business/Neutral","connected_speech":"連音念法提示","example_en":"新自然例句","example_zh":"例句翻譯"}],
  "gist_questions": [{"question":"繁體中文盲聽大意題","options":["A","B","C"],"answer_index":0,"explanation":"簡短解析"}],
  "output_prompt": {"scenario_zh":"繁體中文生活情境題","target_chunks":["phrase1","phrase2"],"sample_native_answer":"2句母語者示範回答"}
}
規則：lines 覆蓋 0 到 ${rawLines.length - 1}；chunks 挑 5~7 個高頻道地語塊；gist_questions 出 2 題。`;

    const ai = await geminiGenerateJson(apiKey, prompt);
    if (!ai || !Array.isArray(ai.lines)) return fallbackAnalyze(title, topic, rawLines);

    const aiMap = Object.fromEntries(ai.lines.map((x) => [Number(x.seq), x]));
    const lines = rawLines.map((l, idx) => {
      const m = aiMap[idx] || {};
      return {
        seq: idx,
        start_sec: l.start_sec,
        end_sec: l.end_sec,
        text_en: l.text_en,
        text_zh: m.text_zh || "",
        phonetic_tip: m.phonetic_tip || "",
        is_key_sentence: m.is_key_sentence ? 1 : 0,
      };
    });

    const chunks = (ai.chunks || []).slice(0, 8).filter((c) => c.phrase).map((c) => {
      const lseq = Math.max(0, Math.min(rawLines.length - 1, Number(c.line_seq) || 0));
      return {
        line_seq: lseq,
        phrase: String(c.phrase).trim(),
        meaning_zh: String(c.meaning_zh || "").trim(),
        chinglish_contrast: String(c.chinglish_contrast || "").trim(),
        register_tag: c.register_tag || "Casual",
        connected_speech: c.connected_speech || "",
        example_en: c.example_en || rawLines[lseq].text_en,
        example_zh: c.example_zh || "",
        start_sec: rawLines[lseq].start_sec,
        end_sec: rawLines[lseq].end_sec,
      };
    });

    return {
      summary_zh: ai.summary_zh || "",
      why_authentic: ai.why_authentic || "",
      lines,
      chunks,
      gist_questions: ai.gist_questions || [],
      output_prompt: ai.output_prompt || {},
      analyzed_by: "gemini",
    };
  }

  async function evaluateOutputLocalOrGemini(apiKey, userSentence, targetPhrases, scenarioZh) {
    const sentence = (userSentence || "").trim();
    if (!sentence) {
      return {
        naturalness_score: 0,
        used_targets: [],
        feedback_zh: "請先輸入或口說你的英文句子！",
        native_rewrite: "",
        why_better_zh: "",
        powered_by: "local",
      };
    }

    if (apiKey) {
      const prompt = `你是專精道地美式/英式口語的台灣英文口說教練。
情境：${scenarioZh}
建議使用的目標語塊：${JSON.stringify(targetPhrases)}
學習者的輸出句子："${sentence}"

請嚴格回傳 JSON：
{
  "naturalness_score": 85,
  "used_targets": ["實際有用到的語塊"],
  "feedback_zh": "繁體中文鼓勵與文法/語氣微調建議（2句內）",
  "native_rewrite": "母語者在同樣情境下更道地自然的改寫版本",
  "why_better_zh": "繁體中文點出改寫版哪裡更道地（1-2句）"
}`;
      const ai = await geminiGenerateJson(apiKey, prompt);
      if (ai && ai.native_rewrite) {
        ai.powered_by = "gemini";
        return ai;
      }
    }

    const lower = sentence.toLowerCase();
    const used = [];
    (targetPhrases || []).forEach((p) => {
      const clean = p.toLowerCase().replace(/\s*\+\s*v-ing/i, "").trim();
      if (!clean) return;
      if (lower.includes(clean)) used.push(p);
      else {
        const words = clean.split(/[^a-z]+/).filter((w) => w.length > 2);
        if (words.length && words.slice(0, 2).every((w) => lower.includes(w.slice(0, 4)))) used.push(p);
      }
    });

    const wordsCount = sentence.split(/\s+/).length;
    let score = 66 + Math.min(24, used.length * 14) + (wordsCount >= 8 ? 6 : 0);
    if (/(honestly|actually|to be honest|basically|at the end of the day)/.test(lower)) score += 4;
    score = Math.min(98, score);

    const feedback_zh = used.length
      ? `很棒！你成功自然套用了目標道地語塊（${used.join("、")}），代表你已經跨入「主動輸出」階段！`
      : `意思表達清楚！下一步試著把「${(targetPhrases || []).slice(0, 2).join(" / ") || "本課語塊"}」放進句子裡，口語道地感會瞬間升級。`;

    const firstTarget = (targetPhrases && targetPhrases[0]) || "make sense";
    const native_rewrite = used.length
      ? /^(honestly|actually|personally)/i.test(sentence)
        ? sentence
        : `Honestly, ${sentence.charAt(0).toLowerCase() + sentence.slice(1)}`
      : `Honestly, when I think about it, trying to ${firstTarget.replace(/\s*\+\s*v-ing/i, "")} really changed how I see things.`;

    return {
      naturalness_score: score,
      used_targets: used,
      feedback_zh,
      native_rewrite,
      why_better_zh: "加上母語者常用起手式（Honestly, / Actually,）並直接鑲嵌目標語塊，聽起來會自然許多。（於設定填入 Gemini API Key 可解鎖逐字 AI 精細改寫！）",
      powered_by: "local",
    };
  }

  // ---------- Unified Client-Side Service Layer ----------

  function logActivity(db, lessonId, topic, activityType, score, durationSec, notes = "") {
    db.practiceLogs.push({
      id: Date.now() + Math.random(),
      lesson_id: lessonId,
      topic: topic || "daily",
      activity_type: activityType,
      score: Number(score) || 0,
      duration_sec: Number(durationSec) || 30,
      notes,
      date_str: todayDateStr(0),
      created_at: nowIso(),
    });
  }

  window.ShadowEngine = {
    getModules() {
      const db = loadDB();
      return (window.SHADOWFLOW_MODULES || []).map((m) => ({
        ...m,
        count: m.id === "high_freq"
          ? (window.SHADOWFLOW_HIGH_FREQ || []).length
          : db.lessons.filter((l) => l.module === m.id).length,
      }));
    },

    getTopics() {
      return window.SHADOWFLOW_TOPICS || [];
    },

    getFilterFacets(moduleId) {
      const db = loadDB();
      const subset = !moduleId || moduleId === "all"
        ? db.lessons
        : db.lessons.filter((l) => l.module === moduleId);
      const creatorCounts = {};
      const tagCounts = {};
      subset.forEach((l) => {
        const c = l.creator || l.channel || "YouTube";
        creatorCounts[c] = (creatorCounts[c] || 0) + 1;
        (l.tags || []).forEach((t) => {
          tagCounts[t] = (tagCounts[t] || 0) + 1;
        });
      });
      return {
        creators: Object.entries(creatorCounts).map(([name, count]) => ({ name, count })),
        tags: Object.entries(tagCounts).map(([name, count]) => ({ name, count })),
      };
    },

    getHighFreqExpressions(category = "all", query = "") {
      const db = loadDB();
      const saved = new Set(db.savedHighFreqIds || []);
      const all = window.SHADOWFLOW_HIGH_FREQ || [];
      const categories = Array.from(new Set(all.map((x) => x.category)));
      const q = (query || "").trim().toLowerCase();
      const items = all
        .filter((x) => category === "all" || x.category === category)
        .filter((x) => !q || x.phrase.toLowerCase().includes(q) || x.meaning_zh.includes(q) || x.example.toLowerCase().includes(q))
        .map((x) => ({ ...x, in_srs: saved.has(x.id) }));
      return { categories, items, total: all.length };
    },

    toggleHighFreqSrs(exprId) {
      const db = loadDB();
      const expr = (window.SHADOWFLOW_HIGH_FREQ || []).find((x) => x.id === exprId);
      if (!expr) throw new Error("找不到表達項目");
      if (!Array.isArray(db.savedHighFreqIds)) db.savedHighFreqIds = [];

      const idx = db.savedHighFreqIds.indexOf(exprId);
      if (idx !== -1) {
        db.savedHighFreqIds.splice(idx, 1);
        db.srsCards = db.srsCards.filter((c) => c.hf_id !== exprId);
        saveDB(db);
        return { in_srs: false };
      }
      db.savedHighFreqIds.push(exprId);
      db.srsCards.push({
        id: db.nextIds.card++,
        chunk_id: null,
        hf_id: exprId,
        lesson_id: 0,
        youtube_id: "",
        phrase: expr.phrase,
        meaning_zh: expr.meaning_zh,
        chinglish_contrast: expr.chinglish || "",
        context_sentence: expr.example,
        connected_speech: expr.tip || "",
        start_sec: 0,
        end_sec: 0,
        topic: expr.topic || "daily",
        ease_factor: 2.5,
        interval_days: 0,
        repetitions: 0,
        output_passed: 0,
        due_at: nowIso(),
        last_reviewed_at: null,
      });
      saveDB(db);
      return { in_srs: true };
    },

    getToday(preferredModule = "vlog_basic") {
      const db = loadDB();
      const topics = this.getTopics();
      const cutoff = Date.now() - 14 * 86400 * 1000;
      const topicCounts = Object.fromEntries(topics.map((t) => [t.id, 0]));
      db.practiceLogs.forEach((l) => {
        if (new Date(l.created_at).getTime() >= cutoff && topicCounts[l.topic] !== undefined) {
          topicCounts[l.topic]++;
        }
      });

      const pool = db.lessons.filter((l) => !preferredModule || preferredModule === "all" || l.module === preferredModule);
      const candidates = pool.length ? pool : db.lessons;
      const sorted = [...candidates].sort((a, b) => {
        const pa = a.mastery_status === "mastered" ? 2 : a.stage_completed >= 3 ? 1 : 0;
        const pb = b.mastery_status === "mastered" ? 2 : b.stage_completed >= 3 ? 1 : 0;
        return pa - pb || (topicCounts[a.topic] || 0) - (topicCounts[b.topic] || 0) || a.stage_completed - b.stage_completed || a.id - b.id;
      });

      const pick = sorted[0] ? { ...sorted[0], preview_chunks: (sorted[0].chunks || []).slice(0, 3) } : null;
      const now = Date.now();
      const dueCount = db.srsCards.filter((c) => new Date(c.due_at).getTime() <= now).length;
      const todayStr = todayDateStr(0);
      const todaySec = db.practiceLogs
        .filter((l) => l.date_str === todayStr)
        .reduce((acc, l) => acc + (l.duration_sec || 0), 0);

      return {
        daily_pick: pick,
        due_srs_count: dueCount,
        total_srs_count: db.srsCards.length,
        today_minutes: Math.round((todaySec / 60) * 10) / 10,
        daily_goal_minutes: db.settings.daily_goal_minutes || 10,
        streak_days: computeStreak(db.practiceLogs),
        topics,
        has_gemini_key: Boolean(db.settings.gemini_api_key),
      };
    },

    listLessons(opts = {}) {
      const db = loadDB();
      // Support legacy positional call or new options object
      const f = typeof opts === "string" ? { topic: opts } : (opts || {});
      return db.lessons
        .filter((l) => (!f.module || f.module === "all" || l.module === f.module))
        .filter((l) => (!f.creator || f.creator === "all" || (l.creator || l.channel) === f.creator))
        .filter((l) => (!f.tag || f.tag === "all" || (l.tags || []).includes(f.tag)))
        .filter((l) => (!f.topic || f.topic === "all" || l.topic === f.topic))
        .filter((l) => (!f.stars || Number(f.stars) === 0 || Number(l.stars) === Number(f.stars)))
        .filter((l) => (!f.mastery || f.mastery === "all" || l.mastery_status === f.mastery))
        .sort((a, b) => a.is_curated - b.is_curated || a.stars - b.stars || b.id - a.id)
        .map((l) => ({
          ...l,
          chunk_count: (l.chunks || []).length,
          line_count: (l.lines || []).length,
        }));
    },

    getLesson(lessonId) {
      const db = loadDB();
      return db.lessons.find((l) => l.id === Number(lessonId)) || null;
    },

    async importLesson({ url, topic, module, format, stars, customTags, transcriptText, startSec, customTitle }) {
      const videoId = extractYoutubeId(url);
      if (!videoId) throw new Error("無法辨識 YouTube 網址或影片 ID，請確認連結格式。");

      const parsedLines = parseTranscriptText(transcriptText, startSec);
      if (!parsedLines.length) {
        throw new Error("請貼上 YouTube 影片的英文字幕或逐字稿（在 YouTube 影片下方點「顯示逐字稿」即可一鍵全選複製！）。");
      }

      const meta = await fetchYoutubeOembed(videoId);
      const title = (customTitle || "").trim() || meta.title;
      const db = loadDB();
      const analysis = await analyzeWithGeminiOrFallback(db.settings.gemini_api_key, title, topic, parsedLines);

      const lid = db.nextIds.lesson++;
      const lines = analysis.lines.map((ln) => ({
        id: db.nextIds.line++,
        lesson_id: lid,
        ...ln,
        best_score: 0,
        practice_count: 0,
      }));
      const chunks = (analysis.chunks || []).map((ch) => ({
        id: db.nextIds.chunk++,
        lesson_id: lid,
        ...ch,
        in_srs: 0,
      }));

      const actualStart = lines[0].start_sec;
      const actualEnd = lines[lines.length - 1].end_sec;
      const chosenModule = module || (format === "ted" ? "ielts_ted" : "vlog_basic");
      const parsedTags = (customTags || "").split(/[,，、\s]+/).map((s) => s.trim()).filter(Boolean);
      const lesson = {
        id: lid,
        youtube_id: videoId,
        title,
        channel: meta.channel,
        creator: meta.channel,
        topic: topic || "daily",
        module: chosenModule,
        format: chosenModule.startsWith("vlog") ? "vlog" : "ted",
        stars: Number(stars) || 2,
        subtopic: parsedTags[0] || "自訂匯入",
        tags: parsedTags.length ? parsedTags : ["自訂匯入"],
        difficulty: db.settings.target_level || "B2",
        duration_sec: Math.max(15, Math.round(actualEnd - actualStart)),
        start_sec: actualStart,
        end_sec: actualEnd,
        summary_zh: analysis.summary_zh,
        why_authentic: analysis.why_authentic,
        gist_questions: analysis.gist_questions,
        output_prompt: analysis.output_prompt,
        is_curated: 0,
        stage_completed: 0,
        best_shadow_score: 0,
        mastery_status: "new",
        last_practiced_at: null,
        lines,
        chunks,
      };
      db.lessons.push(lesson);
      saveDB(db);
      return { ...lesson, analyzed_by: analysis.analyzed_by };
    },

    updateStage(lessonId, stage, score = 100) {
      const db = loadDB();
      const l = db.lessons.find((x) => x.id === Number(lessonId));
      if (!l) return null;
      l.stage_completed = Math.max(l.stage_completed, Math.min(4, stage));
      l.best_shadow_score = Math.max(l.best_shadow_score, Number(score) || 0);
      l.mastery_status = l.stage_completed >= 4 ? "mastered" : l.stage_completed >= 3 ? "practiced" : l.stage_completed >= 1 ? "exposed" : "new";
      l.last_practiced_at = nowIso();
      logActivity(db, l.id, l.topic, `stage_${stage}`, score, 90);
      saveDB(db);
      return l;
    },

    checkShadowing(lessonId, lineId, spokenText) {
      const db = loadDB();
      const l = db.lessons.find((x) => x.id === Number(lessonId));
      const ln = l?.lines.find((x) => x.id === Number(lineId));
      if (!l || !ln) throw new Error("找不到該字幕句");

      const res = computeShadowingDiff(ln.text_en, spokenText);
      ln.best_score = Math.max(ln.best_score || 0, res.score);
      ln.practice_count = (ln.practice_count || 0) + 1;
      l.best_shadow_score = Math.max(l.best_shadow_score || 0, res.score);
      l.stage_completed = Math.max(l.stage_completed || 0, 3);
      if (l.mastery_status !== "mastered") l.mastery_status = "practiced";
      l.last_practiced_at = nowIso();
      logActivity(db, l.id, l.topic, "shadowing", res.score, 35);
      saveDB(db);
      return { ...res, line_best_score: ln.best_score };
    },

    toggleChunkSrs(lessonId, chunkId) {
      const db = loadDB();
      const l = db.lessons.find((x) => x.id === Number(lessonId));
      const ch = l?.chunks.find((x) => x.id === Number(chunkId));
      if (!l || !ch) throw new Error("找不到語塊");

      if (ch.in_srs) {
        ch.in_srs = 0;
        db.srsCards = db.srsCards.filter((c) => c.chunk_id !== ch.id);
      } else {
        ch.in_srs = 1;
        const refLine = l.lines.find((x) => x.seq === ch.line_seq);
        db.srsCards.push({
          id: db.nextIds.card++,
          chunk_id: ch.id,
          lesson_id: l.id,
          youtube_id: l.youtube_id,
          phrase: ch.phrase,
          meaning_zh: ch.meaning_zh,
          chinglish_contrast: ch.chinglish_contrast || "",
          context_sentence: refLine?.text_en || ch.example_en || ch.phrase,
          connected_speech: ch.connected_speech || "",
          start_sec: ch.start_sec,
          end_sec: ch.end_sec,
          topic: l.topic,
          ease_factor: 2.5,
          interval_days: 0,
          repetitions: 0,
          output_passed: 0,
          due_at: nowIso(),
          last_reviewed_at: null,
        });
      }
      saveDB(db);
      return { chunk_id: ch.id, in_srs: Boolean(ch.in_srs) };
    },

    addCustomChunk({ lessonId, lineSeq, phrase, meaningZh, chinglishContrast, contextSentence, startSec, endSec }) {
      const db = loadDB();
      const l = db.lessons.find((x) => x.id === Number(lessonId));
      if (!l) throw new Error("找不到課程");
      const cid = db.nextIds.chunk++;
      const ch = {
        id: cid,
        lesson_id: l.id,
        line_seq: lineSeq || 0,
        phrase: phrase.trim(),
        meaning_zh: meaningZh.trim() || "自訂收藏道地表達",
        chinglish_contrast: (chinglishContrast || "").trim(),
        register_tag: "Custom",
        connected_speech: "",
        example_en: contextSentence || "",
        example_zh: "",
        start_sec: startSec || l.start_sec,
        end_sec: endSec || l.end_sec,
        in_srs: 1,
      };
      l.chunks.push(ch);
      db.srsCards.push({
        id: db.nextIds.card++,
        chunk_id: cid,
        lesson_id: l.id,
        youtube_id: l.youtube_id,
        phrase: ch.phrase,
        meaning_zh: ch.meaning_zh,
        chinglish_contrast: ch.chinglish_contrast,
        context_sentence: ch.example_en || ch.phrase,
        connected_speech: "",
        start_sec: ch.start_sec,
        end_sec: ch.end_sec,
        topic: l.topic,
        ease_factor: 2.5,
        interval_days: 0,
        repetitions: 0,
        output_passed: 0,
        due_at: nowIso(),
        last_reviewed_at: null,
      });
      saveDB(db);
      return ch;
    },

    getDueSrs() {
      const db = loadDB();
      const now = Date.now();
      const mapCard = (c) => ({ ...c, mastery_level: classifyChunkMastery(c.repetitions, c.output_passed) });
      const all = [...db.srsCards].sort((a, b) => new Date(a.due_at) - new Date(b.due_at)).map(mapCard);
      const due = all.filter((c) => new Date(c.due_at).getTime() <= now);
      return { due, all, due_count: due.length, total_count: all.length };
    },

    /**
     * Unified Practice Pool for "口說實戰" — covers EVERY expression across all 27+ lessons
     * AND all 36 high-frequency expressions (~140+ items total), seamlessly synced with SM-2!
     */
    getPracticePool({ scope = "all", topic = "all" } = {}) {
      const db = loadDB();
      const now = Date.now();
      const srsByKey = {};
      db.srsCards.forEach((c) => {
        srsByKey[c.phrase.toLowerCase().trim()] = c;
      });

      const items = [];
      const seen = new Set();

      // 1. All chunks from all lessons (curated + user imported)
      db.lessons.forEach((l) => {
        const lineMap = Object.fromEntries((l.lines || []).map((ln) => [ln.seq, ln]));
        (l.chunks || []).forEach((ch) => {
          const key = (ch.phrase || "").toLowerCase().trim();
          if (!key || seen.has(key)) return;
          seen.add(key);
          const refLine = lineMap[ch.line_seq];
          const srs = srsByKey[key] || null;
          items.push({
            key,
            card_id: srs ? srs.id : null,
            chunk_id: ch.id,
            hf_id: null,
            lesson_id: l.id,
            youtube_id: l.youtube_id,
            source_label: l.creator || l.channel || "Vlog",
            phrase: ch.phrase,
            meaning_zh: ch.meaning_zh,
            chinglish_contrast: ch.chinglish_contrast || "",
            context_sentence: refLine?.text_en || ch.example_en || ch.phrase,
            connected_speech: ch.connected_speech || "",
            example_en: ch.example_en || refLine?.text_en || "",
            example_zh: ch.example_zh || "",
            start_sec: ch.start_sec || l.start_sec || 0,
            end_sec: ch.end_sec || l.end_sec || 0,
            topic: l.topic || "daily",
            in_srs: Boolean(srs),
            is_due: srs ? new Date(srs.due_at).getTime() <= now : false,
            is_weak: srs ? (srs.repetitions === 0 && srs.last_reviewed_at !== null) : false,
            repetitions: srs ? srs.repetitions : 0,
            interval_days: srs ? srs.interval_days : 0,
            mastery_level: srs ? classifyChunkMastery(srs.repetitions, srs.output_passed) : "new",
          });
        });
      });

      // 2. All 36 High-Frequency Spoken Expressions
      (window.SHADOWFLOW_HIGH_FREQ || []).forEach((hf) => {
        const key = (hf.phrase || "").toLowerCase().trim();
        if (!key || seen.has(key)) return;
        seen.add(key);
        const srs = srsByKey[key] || null;
        items.push({
          key,
          card_id: srs ? srs.id : null,
          chunk_id: null,
          hf_id: hf.id,
          lesson_id: 0,
          youtube_id: "",
          source_label: hf.category,
          phrase: hf.phrase,
          meaning_zh: hf.meaning_zh,
          chinglish_contrast: hf.chinglish || "",
          context_sentence: hf.example,
          connected_speech: hf.tip || "",
          example_en: hf.example,
          example_zh: hf.example_zh || "",
          start_sec: 0,
          end_sec: 0,
          topic: hf.topic || "daily",
          in_srs: Boolean(srs),
          is_due: srs ? new Date(srs.due_at).getTime() <= now : false,
          is_weak: srs ? (srs.repetitions === 0 && srs.last_reviewed_at !== null) : false,
          repetitions: srs ? srs.repetitions : 0,
          interval_days: srs ? srs.interval_days : 0,
          mastery_level: srs ? classifyChunkMastery(srs.repetitions, srs.output_passed) : "new",
        });
      });

      const byTopic = items.filter((x) => topic === "all" || x.topic === topic);
      const dueList = byTopic.filter((x) => x.is_due || x.is_weak);
      const savedList = byTopic.filter((x) => x.in_srs);

      let pool = byTopic;
      if (scope === "due") pool = dueList;
      else if (scope === "saved") pool = savedList;

      return {
        pool,
        total_all: items.length,
        topic_count: byTopic.length,
        due_count: dueList.length,
        saved_count: savedList.length,
      };
    },

    /**
     * Record a practice attempt for ANY item in the full catalog.
     * Automatically enrolls & schedules it in SM-2 silently behind the scenes!
     */
    recordPracticeAttempt(item, quality, passed = false) {
      const db = loadDB();
      const key = (item.phrase || "").toLowerCase().trim();
      let card = db.srsCards.find((c) => c.phrase.toLowerCase().trim() === key);

      if (!card) {
        card = {
          id: db.nextIds.card++,
          chunk_id: item.chunk_id || null,
          hf_id: item.hf_id || null,
          lesson_id: item.lesson_id || 0,
          youtube_id: item.youtube_id || "",
          phrase: item.phrase,
          meaning_zh: item.meaning_zh,
          chinglish_contrast: item.chinglish_contrast || "",
          context_sentence: item.context_sentence || item.phrase,
          connected_speech: item.connected_speech || "",
          start_sec: item.start_sec || 0,
          end_sec: item.end_sec || 0,
          topic: item.topic || "daily",
          ease_factor: 2.5,
          interval_days: 0,
          repetitions: 0,
          output_passed: 0,
          due_at: nowIso(),
          last_reviewed_at: null,
        };
        db.srsCards.push(card);
        if (item.hf_id && Array.isArray(db.savedHighFreqIds) && !db.savedHighFreqIds.includes(item.hf_id)) {
          db.savedHighFreqIds.push(item.hf_id);
        }
      }

      const next = computeSM2(quality, card.ease_factor, card.interval_days, card.repetitions);
      card.ease_factor = next.ease_factor;
      card.interval_days = next.interval_days;
      card.repetitions = next.repetitions;
      card.due_at = next.due_at;
      card.last_reviewed_at = nowIso();
      if (passed) card.output_passed = (card.output_passed || 0) + 1;

      logActivity(db, card.lesson_id || null, card.topic, "speaking_drill", quality * 25, 30);
      saveDB(db);

      return {
        card_id: card.id,
        interval_days: card.interval_days,
        repetitions: card.repetitions,
        mastery_level: classifyChunkMastery(card.repetitions, card.output_passed),
      };
    },

    checkSpokenAnswer(expectedPhrase, spokenText) {
      const cleanExpected = String(expectedPhrase || "")
        .replace(/\s*\+\s*v-ing/gi, "")
        .replace(/\.\.\./g, "")
        .trim();
      const diff = computeShadowingDiff(cleanExpected, spokenText || "");
      const norm = (s) => s.toLowerCase().replace(/[^a-z0-9'\s]/g, " ").replace(/\s+/g, " ").trim();
      const expN = norm(cleanExpected);
      const spkN = norm(spokenText || "");
      const exactSub = Boolean(expN && spkN.includes(expN));
      const score = exactSub ? 100 : diff.score;
      return {
        passed: exactSub || score >= 72,
        score,
        tokens: diff.tokens,
        cleanExpected,
      };
    },

    reviewSrsCard(cardId, quality, outputPassed = false) {
      const db = loadDB();
      const card = db.srsCards.find((c) => c.id === Number(cardId));
      if (!card) throw new Error("找不到複習卡");
      const next = computeSM2(quality, card.ease_factor, card.interval_days, card.repetitions);
      card.ease_factor = next.ease_factor;
      card.interval_days = next.interval_days;
      card.repetitions = next.repetitions;
      card.due_at = next.due_at;
      card.last_reviewed_at = nowIso();
      if (outputPassed) card.output_passed = (card.output_passed || 0) + 1;
      logActivity(db, card.lesson_id, card.topic, "srs_review", quality * 25, 30);
      saveDB(db);
      return {
        card_id: card.id,
        interval_days: card.interval_days,
        repetitions: card.repetitions,
        mastery_level: classifyChunkMastery(card.repetitions, card.output_passed),
      };
    },

    async evaluateOutput({ lessonId, cardId, userSentence, targetPhrases, scenarioZh }) {
      const db = loadDB();
      const res = await evaluateOutputLocalOrGemini(db.settings.gemini_api_key, userSentence, targetPhrases, scenarioZh);
      let topic = "daily";
      if (lessonId) {
        const l = db.lessons.find((x) => x.id === Number(lessonId));
        if (l) {
          topic = l.topic;
          if (res.naturalness_score >= 65) {
            l.stage_completed = 4;
            l.mastery_status = "mastered";
            l.last_practiced_at = nowIso();
          }
        }
      }
      if (cardId && res.naturalness_score >= 65) {
        const c = db.srsCards.find((x) => x.id === Number(cardId));
        if (c) c.output_passed = (c.output_passed || 0) + 1;
      }
      logActivity(db, lessonId || null, topic, "output_challenge", res.naturalness_score, 60, userSentence.slice(0, 160));
      saveDB(db);
      return res;
    },

    getStats() {
      const db = loadDB();
      const topics = this.getTopics().map((t) => {
        const ls = db.lessons.filter((l) => l.topic === t.id);
        const cs = db.srsCards.filter((c) => c.topic === t.id);
        const mins = db.practiceLogs.filter((p) => p.topic === t.id).reduce((a, b) => a + (b.duration_sec || 0), 0) / 60;
        const practiced = ls.filter((l) => l.stage_completed >= 3).length;
        const masteredL = ls.filter((l) => l.mastery_status === "mastered").length;
        const retainedC = cs.filter((c) => c.repetitions >= 2).length;
        const masteredC = cs.filter((c) => c.repetitions >= 3 && c.output_passed >= 1).length;
        const totalL = Math.max(1, ls.length);
        const absorption_pct = Math.min(
          100,
          Math.round(((practiced * 0.5 + masteredL * 0.5) / totalL) * 70 + Math.min(30, (retainedC + masteredC * 2) * 10))
        );
        return {
          ...t,
          lesson_count: ls.length,
          practiced_count: practiced,
          mastered_lessons: masteredL,
          srs_total: cs.length,
          retained_chunks: retainedC,
          mastered_chunks: masteredC,
          minutes_spent: Math.round(mins * 10) / 10,
          absorption_pct,
        };
      });

      const totalMin = Math.round((db.practiceLogs.reduce((a, b) => a + (b.duration_sec || 0), 0) / 60) * 10) / 10;
      return {
        streak_days: computeStreak(db.practiceLogs),
        total_minutes: totalMin,
        total_sessions: db.practiceLogs.length,
        chunks_practicing: db.srsCards.filter((c) => classifyChunkMastery(c.repetitions, c.output_passed) === "practicing").length,
        chunks_retained: db.srsCards.filter((c) => classifyChunkMastery(c.repetitions, c.output_passed) === "retained").length,
        chunks_mastered: db.srsCards.filter((c) => classifyChunkMastery(c.repetitions, c.output_passed) === "mastered").length,
        topics,
      };
    },

    getSettings() {
      const db = loadDB();
      const key = db.settings.gemini_api_key || "";
      return {
        has_gemini_key: Boolean(key),
        gemini_key_masked: key.length > 10 ? `${key.slice(0, 6)}...${key.slice(-4)}` : key ? "***" : "",
        daily_goal_minutes: db.settings.daily_goal_minutes || 10,
        target_level: db.settings.target_level || "B2",
      };
    },

    updateSettings({ gemini_api_key, daily_goal_minutes, clear_key }) {
      const db = loadDB();
      if (clear_key) db.settings.gemini_api_key = "";
      else if (gemini_api_key) db.settings.gemini_api_key = gemini_api_key.trim();
      if (daily_goal_minutes) db.settings.daily_goal_minutes = Math.max(5, Math.min(120, Number(daily_goal_minutes)));
      saveDB(db);
      return this.getSettings();
    },

    async generateScenarioDialogue(expr) {
      const db = loadDB();
      const apiKey = db.settings.gemini_api_key || "";
      if (!apiKey) return null;
      const prompt = `你是頂尖英文口語教練。請圍繞這句高頻母語表達「${expr.phrase}（${expr.meaning_zh}）」，設計一段超自然、道地的 4 回合真實美式對話（A 對方先開口 → B 你自然用出該表達 → A 追問延伸 → B 進一步回應）。
嚴格回傳 JSON：
{
  "dialogue": [
    {"role":"other","speaker":"對方","en":"...","zh":"..."},
    {"role":"you","speaker":"You 你","en":"...","zh":"..."},
    {"role":"other","speaker":"對方","en":"...","zh":"..."},
    {"role":"you","speaker":"You 你","en":"...","zh":"..."}
  ]
}`;
      return await geminiGenerateJson(apiKey, prompt);
    },

    exportBackupJson() {
      const db = loadDB();
      // Exclude API key from exported backup for safety
      const safe = { ...db, settings: { ...db.settings, gemini_api_key: "" } };
      return JSON.stringify(safe, null, 2);
    },

    importBackupJson(jsonText) {
      const parsed = JSON.parse(jsonText);
      if (!parsed || !Array.isArray(parsed.lessons) || !Array.isArray(parsed.srsCards)) {
        throw new Error("備份檔格式不正確");
      }
      const current = loadDB();
      parsed.settings = { ...parsed.settings, gemini_api_key: current.settings.gemini_api_key || "" };
      saveDB(parsed);
      return true;
    },
  };
})();
