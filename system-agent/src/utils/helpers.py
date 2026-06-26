import re


# Filler phrases to strip from user commands (matched case-insensitively)
# NOTE: Do NOT add short words like "hey" — they strip parts of real commands
#       ("hey open Chrome" → "open" which loses the target)
_FILLERS = [
    "please",
    "can you",
    "could you",
    "for me",
]

# Pre-compile one pattern that matches any filler as a whole word / phrase
_FILLER_RE = re.compile(
    r"\b(?:" + "|".join(re.escape(f) for f in _FILLERS) + r")\b",
    re.IGNORECASE,
)


def clean_command(text: str) -> str:
    """
    Remove common filler words and collapse extra whitespace.
    Case is PRESERVED so that notes and proper nouns are not mangled.
    """
    text = _FILLER_RE.sub("", text)
    # Collapse multiple spaces left behind by filler removal
    return re.sub(r"\s+", " ", text).strip()


def play_beep(frequency: int, duration_ms: int) -> None:
    """
    Play a beep sound.
    On Windows, uses winsound.Beep.
    On other platforms, generates a sine wave using numpy and plays it via sounddevice.
    """
    import sys
    if sys.platform == "win32":
        try:
            import winsound
            winsound.Beep(frequency, duration_ms)
            return
        except Exception:
            pass

    # Cross-platform fallback using sounddevice & numpy
    try:
        # pyrefly: ignore [missing-import]
        import sounddevice as sd
        import numpy as np
        sample_rate = 44100
        t = np.linspace(0, duration_ms / 1000.0, int(sample_rate * duration_ms / 1000.0), False)
        # Generate a smooth sine wave and lower volume to 15%
        wave = np.sin(frequency * t * 2 * np.pi) * 0.15
        # Fade out the last 10% of the wave to avoid clicking/popping sounds
        fade_len = len(wave) // 10
        if fade_len > 0:
            fade_window = np.ones_like(wave)
            fade_window[-fade_len:] = np.linspace(1.0, 0.0, fade_len)
            wave = wave * fade_window

        try:
            sd.play(wave, sample_rate)
            sd.wait()
        finally:
            try:
                sd.stop()
            except Exception:
                pass
    except Exception as e:
        # Fallback to ASCII bell or print warning if audio device is busy/failed
        sys.stdout.write("\a")
        sys.stdout.flush()


