from faster_whisper import WhisperModel
import noisereduce as nr
import soundfile as sf
import tempfile
import os
import time as _time
from typing import Optional

from src.utils.helpers import clean_command
from src.utils.logger import get_logger

logger = get_logger(__name__)

# Load faster-whisper once at module level.
# compute_type="int8" gives ~4x speedup on CPU with same accuracy.
model = WhisperModel("small", device="cpu", compute_type="int8")


def transcribe_audio(audio_path: str) -> Optional[str]:
    """
    Transcribe a WAV file to text using faster-whisper (CTranslate2 backend).

    Pipeline:
      1. Read the recorded audio
      2. Apply noise reduction (writes to a temp file, never mutates the original)
      3. Transcribe with Whisper (English-forced)
      4. Strip whitespace and remove filler words
      5. Return None on empty result so the caller can skip gracefully
    """
    _t0 = _time.perf_counter()

    # ── 1. Read recorded audio ───────────────────────────────────────────────
    data, rate = sf.read(audio_path)

    # ── 2. Noise reduction (non-destructive — use a temp file) ───────────────
    transcribe_path = audio_path  # fallback if noise reduction fails

    try:
        cleaned = nr.reduce_noise(
            y=data,
            sr=rate,
            stationary=True,     # ~5x faster than non-stationary mode
            prop_decrease=0.75,  # reduce noise but keep voice natural
        )

        tmp = tempfile.NamedTemporaryFile(
            suffix=".wav", delete=False, dir=os.path.dirname(audio_path)
        )
        tmp_path = tmp.name
        tmp.close()

        sf.write(tmp_path, cleaned, rate)
        transcribe_path = tmp_path

    except Exception as e:
        logger.warning(f"Noise reduction failed, using raw audio: {e}")

    # ── 3. Transcribe with faster-whisper ────────────────────────────────────
    try:
        segments, _ = model.transcribe(
            transcribe_path,
            language="en",                    # force English for tighter accuracy
            beam_size=5,                      # balance between speed and accuracy
            no_speech_threshold=0.6,          # discard segments Whisper isn't confident about
            condition_on_previous_text=False, # stops hallucinated context bleeding across segments
        )
        # faster-whisper returns a generator of segments; join all text
        text = " ".join(seg.text for seg in segments).strip()

    except Exception as e:
        logger.error(f"Whisper transcription failed: {e}")
        return None
    finally:
        # Always clean up the temp file
        if transcribe_path != audio_path and os.path.exists(transcribe_path):
            os.remove(transcribe_path)

    elapsed = _time.perf_counter() - _t0
    logger.debug(f"Whisper latency: {elapsed:.2f}s")

    # ── 4. Clean the result ───────────────────────────────────────────────────
    text = clean_command(text)

    # Reject single-character fragments — likely noise artefacts, not real speech
    if not text or len(text) <= 1:
        logger.warning("Empty or too-short transcription — nothing was understood.")
        return None

    logger.debug(f"Transcription: {text!r}")
    return text