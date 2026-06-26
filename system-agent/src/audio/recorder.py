import os
import sounddevice as sd
import soundfile as sf
import numpy as np
import torch
import threading
from collections import deque
from typing import Optional
from silero_vad import load_silero_vad, VADIterator

from src.utils.logger import get_logger

logger = get_logger(__name__)

# ── Constants ──────────────────────────────────────────────────────────────────
SAMPLE_RATE    = 16000
FRAME_SIZE     = 512       # VADIterator requires exactly 512 samples @ 16 kHz (32 ms)
# Anchor recordings dir to the project root (two levels up from src/audio/)
_PROJECT_ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUTPUT_FILE   = os.path.join(_PROJECT_ROOT, "recordings", "input.wav")

# Ensure recordings directory exists (safe on repeated calls)
os.makedirs(os.path.join(_PROJECT_ROOT, "recordings"), exist_ok=True)

SILENCE_MS     = 1500      # ms of silence before "user finished speaking"
SPEECH_PAD_MS  = 80        # ms padding around speech onset/offset
VAD_THRESHOLD  = 0.50      # raised — only confident speech triggers; rejects speaker bleed
AMPLIFY_FACTOR = 1.5       # lowered — prevents mic from pulling in speaker audio
PREROLL_FRAMES = 6         # ~192 ms of audio kept before speech starts
MAX_SECONDS    = 10        # deactivate after 10 s of silence (no speech heard)
MIN_SPEECH_SEC = 0.5       # recordings shorter than 0.5 s are almost certainly noise


# Load Silero VAD model once at module level
_vad_model = load_silero_vad()


def record_audio() -> Optional[str]:
    """
    Stream the microphone continuously at 32 ms frames.
    Recording begins the instant speech is detected and stops exactly
    SILENCE_MS after the user finishes speaking — no fixed windows, no polling.

    Returns the saved WAV path, or None if no speech was detected.
    """
    logger.info("🎤 Speak now...")

    # Fresh VADIterator per call (resets internal model state cleanly)
    vad = VADIterator(
        _vad_model,
        threshold=VAD_THRESHOLD,
        sampling_rate=SAMPLE_RATE,
        min_silence_duration_ms=SILENCE_MS,
        speech_pad_ms=SPEECH_PAD_MS,
    )

    preroll        = deque(maxlen=PREROLL_FRAMES)  # rolling buffer before speech
    speech_frames  = []                            # audio collected during speech
    speech_started = False
    done           = threading.Event()

    def _callback(indata, frames, time_info, status):
        """Called by sounddevice every 32 ms on a background thread."""
        nonlocal speech_started

        # Amplify and convert to mono float32
        chunk = np.clip(indata[:, 0].copy() * AMPLIFY_FACTOR, -1.0, 1.0).astype(np.float32)

        # Feed chunk to VADIterator (returns None, {"start":n}, or {"end":n})
        speech_event = vad(torch.from_numpy(chunk), return_seconds=False)

        if not speech_started:
            preroll.append(chunk)          # keep a rolling window of pre-speech audio

        if speech_event:
            if "start" in speech_event and not speech_started:
                speech_started = True
                # Flush pre-roll so the start of the word isn't lost
                speech_frames.extend(list(preroll))
                preroll.clear()

            if "end" in speech_event:
                done.set()                 # signal the main thread to stop

        if speech_started:
            speech_frames.append(chunk)

    # Open a continuous InputStream — callback fires every FRAME_SIZE samples
    stream = sd.InputStream(
        samplerate=SAMPLE_RATE,
        channels=1,
        dtype="float32",
        blocksize=FRAME_SIZE,
        callback=_callback,
    )
    
    try:
        stream.start()
        timed_out = not done.wait(timeout=MAX_SECONDS)
    finally:
        try:
            stream.stop()
            stream.close()
        except Exception as e:
            logger.error(f"Error closing recording stream: {e}")

    # Reset VAD state for the next call
    vad.reset_states()

    if not speech_started or not speech_frames:
        if timed_out:
            logger.warning("Recording timed out — no speech heard.")
        else:
            logger.debug("No speech detected.")
        return None

    # Concatenate all collected frames and save as int16 WAV
    recording = np.concatenate(speech_frames)
    duration  = len(recording) / SAMPLE_RATE

    # Reject recordings that are too short — almost certainly noise or speaker bleed,
    # not real speech. Avoids sending junk to Whisper which would hallucinate.
    if duration < MIN_SPEECH_SEC:
        logger.warning(f"Recording too short ({duration:.2f}s) — likely noise, ignoring.")
        return None

    sf.write(OUTPUT_FILE, (recording * 32767).astype(np.int16), SAMPLE_RATE)
    logger.info(f"✅ Recording saved ({duration:.1f}s)")
    return OUTPUT_FILE