import sqlite3
from pathlib import Path
from typing import Any, Dict, List, Optional

DB_PATH = Path(__file__).resolve().parent.parent / "shadowflow.db"


def get_conn() -> sqlite3.Connection:
    conn = sqlite3.connect(str(DB_PATH))
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


def init_db() -> None:
    conn = get_conn()
    try:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS lessons (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                youtube_id TEXT NOT NULL,
                title TEXT NOT NULL,
                channel TEXT NOT NULL DEFAULT 'YouTube',
                topic TEXT NOT NULL,
                difficulty TEXT NOT NULL DEFAULT 'B2',
                duration_sec INTEGER NOT NULL DEFAULT 120,
                start_sec REAL NOT NULL DEFAULT 0,
                end_sec REAL NOT NULL DEFAULT 120,
                summary_zh TEXT NOT NULL DEFAULT '',
                why_authentic TEXT NOT NULL DEFAULT '',
                gist_questions_json TEXT NOT NULL DEFAULT '[]',
                output_prompt_json TEXT NOT NULL DEFAULT '{}',
                is_curated INTEGER NOT NULL DEFAULT 1,
                stage_completed INTEGER NOT NULL DEFAULT 0,
                best_shadow_score REAL NOT NULL DEFAULT 0,
                mastery_status TEXT NOT NULL DEFAULT 'new',
                last_practiced_at TEXT,
                created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );

            CREATE TABLE IF NOT EXISTS transcript_lines (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                lesson_id INTEGER NOT NULL,
                seq INTEGER NOT NULL,
                start_sec REAL NOT NULL,
                end_sec REAL NOT NULL,
                text_en TEXT NOT NULL,
                text_zh TEXT NOT NULL DEFAULT '',
                phonetic_tip TEXT NOT NULL DEFAULT '',
                is_key_sentence INTEGER NOT NULL DEFAULT 0,
                best_score REAL NOT NULL DEFAULT 0,
                practice_count INTEGER NOT NULL DEFAULT 0,
                FOREIGN KEY (lesson_id) REFERENCES lessons(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS chunks (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                lesson_id INTEGER NOT NULL,
                line_seq INTEGER NOT NULL DEFAULT 0,
                phrase TEXT NOT NULL,
                meaning_zh TEXT NOT NULL,
                chinglish_contrast TEXT NOT NULL DEFAULT '',
                register_tag TEXT NOT NULL DEFAULT 'Casual',
                connected_speech TEXT NOT NULL DEFAULT '',
                example_en TEXT NOT NULL DEFAULT '',
                example_zh TEXT NOT NULL DEFAULT '',
                start_sec REAL NOT NULL DEFAULT 0,
                end_sec REAL NOT NULL DEFAULT 0,
                in_srs INTEGER NOT NULL DEFAULT 0,
                FOREIGN KEY (lesson_id) REFERENCES lessons(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS srs_cards (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                chunk_id INTEGER UNIQUE,
                lesson_id INTEGER NOT NULL,
                youtube_id TEXT NOT NULL,
                phrase TEXT NOT NULL,
                meaning_zh TEXT NOT NULL,
                chinglish_contrast TEXT NOT NULL DEFAULT '',
                context_sentence TEXT NOT NULL DEFAULT '',
                connected_speech TEXT NOT NULL DEFAULT '',
                start_sec REAL NOT NULL DEFAULT 0,
                end_sec REAL NOT NULL DEFAULT 0,
                topic TEXT NOT NULL DEFAULT 'daily',
                ease_factor REAL NOT NULL DEFAULT 2.5,
                interval_days INTEGER NOT NULL DEFAULT 0,
                repetitions INTEGER NOT NULL DEFAULT 0,
                output_passed INTEGER NOT NULL DEFAULT 0,
                due_at TEXT NOT NULL DEFAULT (datetime('now')),
                last_reviewed_at TEXT,
                created_at TEXT NOT NULL DEFAULT (datetime('now')),
                FOREIGN KEY (chunk_id) REFERENCES chunks(id) ON DELETE SET NULL,
                FOREIGN KEY (lesson_id) REFERENCES lessons(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS practice_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                lesson_id INTEGER,
                topic TEXT NOT NULL DEFAULT 'daily',
                activity_type TEXT NOT NULL,
                score REAL NOT NULL DEFAULT 0,
                duration_sec INTEGER NOT NULL DEFAULT 30,
                notes TEXT NOT NULL DEFAULT '',
                created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );

            CREATE TABLE IF NOT EXISTS settings (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS jp_progress (
                stage_key TEXT PRIMARY KEY,
                completed INTEGER NOT NULL DEFAULT 0,
                best_score REAL NOT NULL DEFAULT 0,
                stars INTEGER NOT NULL DEFAULT 0,
                attempts INTEGER NOT NULL DEFAULT 0,
                xp_earned INTEGER NOT NULL DEFAULT 0,
                last_practiced_at TEXT
            );

            CREATE TABLE IF NOT EXISTS jp_srs_items (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                item_key TEXT UNIQUE NOT NULL,
                stage_key TEXT NOT NULL DEFAULT 'p0_1',
                jp_text TEXT NOT NULL,
                ruby_text TEXT NOT NULL DEFAULT '',
                romaji TEXT NOT NULL DEFAULT '',
                meaning_zh TEXT NOT NULL,
                grammar_note TEXT NOT NULL DEFAULT '',
                ease_factor REAL NOT NULL DEFAULT 2.5,
                interval_days INTEGER NOT NULL DEFAULT 0,
                repetitions INTEGER NOT NULL DEFAULT 0,
                due_at TEXT NOT NULL DEFAULT (datetime('now')),
                last_reviewed_at TEXT,
                created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );
            """
        )
        conn.commit()
    finally:
        conn.close()


def get_setting(key: str, default: str = "") -> str:
    conn = get_conn()
    try:
        row = conn.execute("SELECT value FROM settings WHERE key = ?", (key,)).fetchone()
        return row["value"] if row else default
    finally:
        conn.close()


def set_setting(key: str, value: str) -> None:
    conn = get_conn()
    try:
        conn.execute(
            "INSERT INTO settings (key, value) VALUES (?, ?) "
            "ON CONFLICT(key) DO UPDATE SET value = excluded.value",
            (key, value),
        )
        conn.commit()
    finally:
        conn.close()


def rows_to_dicts(rows: List[sqlite3.Row]) -> List[Dict[str, Any]]:
    return [dict(r) for r in rows]
