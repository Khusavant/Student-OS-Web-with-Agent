import numpy as np
import sounddevice as sd
from openwakeword.model import Model

from src.utils.logger import get_logger

logger = get_logger(__name__)

# ── Config ─────────────────────────────────────────────────────────────────────
# openWakeWord runs at 16 kHz mono. Each chunk is 80 ms = 1280 samples.
_SAMPLE_RATE   = 16000
_CHUNK_SAMPLES = 1280   # 80 ms per frame — recommended by openWakeWord

# Detection threshold: 0.0–1.0. Higher = fewer false triggers.
_THRESHOLD = 0.5

# The wake word prefix to listen for.
# v0.4.0 loads all built-in models; prediction keys look like "hey_jarvis_v0.1"
# We match any key that STARTS WITH this prefix.
_WAKE_WORD = "hey_jarvis"


class WakeWordDetector:
    """
    Listens continuously on the microphone and unblocks when the
    configured wake word is detected via openWakeWord.

    Usage:
        detector = WakeWordDetector()
        detector.wait_for_wake_word()   # blocks until wake word is heard
        detector.close()                # no-op, included for API compatibility
    """

    def __init__(self):
        logger.info(f"Loading openWakeWord model for wake word: '{_WAKE_WORD}'...")
        print(f"🔊 Loading wake word model ('{_WAKE_WORD}')... please wait.")

        # v0.4.0: pre-trained models are bundled inside the package — no download needed.
        # Model() with no arguments loads all built-in wake word models.
        self._model = Model()
        self._stream = None
        self._shutdown = False

        logger.info("✅ openWakeWord model loaded successfully.")
        print(f"✅ Wake word ready. Say '{_WAKE_WORD.replace('_', ' ').title()}' to activate.\n")

    def wait_for_wake_word(self) -> None:
        """
        Block until the wake word is detected.
        Opens a short-lived audio stream; closes it when wake word fires
        so the recorder can open its own stream without conflicts.
        """
        logger.info(f"👂 Waiting for wake word '{_WAKE_WORD}'...")

        self._shutdown = False
        try:
            self._stream = sd.InputStream(
                samplerate=_SAMPLE_RATE,
                channels=1,
                dtype="int16",
                blocksize=_CHUNK_SAMPLES,
            )
            self._stream.start()
            
            while not self._shutdown:
                frame, _ = self._stream.read(_CHUNK_SAMPLES)

                # openWakeWord expects a flat numpy int16 array
                pcm = frame[:, 0]

                # Run inference — returns {model_name: score}
                # In v0.4.0, keys include version suffix e.g. "hey_jarvis_v0.1"
                # so we match any key that starts with our desired wake word prefix.
                prediction = self._model.predict(pcm)
                score = max(
                    (v for k, v in prediction.items() if k.startswith(_WAKE_WORD)),
                    default=0.0
                )

                if score >= _THRESHOLD:
                    logger.info(f"✅ Wake word detected! (score={score:.2f}) Listening for command...")
                    # Reset model state to prevent score accumulation across sessions
                    self._model.reset()
                    return
        except sd.PortAudioError:
            if not self._shutdown:
                raise
        finally:
            if self._stream:
                try:
                    self._stream.stop()
                    self._stream.close()
                except Exception:
                    pass
                self._stream = None

    def close(self) -> None:
        """Cleanly close the detector and its audio stream."""
        self._shutdown = True
        if self._stream:
            try:
                self._stream.stop()
                self._stream.close()
            except Exception as e:
                logger.error(f"Error closing wake word stream: {e}")
            self._stream = None
        logger.debug("WakeWordDetector closed.")
