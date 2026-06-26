"""
Pre-LLM text quality filter.

Catches garbled transcriptions (TV audio, background noise, random fragments)
BEFORE they reach the LLM and pollute conversation history.
"""

import re
from src.utils.logger import get_logger

logger = get_logger(__name__)


def is_garbage(text: str) -> bool:
    """
    Return True if the transcribed text looks like garbled noise, not a real command.

    Heuristics (all FAST — no LLM call needed):
    1. Too many numbers mixed with random words   → TV channel chatter
    2. Contains profanity / insults               → background TV / noise
    3. Too many unrelated short fragments          → noise collage
    4. No real words (just letters / symbols)      → mic static
    """
    t = text.strip().lower()
    words = t.split()

    # Single word commands like "exit", "yes", "no" are always valid
    if len(words) <= 2:
        return False

    # ── Whitelist: if the text starts with a known intent keyword, never block ─
    _INTENT_STARTERS = (
        "open", "close", "search", "find", "look up",
        "note", "make a note", "create a note", "write", "write down",
        "set volume", "set the volume", "volume", "mute",
        "weather", "what", "who", "where", "when", "how",
        "time", "date", "play", "stop", "pause",
        "turn", "lower", "raise", "max",
        "tell me", "remind me", "show me",
    )
    if any(t.startswith(s) for s in _INTENT_STARTERS):
        return False

    # ── Heuristic 1: Number-heavy gibberish ───────────────────────────────────
    # "4th No.2, you are my brother-in-law" → 30%+ digits in a non-math context
    digit_chars = sum(1 for c in t if c.isdigit())
    if len(t) > 10 and digit_chars / len(t) > 0.25:
        intent_words = {"volume", "percent", "set", "alarm", "timer", "call", "number", "dial"}
        if not any(w in t for w in intent_words):
            logger.info(f"Garbage filter: digit-heavy gibberish — {text!r}")
            return True

    # ── Heuristic 2: Way too many words for a voice command ───────────────────
    # Real commands are 1-15 words. 25+ words is almost always background TV audio.
    if len(words) > 25:
        logger.info(f"Garbage filter: too long ({len(words)} words) — {text!r}")
        return True

    # ── Heuristic 3: Clearly non-command text patterns ────────────────────────
    _NOISE_PATTERNS = [
        r"\bson of\b", r"\bbrother.in.law\b", r"\bmother.?s\b",
        r"\bhit him\b", r"\bkill\b", r"\bshut up\b",
        r"\bloudest thing\b", r"\bever seen\b",
    ]
    for pattern in _NOISE_PATTERNS:
        if re.search(pattern, t):
            logger.info(f"Garbage filter: noise pattern matched — {text!r}")
            return True

    return False
