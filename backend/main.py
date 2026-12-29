import json
import socket
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any, Dict, List, Optional

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from .db import get_conn, get_setting, init_db, rows_to_dicts, set_setting
from .jp_router import router as jp_router, seed_jp_starter_srs
from .seed_data import TOPICS, seed_curated_lessons
from .srs import classify_chunk_mastery, compute_shadowing_diff, compute_sm2
from .youtube_ai import (
    analyze_transcript_with_gemini,
    evaluate_output_sentence,
    extract_youtube_id,
    fetch_youtube_oembed,
    fetch_youtube_transcript_raw,
)

BASE_DIR = Path(__file__).resolve().parent.parent
FRONTEND_DIR = BASE_DIR / "frontend"

app = FastAPI(title="ShadowFlow Bilingual API (EN & JP)", version="2.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(jp_router)


@app.on_event("startup")
def on_startup() -> None:
    init_db()
    seed_curated_lessons()
    seed_jp_starter_srs()


# ---------- Request Models ----------

class ImportYoutubeReq(BaseModel):
    url: str
    topic: str = "daily"
    difficulty: str = "B2"
    start_sec: float = 0.0
    end_sec: Optional[float] = None
    custom_title: Optional[str] = None


class ShadowCheckReq(BaseModel):
    lesson_id: int
    line_id: int
    spoken_text: str


class StageUpdateReq(BaseModel):
    stage: int
    score: Optional[float] = None


class AddChunkReq(BaseModel):
    lesson_id: int
    line_seq: int = 0
    phrase: str
    meaning_zh: str = "自訂收藏道地表達"
    chinglish_contrast: str = ""
    context_sentence: str = ""
    start_sec: float = 0.0
    end_sec: float = 0.0


class SrsReviewReq(BaseModel):
    quality: int  # 1=Again, 2=Hard, 3=Good, 4=Easy
    output_passed: bool = False


class OutputEvalReq(BaseModel):
    lesson_id: Optional[int] = None
    card_id: Optional[int] = None
    user_sentence: str
    target_phrases: List[str] = []
    scenario_zh: str = ""


class SettingsUpdateReq(BaseModel):
    gemini_api_key: Optional[str] = None
    daily_goal_minutes: Optional[int] = None
    target_level: Optional[str] = None


# ---------- Helper Functions ----------

def get_lan_ip() -> str:
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except Exception:
        return "127.0.0.1"


def parse_lesson_row(row: Dict[str, Any]) -> Dict[str, Any]:
    row["gist_questions"] = json.loads(row.pop("gist_questions_json", "[]") or "[]")
    row["output_prompt"] = json.loads(row.pop("output_prompt_json", "{}") or "{}")
    return row


def compute_streak(conn) -> int:
    rows = conn.execute(
        "SELECT DISTINCT date(created_at, 'localtime') as d FROM practice_logs ORDER BY d DESC"
    ).fetchall()
    if not rows:
        return 0
    dates = {r["d"] for r in rows}
    today = datetime.now().date()
    streak = 0
    cursor = today if today.isoformat() in dates else (today - timedelta(days=1))
    while cursor.isoformat() in dates:
        streak += 1
        cursor -= timedelta(days=1)
    return streak


# ---------- API Endpoints ----------

@app.get("/api/health")
def health() -> Dict[str, Any]:
    return {
        "status": "ok",
        "lan_url": f"http://{get_lan_ip()}:8000",
        "has_gemini_key": bool(get_setting("gemini_api_key", "")),
    }


@app.get("/api/topics")
def get_topics() -> List[Dict[str, Any]]:
    return TOPICS


@app.get("/api/today")
def get_today_dashboard() -> Dict[str, Any]:
    """Daily balanced recommendation + due SRS count + streak & mastery overview."""
    conn = get_conn()
    try:
        lessons = [parse_lesson_row(r) for r in rows_to_dicts(conn.execute("SELECT * FROM lessons ORDER BY id ASC").fetchall())]

        # Count practice activity per topic over last 14 days for balanced recommendation
        topic_counts = {t["id"]: 0 for t in TOPICS}
        for r in conn.execute(
            "SELECT topic, COUNT(*) as c FROM practice_logs WHERE created_at >= datetime('now', '-14 days') GROUP BY topic"
        ).fetchall():
            if r["topic"] in topic_counts:
                topic_counts[r["topic"]] = r["c"]

        # Recommend least-practiced topic, preferring an unmastered lesson
        def rec_sort_key(l):
            mastered_penalty = 2 if l["mastery_status"] == "mastered" else (1 if l["stage_completed"] >= 3 else 0)
            return (mastered_penalty, topic_counts.get(l["topic"], 0), l["stage_completed"], l["id"])

        daily_pick = sorted(lessons, key=rec_sort_key)[0] if lessons else None
        if daily_pick:
            preview_chunks = rows_to_dicts(
                conn.execute("SELECT phrase, meaning_zh FROM chunks WHERE lesson_id = ? LIMIT 3", (daily_pick["id"],)).fetchall()
            )
            daily_pick["preview_chunks"] = preview_chunks

        due_srs = conn.execute("SELECT COUNT(*) FROM srs_cards WHERE due_at <= datetime('now')").fetchone()[0]
        total_srs = conn.execute("SELECT COUNT(*) FROM srs_cards").fetchone()[0]

        today_sec = conn.execute(
            "SELECT COALESCE(SUM(duration_sec), 0) FROM practice_logs WHERE date(created_at, 'localtime') = date('now', 'localtime')"
        ).fetchone()[0]

        streak = compute_streak(conn)
        goal_min = int(get_setting("daily_goal_minutes", "10") or 10)

        return {
            "daily_pick": daily_pick,
            "due_srs_count": due_srs,
            "total_srs_count": total_srs,
            "today_minutes": round(today_sec / 60.0, 1),
            "daily_goal_minutes": goal_min,
            "streak_days": streak,
            "topics": TOPICS,
            "has_gemini_key": bool(get_setting("gemini_api_key", "")),
            "lan_url": f"http://{get_lan_ip()}:8000",
        }
    finally:
        conn.close()


@app.get("/api/lessons")
def list_lessons(topic: Optional[str] = Query(default=None)) -> List[Dict[str, Any]]:
    conn = get_conn()
    try:
        if topic and topic != "all":
            rows = conn.execute("SELECT * FROM lessons WHERE topic = ? ORDER BY is_curated ASC, id DESC", (topic,)).fetchall()
        else:
            rows = conn.execute("SELECT * FROM lessons ORDER BY is_curated ASC, id DESC").fetchall()
        result = []
        for r in rows_to_dicts(rows):
            item = parse_lesson_row(r)
            item["chunk_count"] = conn.execute("SELECT COUNT(*) FROM chunks WHERE lesson_id = ?", (item["id"],)).fetchone()[0]
            item["line_count"] = conn.execute("SELECT COUNT(*) FROM transcript_lines WHERE lesson_id = ?", (item["id"],)).fetchone()[0]
            result.append(item)
        return result
    finally:
        conn.close()


@app.get("/api/lessons/{lesson_id}")
def get_lesson_detail(lesson_id: int) -> Dict[str, Any]:
    conn = get_conn()
    try:
        row = conn.execute("SELECT * FROM lessons WHERE id = ?", (lesson_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Lesson not found")
        lesson = parse_lesson_row(dict(row))
        lesson["lines"] = rows_to_dicts(
            conn.execute("SELECT * FROM transcript_lines WHERE lesson_id = ? ORDER BY seq ASC", (lesson_id,)).fetchall()
        )
        lesson["chunks"] = rows_to_dicts(
            conn.execute("SELECT * FROM chunks WHERE lesson_id = ? ORDER BY line_seq ASC, id ASC", (lesson_id,)).fetchall()
        )
        return lesson
    finally:
        conn.close()


@app.post("/api/lessons/import")
async def import_youtube_lesson(req: ImportYoutubeReq) -> Dict[str, Any]:
    video_id = extract_youtube_id(req.url)
    if not video_id:
        raise HTTPException(status_code=400, detail="無法辨識 YouTube 網址或影片 ID，請確認連結格式。")

    meta = await fetch_youtube_oembed(video_id)
    title = (req.custom_title or "").strip() or meta["title"]

    try:
        raw_lines = fetch_youtube_transcript_raw(video_id, start_sec=req.start_sec, end_sec=req.end_sec)
    except Exception as e:
        raise HTTPException(
            status_code=422,
            detail=f"無法自動擷取此影片的英文字幕（可能影片未開放 CC 字幕或網路受限）：{str(e)[:180]}",
        )

    if not raw_lines:
        raise HTTPException(status_code=422, detail="這段時間區間內找不到英文字幕，請調整起訖秒數或換一支有 CC 英文字幕的影片。")

    api_key = get_setting("gemini_api_key", "")
    analysis = await analyze_transcript_with_gemini(api_key, title, req.topic, raw_lines)

    actual_start = raw_lines[0]["start_sec"]
    actual_end = raw_lines[-1]["end_sec"]
    duration = max(15, int(round(actual_end - actual_start)))

    conn = get_conn()
    try:
        cur = conn.execute(
            """
            INSERT INTO lessons (
                youtube_id, title, channel, topic, difficulty,
                duration_sec, start_sec, end_sec, summary_zh, why_authentic,
                gist_questions_json, output_prompt_json, is_curated
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
            """,
            (
                video_id,
                title,
                meta["channel"],
                req.topic,
                req.difficulty,
                duration,
                actual_start,
                actual_end,
                analysis.get("summary_zh", ""),
                analysis.get("why_authentic", ""),
                json.dumps(analysis.get("gist_questions", []), ensure_ascii=False),
                json.dumps(analysis.get("output_prompt", {}), ensure_ascii=False),
            ),
        )
        lesson_id = cur.lastrowid

        for ln in analysis["lines"]:
            conn.execute(
                """
                INSERT INTO transcript_lines (
                    lesson_id, seq, start_sec, end_sec, text_en, text_zh, phonetic_tip, is_key_sentence
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    lesson_id,
                    ln["seq"],
                    ln["start_sec"],
                    ln["end_sec"],
                    ln["text_en"],
                    ln.get("text_zh", ""),
                    ln.get("phonetic_tip", ""),
                    ln.get("is_key_sentence", 0),
                ),
            )

        for ch in analysis.get("chunks", []):
            conn.execute(
                """
                INSERT INTO chunks (
                    lesson_id, line_seq, phrase, meaning_zh, chinglish_contrast,
                    register_tag, connected_speech, example_en, example_zh,
                    start_sec, end_sec, in_srs
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
                """,
                (
                    lesson_id,
                    ch["line_seq"],
                    ch["phrase"],
                    ch["meaning_zh"],
                    ch.get("chinglish_contrast", ""),
                    ch.get("register_tag", "Casual"),
                    ch.get("connected_speech", ""),
                    ch.get("example_en", ""),
                    ch.get("example_zh", ""),
                    ch.get("start_sec", actual_start),
                    ch.get("end_sec", actual_end),
                ),
            )
        conn.commit()
    finally:
        conn.close()

    detail = get_lesson_detail(lesson_id)
    detail["analyzed_by"] = "gemini" if api_key else "local_rules"
    return detail


@app.delete("/api/lessons/{lesson_id}")
def delete_lesson(lesson_id: int) -> Dict[str, Any]:
    conn = get_conn()
    try:
        conn.execute("DELETE FROM lessons WHERE id = ?", (lesson_id,))
        conn.commit()
        return {"deleted": True, "lesson_id": lesson_id}
    finally:
        conn.close()


@app.post("/api/lessons/{lesson_id}/stage")
def update_lesson_stage(lesson_id: int, req: StageUpdateReq) -> Dict[str, Any]:
    conn = get_conn()
    try:
        row = conn.execute("SELECT stage_completed, best_shadow_score, topic FROM lessons WHERE id = ?", (lesson_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Lesson not found")
        new_stage = max(row["stage_completed"], min(4, req.stage))
        new_score = max(row["best_shadow_score"], req.score or 0.0)
        mastery = (
            "mastered" if new_stage >= 4
            else ("practiced" if new_stage >= 3 else ("exposed" if new_stage >= 1 else "new"))
        )
        conn.execute(
            """
            UPDATE lessons
            SET stage_completed = ?, best_shadow_score = ?, mastery_status = ?, last_practiced_at = datetime('now')
            WHERE id = ?
            """,
            (new_stage, new_score, mastery, lesson_id),
        )
        conn.execute(
            "INSERT INTO practice_logs (lesson_id, topic, activity_type, score, duration_sec) VALUES (?, ?, ?, ?, ?)",
            (lesson_id, row["topic"], f"stage_{req.stage}", req.score or 100.0, 90),
        )
        conn.commit()
        return {"lesson_id": lesson_id, "stage_completed": new_stage, "mastery_status": mastery}
    finally:
        conn.close()


@app.post("/api/shadowing/check")
def check_shadowing(req: ShadowCheckReq) -> Dict[str, Any]:
    conn = get_conn()
    try:
        line = conn.execute(
            "SELECT tl.*, l.topic FROM transcript_lines tl JOIN lessons l ON l.id = tl.lesson_id WHERE tl.id = ? AND tl.lesson_id = ?",
            (req.line_id, req.lesson_id),
        ).fetchone()
        if not line:
            raise HTTPException(status_code=404, detail="Transcript line not found")

        result = compute_shadowing_diff(line["text_en"], req.spoken_text)
        best = max(float(line["best_score"]), result["score"])
        conn.execute(
            "UPDATE transcript_lines SET best_score = ?, practice_count = practice_count + 1 WHERE id = ?",
            (best, req.line_id),
        )
        conn.execute(
            "UPDATE lessons SET best_shadow_score = MAX(best_shadow_score, ?), stage_completed = MAX(stage_completed, 3), mastery_status = CASE WHEN mastery_status='mastered' THEN 'mastered' ELSE 'practiced' END, last_practiced_at = datetime('now') WHERE id = ?",
            (result["score"], req.lesson_id),
        )
        conn.execute(
            "INSERT INTO practice_logs (lesson_id, topic, activity_type, score, duration_sec) VALUES (?, ?, 'shadowing', ?, 35)",
            (req.lesson_id, line["topic"], result["score"]),
        )
        conn.commit()
        result["line_best_score"] = best
        return result
    finally:
        conn.close()


@app.post("/api/chunks/{chunk_id}/toggle-srs")
def toggle_chunk_srs(chunk_id: int) -> Dict[str, Any]:
    conn = get_conn()
    try:
        ch = conn.execute(
            """
            SELECT c.*, l.youtube_id, l.topic,
                   (SELECT text_en FROM transcript_lines tl WHERE tl.lesson_id = c.lesson_id AND tl.seq = c.line_seq LIMIT 1) AS ctx_line
            FROM chunks c
            JOIN lessons l ON l.id = c.lesson_id
            WHERE c.id = ?
            """,
            (chunk_id,),
        ).fetchone()
        if not ch:
            raise HTTPException(status_code=404, detail="Chunk not found")

        if ch["in_srs"]:
            conn.execute("UPDATE chunks SET in_srs = 0 WHERE id = ?", (chunk_id,))
            conn.execute("DELETE FROM srs_cards WHERE chunk_id = ?", (chunk_id,))
            in_srs = 0
        else:
            conn.execute("UPDATE chunks SET in_srs = 1 WHERE id = ?", (chunk_id,))
            conn.execute(
                """
                INSERT OR IGNORE INTO srs_cards (
                    chunk_id, lesson_id, youtube_id, phrase, meaning_zh,
                    chinglish_contrast, context_sentence, connected_speech,
                    start_sec, end_sec, topic, due_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
                """,
                (
                    chunk_id,
                    ch["lesson_id"],
                    ch["youtube_id"],
                    ch["phrase"],
                    ch["meaning_zh"],
                    ch["chinglish_contrast"],
                    ch["ctx_line"] or ch["example_en"],
                    ch["connected_speech"],
                    ch["start_sec"],
                    ch["end_sec"],
                    ch["topic"],
                ),
            )
            in_srs = 1
        conn.commit()
        return {"chunk_id": chunk_id, "in_srs": bool(in_srs)}
    finally:
        conn.close()


@app.post("/api/chunks/custom")
def add_custom_chunk(req: AddChunkReq) -> Dict[str, Any]:
    """Allow learners to save ANY custom phrase they spotted from a video straight into SRS."""
    conn = get_conn()
    try:
        lesson = conn.execute("SELECT youtube_id, topic FROM lessons WHERE id = ?", (req.lesson_id,)).fetchone()
        if not lesson:
            raise HTTPException(status_code=404, detail="Lesson not found")
        cur = conn.execute(
            """
            INSERT INTO chunks (
                lesson_id, line_seq, phrase, meaning_zh, chinglish_contrast,
                register_tag, connected_speech, example_en, example_zh,
                start_sec, end_sec, in_srs
            ) VALUES (?, ?, ?, ?, ?, 'Custom', '', ?, '', ?, ?, 1)
            """,
            (
                req.lesson_id,
                req.line_seq,
                req.phrase.strip(),
                req.meaning_zh.strip() or "自訂收藏語塊",
                req.chinglish_contrast.strip(),
                req.context_sentence.strip(),
                req.start_sec,
                req.end_sec,
            ),
        )
        chunk_id = cur.lastrowid
        conn.execute(
            """
            INSERT INTO srs_cards (
                chunk_id, lesson_id, youtube_id, phrase, meaning_zh,
                chinglish_contrast, context_sentence, connected_speech,
                start_sec, end_sec, topic, due_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, '', ?, ?, ?, datetime('now'))
            """,
            (
                chunk_id,
                req.lesson_id,
                lesson["youtube_id"],
                req.phrase.strip(),
                req.meaning_zh.strip() or "自訂收藏語塊",
                req.chinglish_contrast.strip(),
                req.context_sentence.strip(),
                req.start_sec,
                req.end_sec,
                lesson["topic"],
            ),
        )
        conn.commit()
        return {"chunk_id": chunk_id, "in_srs": True}
    finally:
        conn.close()


@app.get("/api/srs/due")
def get_due_srs_cards(include_all: bool = False) -> Dict[str, Any]:
    conn = get_conn()
    try:
        due_rows = rows_to_dicts(
            conn.execute("SELECT * FROM srs_cards WHERE due_at <= datetime('now') ORDER BY due_at ASC").fetchall()
        )
        all_rows = rows_to_dicts(conn.execute("SELECT * FROM srs_cards ORDER BY due_at ASC").fetchall())
        for c in due_rows + all_rows:
            c["mastery_level"] = classify_chunk_mastery(c["repetitions"], c["output_passed"])
        return {
            "due": due_rows,
            "all": all_rows if include_all else [],
            "due_count": len(due_rows),
            "total_count": len(all_rows),
        }
    finally:
        conn.close()


@app.post("/api/srs/{card_id}/review")
def review_srs_card(card_id: int, req: SrsReviewReq) -> Dict[str, Any]:
    conn = get_conn()
    try:
        card = conn.execute("SELECT * FROM srs_cards WHERE id = ?", (card_id,)).fetchone()
        if not card:
            raise HTTPException(status_code=404, detail="SRS card not found")

        new_ef, new_interval, new_reps, due_at = compute_sm2(
            req.quality, card["ease_factor"], card["interval_days"], card["repetitions"]
        )
        new_output = card["output_passed"] + (1 if req.output_passed else 0)
        conn.execute(
            """
            UPDATE srs_cards
            SET ease_factor = ?, interval_days = ?, repetitions = ?, output_passed = ?,
                due_at = ?, last_reviewed_at = datetime('now')
            WHERE id = ?
            """,
            (new_ef, new_interval, new_reps, new_output, due_at, card_id),
        )
        conn.execute(
            "INSERT INTO practice_logs (lesson_id, topic, activity_type, score, duration_sec) VALUES (?, ?, 'srs_review', ?, 30)",
            (card["lesson_id"], card["topic"], req.quality * 25.0),
        )
        conn.commit()
        return {
            "card_id": card_id,
            "interval_days": new_interval,
            "repetitions": new_reps,
            "due_at": due_at,
            "mastery_level": classify_chunk_mastery(new_reps, new_output),
        }
    finally:
        conn.close()


@app.post("/api/output/evaluate")
async def evaluate_output(req: OutputEvalReq) -> Dict[str, Any]:
    api_key = get_setting("gemini_api_key", "")
    result = await evaluate_output_sentence(
        api_key=api_key,
        user_sentence=req.user_sentence,
        target_phrases=req.target_phrases,
        scenario_zh=req.scenario_zh,
    )
    conn = get_conn()
    try:
        topic = "daily"
        if req.lesson_id:
            row = conn.execute("SELECT topic FROM lessons WHERE id = ?", (req.lesson_id,)).fetchone()
            if row:
                topic = row["topic"]
            if result.get("naturalness_score", 0) >= 65:
                conn.execute(
                    "UPDATE lessons SET stage_completed = 4, mastery_status = 'mastered', last_practiced_at = datetime('now') WHERE id = ?",
                    (req.lesson_id,),
                )
        if req.card_id and result.get("naturalness_score", 0) >= 65:
            conn.execute("UPDATE srs_cards SET output_passed = output_passed + 1 WHERE id = ?", (req.card_id,))
        conn.execute(
            "INSERT INTO practice_logs (lesson_id, topic, activity_type, score, duration_sec, notes) VALUES (?, ?, 'output_challenge', ?, 60, ?)",
            (req.lesson_id, topic, float(result.get("naturalness_score", 0)), req.user_sentence[:200]),
        )
        conn.commit()
    finally:
        conn.close()
    return result


@app.get("/api/stats")
def get_learning_stats() -> Dict[str, Any]:
    """Comprehensive mastery breakdown by topic (Exposed -> Practiced -> Retained -> Mastered)."""
    conn = get_conn()
    try:
        topic_stats = []
        for t in TOPICS:
            tid = t["id"]
            lessons = rows_to_dicts(conn.execute("SELECT mastery_status, stage_completed, best_shadow_score FROM lessons WHERE topic = ?", (tid,)).fetchall())
            cards = rows_to_dicts(conn.execute("SELECT repetitions, output_passed FROM srs_cards WHERE topic = ?", (tid,)).fetchall())
            logs_min = conn.execute("SELECT COALESCE(SUM(duration_sec), 0) FROM practice_logs WHERE topic = ?", (tid,)).fetchone()[0]

            exposed = sum(1 for l in lessons if l["stage_completed"] >= 1)
            practiced = sum(1 for l in lessons if l["stage_completed"] >= 3)
            mastered_lessons = sum(1 for l in lessons if l["mastery_status"] == "mastered")
            retained_chunks = sum(1 for c in cards if c["repetitions"] >= 2)
            mastered_chunks = sum(1 for c in cards if c["repetitions"] >= 3 and c["output_passed"] >= 1)
            avg_score = round(
                sum(l["best_shadow_score"] for l in lessons if l["best_shadow_score"] > 0)
                / max(1, sum(1 for l in lessons if l["best_shadow_score"] > 0)),
                1,
            )

            # Absorption percentage blends lesson completion + SRS retention
            total_l = max(1, len(lessons))
            absorption_pct = min(
                100,
                round(((practiced * 0.5 + mastered_lessons * 0.5) / total_l) * 70 + min(30, (retained_chunks + mastered_chunks * 2) * 10)),
            )

            topic_stats.append(
                {
                    **t,
                    "lesson_count": len(lessons),
                    "exposed_count": exposed,
                    "practiced_count": practiced,
                    "mastered_lessons": mastered_lessons,
                    "srs_total": len(cards),
                    "retained_chunks": retained_chunks,
                    "mastered_chunks": mastered_chunks,
                    "avg_shadow_score": avg_score,
                    "minutes_spent": round(logs_min / 60.0, 1),
                    "absorption_pct": absorption_pct,
                }
            )

        total_minutes = round(
            conn.execute("SELECT COALESCE(SUM(duration_sec), 0) FROM practice_logs").fetchone()[0] / 60.0, 1
        )
        total_sessions = conn.execute("SELECT COUNT(*) FROM practice_logs").fetchone()[0]
        streak = compute_streak(conn)
        cards_all = rows_to_dicts(conn.execute("SELECT repetitions, output_passed FROM srs_cards").fetchall())

        return {
            "streak_days": streak,
            "total_minutes": total_minutes,
            "total_sessions": total_sessions,
            "chunks_practicing": sum(1 for c in cards_all if classify_chunk_mastery(c["repetitions"], c["output_passed"]) == "practicing"),
            "chunks_retained": sum(1 for c in cards_all if classify_chunk_mastery(c["repetitions"], c["output_passed"]) == "retained"),
            "chunks_mastered": sum(1 for c in cards_all if classify_chunk_mastery(c["repetitions"], c["output_passed"]) == "mastered"),
            "topics": topic_stats,
        }
    finally:
        conn.close()


@app.get("/api/settings")
def get_settings() -> Dict[str, Any]:
    key = get_setting("gemini_api_key", "")
    masked = f"{key[:6]}...{key[-4:]}" if len(key) > 10 else ("***" if key else "")
    return {
        "has_gemini_key": bool(key),
        "gemini_key_masked": masked,
        "daily_goal_minutes": int(get_setting("daily_goal_minutes", "10") or 10),
        "target_level": get_setting("target_level", "B2"),
        "lan_url": f"http://{get_lan_ip()}:8000",
    }


@app.post("/api/settings")
def update_settings(req: SettingsUpdateReq) -> Dict[str, Any]:
    if req.gemini_api_key is not None:
        set_setting("gemini_api_key", req.gemini_api_key.strip())
    if req.daily_goal_minutes is not None:
        set_setting("daily_goal_minutes", str(max(5, min(120, req.daily_goal_minutes))))
    if req.target_level is not None:
        set_setting("target_level", req.target_level)
    return get_settings()


# ---------- Static Frontend & PWA ----------

if FRONTEND_DIR.exists():
    app.mount("/static", StaticFiles(directory=str(FRONTEND_DIR)), name="static")


@app.get("/")
def serve_index():
    return FileResponse(str(FRONTEND_DIR / "index.html"))


@app.get("/manifest.json")
def serve_manifest():
    return FileResponse(str(FRONTEND_DIR / "manifest.json"))
