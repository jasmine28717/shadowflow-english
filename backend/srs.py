from datetime import datetime, timedelta
from typing import Dict, Tuple


def compute_sm2(
    quality: int,
    ease_factor: float,
    interval_days: int,
    repetitions: int,
) -> Tuple[float, int, int, str]:
    """
    SM-2 Spaced Repetition Algorithm tailored for active English chunk retention.
    quality:
      1 = Again (forgot / missed cloze) -> reset to 1 day (or immediate re-queue)
      2 = Hard (struggled / hesitant) -> gentle growth
      3 = Good (recalled naturally) -> standard 1d -> 3d -> 7d -> 14d -> 30d curve
      4 = Easy (effortless native recall) -> accelerated interval
    """
    q = max(1, min(4, int(quality)))
    # Map 1..4 button scale onto SM-2 0..5 quality scale: 1->1, 2->3, 3->4, 4->5
    sm2_q = {1: 1, 2: 3, 3: 4, 4: 5}[q]

    if sm2_q < 3:
        new_reps = 0
        new_interval = 1
        new_ef = max(1.3, ease_factor - 0.2)
    else:
        if repetitions == 0:
            new_interval = 1 if q <= 3 else 3
        elif repetitions == 1:
            new_interval = 3 if q <= 3 else 6
        elif repetitions == 2:
            new_interval = 7 if q <= 3 else 12
        else:
            multiplier = ease_factor * (0.85 if q == 2 else (1.2 if q == 4 else 1.0))
            new_interval = max(1, round(interval_days * multiplier))
        new_reps = repetitions + 1
        new_ef = ease_factor + (0.1 - (5 - sm2_q) * (0.08 + (5 - sm2_q) * 0.02))
        new_ef = round(max(1.3, min(3.0, new_ef)), 2)

    due_at = (datetime.utcnow() + timedelta(days=new_interval)).strftime("%Y-%m-%d %H:%M:%S")
    return new_ef, new_interval, new_reps, due_at


def classify_chunk_mastery(repetitions: int, output_passed: int) -> str:
    """
    Distinguishes passive exposure from genuine active mastery:
      - mastered: >= 3 spaced reviews passed AND active output verified
      - retained: >= 2 spaced reviews passed
      - practicing: >= 1 review or newly added to SRS
    """
    if repetitions >= 3 and output_passed >= 1:
        return "mastered"
    if repetitions >= 2:
        return "retained"
    return "practicing"


def compute_shadowing_diff(expected: str, spoken: str) -> Dict:
    """
    Word-level shadowing accuracy comparison between target transcript line
    and Web Speech API transcript. Returns accuracy %, matched/missed/extra tokens.
    """
    import re

    def normalize(text: str):
        cleaned = re.sub(r"[^a-zA-Z0-9'\s]", " ", text.lower())
        return [w.strip("'") for w in cleaned.split() if w.strip("'")]

    exp_words = normalize(expected)
    spk_words = normalize(spoken)

    if not exp_words:
        return {"score": 100.0, "tokens": [], "missed": [], "feedback": "完成跟讀！"}

    # Longest Common Subsequence (LCS) alignment for fair shadowing diff
    n, m = len(exp_words), len(spk_words)
    dp = [[0] * (m + 1) for _ in range(n + 1)]
    for i in range(n - 1, -1, -1):
        for j in range(m - 1, -1, -1):
            if exp_words[i] == spk_words[j]:
                dp[i][j] = 1 + dp[i + 1][j + 1]
            else:
                dp[i][j] = max(dp[i + 1][j], dp[i][j + 1])

    matched_indices = set()
    i, j = 0, 0
    while i < n and j < m:
        if exp_words[i] == spk_words[j]:
            matched_indices.add(i)
            i += 1
            j += 1
        elif dp[i + 1][j] >= dp[i][j + 1]:
            i += 1
        else:
            j += 1

    tokens = []
    missed = []
    for idx, w in enumerate(exp_words):
        hit = idx in matched_indices
        tokens.append({"word": w, "matched": hit})
        if not hit:
            missed.append(w)

    score = round((len(matched_indices) / n) * 100, 1)

    if score >= 90:
        feedback = "發音與節奏非常精準！試著用 1.15x 挑戰母語超速流暢度。"
    elif score >= 80:
        feedback = "已達標！注意標紅的弱讀/連音字詞，再跟讀一次會更自然。"
    elif score >= 60:
        feedback = "抓到大半節奏了，建議切到 0.75x 聽清楚漏掉的關鍵詞後重練。"
    else:
        feedback = "先開啟單句循環 + 0.75x 慢速拆解連音，不用急著一次跟完。"

    return {
        "score": score,
        "matched_count": len(matched_indices),
        "total_words": n,
        "tokens": tokens,
        "missed": missed[:8],
        "feedback": feedback,
    }
