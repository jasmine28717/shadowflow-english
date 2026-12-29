import json
import re
from typing import Any, Dict, List, Optional, Tuple
import httpx

try:
    from youtube_transcript_api import YouTubeTranscriptApi
except ImportError:
    YouTubeTranscriptApi = None


YOUTUBE_ID_RE = re.compile(
    r"(?:v=|youtu\.be/|youtube\.com/embed/|youtube\.com/shorts/)([A-Za-z0-9_-]{11})"
)


def extract_youtube_id(url_or_id: str) -> Optional[str]:
    s = (url_or_id or "").strip()
    if re.fullmatch(r"[A-Za-z0-9_-]{11}", s):
        return s
    m = YOUTUBE_ID_RE.search(s)
    return m.group(1) if m else None


async def fetch_youtube_oembed(video_id: str) -> Dict[str, str]:
    """Fetch video title and channel name via YouTube oEmbed (no API key needed)."""
    url = f"https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v={video_id}&format=json"
    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            resp = await client.get(url)
            if resp.status_code == 200:
                data = resp.json()
                return {
                    "title": data.get("title") or f"YouTube Lesson ({video_id})",
                    "channel": data.get("author_name") or "YouTube",
                }
    except Exception:
        pass
    return {"title": f"YouTube Lesson ({video_id})", "channel": "YouTube"}


def fetch_youtube_transcript_raw(
    video_id: str,
    start_sec: float = 0.0,
    end_sec: Optional[float] = None,
) -> List[Dict[str, Any]]:
    """
    Fetch English transcript lines using youtube-transcript-api (supports v1.x and v0.x).
    Groups short captions into natural shadowing sentences (4–12 sec chunks).
    """
    if YouTubeTranscriptApi is None:
        raise RuntimeError("youtube-transcript-api is not installed.")

    entries: List[Dict[str, Any]] = []
    # Support both v1.2+ instance API (.fetch) and legacy static API (.get_transcript)
    if hasattr(YouTubeTranscriptApi, "fetch"):
        api = YouTubeTranscriptApi()
        fetched = api.fetch(video_id, languages=["en", "en-US", "en-GB"])
        for snip in fetched:
            entries.append(
                {
                    "text": getattr(snip, "text", "").replace("\n", " ").strip(),
                    "start": float(getattr(snip, "start", 0.0)),
                    "duration": float(getattr(snip, "duration", 3.0)),
                }
            )
    else:
        raw = YouTubeTranscriptApi.get_transcript(video_id, languages=["en", "en-US", "en-GB"])
        for snip in raw:
            entries.append(
                {
                    "text": str(snip.get("text", "")).replace("\n", " ").strip(),
                    "start": float(snip.get("start", 0.0)),
                    "duration": float(snip.get("duration", 3.0)),
                }
            )

    # Filter to chosen time window (default first 150 sec if end_sec not set)
    effective_end = end_sec if (end_sec and end_sec > start_sec) else (start_sec + 150.0)
    filtered = [
        e for e in entries
        if e["text"] and not e["text"].startswith("[") and (e["start"] + e["duration"]) > start_sec and e["start"] < effective_end
    ]
    if not filtered:
        filtered = [e for e in entries if e["text"]][:24]

    # Merge tiny caption fragments into natural sentence-length shadowing units
    merged: List[Dict[str, Any]] = []
    buf_text: List[str] = []
    buf_start: Optional[float] = None
    buf_end: float = 0.0

    for item in filtered:
        t = re.sub(r"\s+", " ", item["text"]).strip()
        if not t:
            continue
        if buf_start is None:
            buf_start = item["start"]
        buf_text.append(t)
        buf_end = item["start"] + item["duration"]
        joined = " ".join(buf_text)
        ends_sentence = bool(re.search(r"[.!?][\"']?$", t))
        long_enough = (buf_end - buf_start) >= 5.5 or len(joined.split()) >= 14

        if ends_sentence or long_enough:
            merged.append(
                {
                    "start_sec": round(buf_start, 2),
                    "end_sec": round(buf_end, 2),
                    "text_en": joined,
                }
            )
            buf_text = []
            buf_start = None

    if buf_text and buf_start is not None:
        merged.append(
            {
                "start_sec": round(buf_start, 2),
                "end_sec": round(buf_end, 2),
                "text_en": " ".join(buf_text),
            }
        )

    return merged[:30]


# Built-in rule-based idiomatic & connected-speech detector (works with ZERO API key)
COMMON_IDIOMS = [
    ("figure out", "想清楚、搞懂", "understand / find the answer", "Casual", "fi-ger-out（r 連音到 out）"),
    ("turn out", "結果竟然是、最後證明", "the final result is", "Neutral", "tur-nout（n 連音到 out）"),
    ("end up", "最後落得、結果變成", "finally become", "Casual", "en-dup（d 連音到 up）"),
    ("kind of", "有點、某種程度上", "a little bit", "Casual", "kinda（口語弱讀連音）"),
    ("sort of", "有點像是", "a little like", "Casual", "sorta（口語弱讀連音）"),
    ("a lot of", "很多、大量", "many / much", "Neutral", "a lodda（t 閃音化＋of 弱讀）"),
    ("going to", "打算、將要", "will", "Casual", "gonna（日常口語必學弱讀）"),
    ("want to", "想要", "want to", "Casual", "wanna（t 省略連音）"),
    ("have to", "必須、不得不", "must", "Neutral", "hafta（v 清音化為 f）"),
    ("out of", "用光、出於、從…出來", "from / no more", "Neutral", "oudda（t 閃音＋of 弱讀）"),
    ("in terms of", "就…而言、在…方面", "about / regarding", "Business", "in term-zov（s 濁化連音）"),
    ("make sense", "合理、說得通", "be reasonable", "Neutral", "make sense（k 輕爆破）"),
    ("take for granted", "視為理所當然", "think it is normal", "Neutral", "take fer granted（for 弱讀 fer）"),
    ("on the other hand", "另一方面", "however / but", "Neutral", "on the-yother hand（元音間加滑音 y）"),
    ("at the end of the day", "說到底、歸根究柢", "finally / actually", "Casual", "at the-yend-ov the day"),
    ("pull off", "成功做到（難事）", "succeed in doing", "Casual", "pu-loff（l 連音到 off）"),
    ("catch up", "敘舊、趕上進度", "talk / follow", "Casual", "ca-chup（ch 連音到 up）"),
    ("come up with", "想出（點子/方案）", "think of an idea", "Business", "co-mup with（m 連音到 up）"),
    ("pay off", "得到回報、值得", "get good results", "Neutral", "pa-yoff（y 滑音連音）"),
    ("break down", "拆解分析；故障", "analyze / stop working", "Business", "break down（k 失去爆破）"),
    ("point out", "指出、點出", "say / mention", "Neutral", "poin-tout（t 連音到 out）"),
    ("work out", "順利解決；健身", "be okay / exercise", "Casual", "wor-kout（k 連音到 out）"),
    ("get rid of", "擺脫、除掉", "throw away / stop having", "Casual", "get ri-dov（d 連音到 of）"),
    ("in the long run", "從長遠來看", "in the future", "Business", "in the long run（ng 不完全爆破）"),
]


def fallback_analyze_transcript(
    title: str,
    topic: str,
    lines: List[Dict[str, Any]],
) -> Dict[str, Any]:
    """Rule-based lesson analyzer when no Gemini API key is configured."""
    enriched_lines = []
    chunks = []
    seen_phrases = set()

    for idx, line in enumerate(lines):
        text = line["text_en"]
        lower = text.lower()
        tips = []
        is_key = False

        if re.search(r"\b(going to|want to|kind of|sort of|a lot of|out of)\b", lower):
            tips.append("注意口語弱讀與連音（如 gonna / wanna / kinda / a lodda），不要逐字重讀。")
        if re.search(r"\b(to|for|of|and|the)\b", lower):
            if not tips:
                tips.append("功能詞（to/for/of/and）請弱讀帶過，重音放在實詞（名詞/動詞/形容詞）上。")

        for phrase, zh, chinglish, reg, speech in COMMON_IDIOMS:
            if phrase in lower and phrase not in seen_phrases:
                seen_phrases.add(phrase)
                is_key = True
                chunks.append(
                    {
                        "line_seq": idx,
                        "phrase": phrase,
                        "meaning_zh": zh,
                        "chinglish_contrast": chinglish,
                        "register_tag": reg,
                        "connected_speech": speech,
                        "example_en": text,
                        "example_zh": f"原片例句（{zh}）",
                        "start_sec": line["start_sec"],
                        "end_sec": line["end_sec"],
                    }
                )

        enriched_lines.append(
            {
                "seq": idx,
                "start_sec": line["start_sec"],
                "end_sec": line["end_sec"],
                "text_en": text,
                "text_zh": "（填入 Gemini API Key 後可自動生成逐句中文與深度解析，或直接點選道地語塊收藏）",
                "phonetic_tip": " ".join(tips),
                "is_key_sentence": 1 if is_key else 0,
            }
        )

    # If no built-in idiom hit, pick 3 representative lines as study highlights
    if not chunks and enriched_lines:
        for pick in enriched_lines[:3]:
            words = pick["text_en"].split()
            snippet = " ".join(words[: min(5, len(words))])
            chunks.append(
                {
                    "line_seq": pick["seq"],
                    "phrase": snippet,
                    "meaning_zh": "本片段重點跟讀語塊（可自由改寫與收藏）",
                    "chinglish_contrast": "逐字翻譯說法",
                    "register_tag": "Natural",
                    "connected_speech": "注意母語者的語調起伏與停頓節奏",
                    "example_en": pick["text_en"],
                    "example_zh": "原片真實語境例句",
                    "start_sec": pick["start_sec"],
                    "end_sec": pick["end_sec"],
                }
            )

    gist_questions = [
        {
            "question": f"盲聽完《{title}》這段精華後，你覺得講者的主要語氣與目的最接近哪一個？",
            "options": [
                "分享一個具體觀點、經驗或解釋某個現象",
                "純粹唸出新聞快訊或數字清單",
                "推銷特定商品的廣告腳本",
            ],
            "answer_index": 0,
            "explanation": "先抓講者立場與核心主軸，能大幅提升下一階段對道地語塊的記憶連結。",
        }
    ]

    output_prompt = {
        "scenario_zh": f"想像你正在跟外國朋友或同事聊「{title}」這個話題，試著用 1～2 句英文分享你的看法，並盡量帶入本課學到的道地表達。",
        "target_chunks": [c["phrase"] for c in chunks[:3]],
        "sample_native_answer": f"Honestly, when it comes to this topic, I think it really makes sense to look at the bigger picture.",
    }

    return {
        "summary_zh": f"從 YouTube 匯入的 {len(enriched_lines)} 句真實語料片段（主題：{topic}），已自動切分時間軸，可直接進行四階段 Shadowing 跟讀。",
        "why_authentic": "真實 YouTube 講者自然語速與即興轉折，適合訓練聽覺辨識與口語節奏。",
        "lines": enriched_lines,
        "chunks": chunks[:8],
        "gist_questions": gist_questions,
        "output_prompt": output_prompt,
    }


async def gemini_generate_json(api_key: str, prompt: str) -> Optional[Dict[str, Any]]:
    """Call Gemini 2.5 Flash REST API and parse strict JSON output."""
    url = (
        "https://generativelanguage.googleapis.com/v1beta/models/"
        f"gemini-2.5-flash:generateContent?key={api_key}"
    )
    payload = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {
            "temperature": 0.4,
            "responseMimeType": "application/json",
        },
    }
    try:
        async with httpx.AsyncClient(timeout=35.0) as client:
            resp = await client.post(url, json=payload)
            if resp.status_code != 200:
                return None
            data = resp.json()
            text = data["candidates"][0]["content"]["parts"][0]["text"]
            return json.loads(text)
    except Exception:
        return None


async def analyze_transcript_with_gemini(
    api_key: str,
    title: str,
    topic: str,
    lines: List[Dict[str, Any]],
) -> Dict[str, Any]:
    """Use Gemini to generate Traditional Chinese translations, connected speech tips, idiomatic chunks, gist quiz & output prompt."""
    if not api_key:
        return fallback_analyze_transcript(title, topic, lines)

    compact_lines = [
        {"seq": i, "start_sec": l["start_sec"], "end_sec": l["end_sec"], "text_en": l["text_en"]}
        for i, l in enumerate(lines)
    ]

    prompt = f"""你是頂尖的台灣雙語英文 Shadowing 教練。請分析以下 YouTube 影片《{title}》（主題：{topic}）的英文逐字稿，協助 B2 學習者學到最道地自然的母語表達。

逐字稿 JSON：
{json.dumps(compact_lines, ensure_ascii=False)}

請嚴格回傳一個 JSON 物件，欄位如下：
{{
  "summary_zh": "2句繁體中文簡介這段影片核心內容",
  "why_authentic": "1句繁體中文說明這段最值得模仿的道地口語亮點",
  "lines": [
    {{
      "seq": 0,
      "text_zh": "自然流暢的繁體中文翻譯",
      "phonetic_tip": "繁體中文簡短標註本句的連音、弱讀、停頓或重音（25字內）",
      "is_key_sentence": 1
    }}
  ],
  "chunks": [
    {{
      "line_seq": 0,
      "phrase": "原句中出現的道地片語/語塊（英文）",
      "meaning_zh": "繁體中文精準語意",
      "chinglish_contrast": "台灣人常見較生硬的直譯英文",
      "register_tag": "Casual / Business / Neutral / Storytelling",
      "connected_speech": "連音/弱讀念法提示（繁體中文）",
      "example_en": "一個新的自然生活例句（英文）",
      "example_zh": "該例句的繁體中文翻譯"
    }}
  ],
  "gist_questions": [
    {{
      "question": "繁體中文盲聽大意理解題（題目不要直接洩漏細節，考大意）",
      "options": ["選項A", "選項B", "選項C"],
      "answer_index": 0,
      "explanation": "簡短繁體中文解析"
    }}
  ],
  "output_prompt": {{
    "scenario_zh": "繁體中文情境題：請學習者用本課 2~3 個道地表達回答一個生活/職場相關問題",
    "target_chunks": ["phrase1", "phrase2"],
    "sample_native_answer": "一段 2~3 句自然道地的母語者示範回答（英文）"
  }}
}}

規則：
1. lines 陣列必須覆蓋所有 seq（0 到 {len(lines)-1}）。
2. chunks 挑選 5 到 7 個最值得學習的高頻道地語塊（phrasal verbs, idioms, discourse markers, natural collocations），不要挑冷門專有名詞。
3. gist_questions 產出 2 題。"""

    ai_result = await gemini_generate_json(api_key, prompt)
    if not ai_result or "lines" not in ai_result:
        return fallback_analyze_transcript(title, topic, lines)

    line_map = {int(item.get("seq", -1)): item for item in ai_result.get("lines", [])}
    enriched_lines = []
    for idx, line in enumerate(lines):
        ai_l = line_map.get(idx, {})
        enriched_lines.append(
            {
                "seq": idx,
                "start_sec": line["start_sec"],
                "end_sec": line["end_sec"],
                "text_en": line["text_en"],
                "text_zh": ai_l.get("text_zh", ""),
                "phonetic_tip": ai_l.get("phonetic_tip", ""),
                "is_key_sentence": 1 if ai_l.get("is_key_sentence") else 0,
            }
        )

    chunks = []
    for c in ai_result.get("chunks", [])[:8]:
        lseq = max(0, min(len(lines) - 1, int(c.get("line_seq", 0))))
        chunks.append(
            {
                "line_seq": lseq,
                "phrase": c.get("phrase", "").strip(),
                "meaning_zh": c.get("meaning_zh", "").strip(),
                "chinglish_contrast": c.get("chinglish_contrast", "").strip(),
                "register_tag": c.get("register_tag", "Casual"),
                "connected_speech": c.get("connected_speech", ""),
                "example_en": c.get("example_en", lines[lseq]["text_en"]),
                "example_zh": c.get("example_zh", ""),
                "start_sec": lines[lseq]["start_sec"],
                "end_sec": lines[lseq]["end_sec"],
            }
        )

    return {
        "summary_zh": ai_result.get("summary_zh", ""),
        "why_authentic": ai_result.get("why_authentic", ""),
        "lines": enriched_lines,
        "chunks": [c for c in chunks if c["phrase"]],
        "gist_questions": ai_result.get("gist_questions", []),
        "output_prompt": ai_result.get("output_prompt", {}),
    }


async def evaluate_output_sentence(
    api_key: str,
    user_sentence: str,
    target_phrases: List[str],
    scenario_zh: str,
) -> Dict[str, Any]:
    """
    Evaluate learner's active output sentence (typed or spoken).
    Uses Gemini if API key is set; otherwise runs smart local rubric check.
    """
    sentence = (user_sentence or "").strip()
    if not sentence:
        return {
            "naturalness_score": 0,
            "used_targets": [],
            "feedback_zh": "請先輸入或口說你的英文句子！",
            "native_rewrite": "",
            "why_better_zh": "",
            "powered_by": "local",
        }

    if api_key:
        prompt = f"""你是專精道地美式/英式口語的台灣英文口說教練。
情境：{scenario_zh}
建議使用的目標語塊：{json.dumps(target_phrases, ensure_ascii=False)}
學習者的輸出句子："{sentence}"

請嚴格回傳 JSON：
{{
  "naturalness_score": 85,
  "used_targets": ["實際有用到的語塊"],
  "feedback_zh": "繁體中文具體鼓勵與文法/語氣微調建議（2句內）",
  "native_rewrite": "如果母語者在同樣情境下會怎麼說（更道地自然的改寫版本）",
  "why_better_zh": "繁體中文點出改寫版哪裡更道地（1-2句）"
}}"""
        ai_res = await gemini_generate_json(api_key, prompt)
        if ai_res and "native_rewrite" in ai_res:
            ai_res["powered_by"] = "gemini"
            return ai_res

    # Smart local heuristic fallback (zero API key required)
    lower = sentence.lower()
    used = []
    for p in target_phrases:
        # Match either full phrase or core stem words
        p_clean = p.lower().strip()
        if p_clean in lower:
            used.append(p)
        else:
            words = [w for w in re.findall(r"[a-z]+", p_clean) if len(w) > 2]
            if words and all(w[:4] in lower for w in words[:2]):
                used.append(p)

    word_count = len(sentence.split())
    base = 65
    if used:
        base += min(25, len(used) * 15)
    if word_count >= 8:
        base += 6
    if any(m in lower for m in ["honestly", "actually", "to be honest", "basically", "at the end of the day"]):
        base += 4
    score = min(98, base)

    if used:
        fb = f"很棒！你成功自然帶入了目標語塊（{', '.join(used)}），代表你已從被動聽懂跨到主動輸出！"
    else:
        missing = ", ".join(target_phrases[:2]) if target_phrases else "本課語塊"
        fb = f"句子意思清楚！下一步試著把「{missing}」塞進這句話裡，肌肉記憶會深很多。"

    sample_target = target_phrases[0] if target_phrases else "make sense"
    rewrite = (
        f"Honestly, {sentence[0].lower() + sentence[1:]}"
        if not sentence.lower().startswith(("honestly", "actually", "personally"))
        else sentence
    )
    if not used and target_phrases:
        rewrite = f"Honestly, when I think about it, trying to {sample_target} really changed how I see things."

    return {
        "naturalness_score": score,
        "used_targets": used,
        "feedback_zh": fb,
        "native_rewrite": rewrite,
        "why_better_zh": "加上口語起手式（如 Honestly, / Actually,）並直接套用原片語塊，聽起來會更有母語者節奏。（於設定填入 Gemini API Key 可解鎖逐字 AI 精細改寫！）",
        "powered_by": "local",
    }
