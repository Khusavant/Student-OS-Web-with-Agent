from src.core.assistant import Assistant
from src.audio.recorder import record_audio
from src.audio.speech_to_text import transcribe_audio
from src.audio.wake_word import WakeWordDetector
from src.utils.logger import get_logger
from src.utils.text_filter import is_garbage
from src.utils.helpers import play_beep
from src.utils.audio_config import configure_shared_audio
import time
import sys
import signal
import atexit
# pyrefly: ignore [missing-import]
import sounddevice as sd
logger = get_logger(__name__)

# ── Configure audio FIRST — before any stream is opened ───────────────────────
# Forces sounddevice to route through PulseAudio/PipeWire so other apps
# (Google Meet, Discord, Zoom) can use the microphone at the same time.
configure_shared_audio()

# ── Startup ────────────────────────────────────────────────────────────────────
logger.info("=" * 60)
logger.info("🤖  Voice Agent AI  —  Starting Up")
logger.info("=" * 60)

shutdown_requested = False

def force_cleanup(signum=None, frame=None):
    """Ensure sounddevice terminates PortAudio fully on exit."""
    global shutdown_requested
    if shutdown_requested:
        return
    shutdown_requested = True
    
    logger.info("Forcing audio resource cleanup...")
    try:
        sd.stop()
        sd._terminate()
    except Exception as e:
        logger.error(f"Error during audio cleanup: {e}")
        
    if signum is not None:
        logger.info(f"Received signal {signum}, shutting down.")
        sys.exit(0)

# Register cleanup hooks
atexit.register(force_cleanup)
signal.signal(signal.SIGINT, force_cleanup)
signal.signal(signal.SIGTERM, force_cleanup)

print("🤖 Voice Agent AI Started")
print("Say 'Hey Jarvis' to activate, then speak your commands.")
print("The assistant auto-sleeps after 10 s of silence.")
print("Say 'exit' / 'quit' / 'stop' to shut down.")
print("Say 'clear memory' to reset conversation history.\n")

assistant = Assistant()
detector  = WakeWordDetector()

# ── Main loop ──────────────────────────────────────────────────────────────────
try:
    while True:

        # ── 1. Sleep until wake word is heard ──────────────────────────────
        detector.wait_for_wake_word()

        # ── Activation beep — ascending ding-ding ──────────────────────────
        play_beep(1000, 180)
        play_beep(1300, 120)
        logger.info("✅ Active — speak your commands (silence = sleep)")
        print("✅ Active — speak your commands (silence = sleep)\n")

        # ── 2. Conversation loop — no wake word needed for follow-ups ───────
        shutdown = False
        while True:

            audio_path = record_audio()

            if audio_path is None:
                # Recorder timed out — no speech heard → go back to sleep
                play_beep(700, 200)
                logger.info("💤 No speech — returning to sleep mode.")
                print("💤 No speech — returning to sleep mode.\n")
                break

            user_text = transcribe_audio(audio_path)

            if not user_text:
                continue                        # transcription empty → listen again

            print(f"You said: {user_text}")

            # ── Garbage filter — reject TV audio / background noise ────────
            if is_garbage(user_text):
                print("🔇 That sounded like background noise — ignoring.")
                continue

            # Hard-coded shutdown keywords (bypass LLM)
            if user_text.lower().strip() in {"exit", "quit", "stop"}:
                logger.info("Shutdown command received.")
                print("Shutting down assistant...")
                shutdown = True
                break

            assistant.process(user_text)

            # Anti-echo delay — give speaker/mic time to settle
            time.sleep(0.5)
            sys.stdout.flush()

            # Soft ready-beep — signals the assistant is still active
            play_beep(900, 100)

        if shutdown:
            break

# ── Graceful shutdown ──────────────────────────────────────────────────────────
except KeyboardInterrupt:
    logger.info("KeyboardInterrupt — shutting down gracefully.")
    print("\n⛔ Interrupted — shutting down gracefully...")

finally:
    # Always runs: whether normal exit, KeyboardInterrupt, or any other exception.
    try:
        detector.close()
        logger.info("Wake word detector closed.")
    except Exception as e:
        logger.error(f"Error closing detector: {e}")

    logger.info("🛑 Voice Agent AI shut down cleanly.")
    print("🛑 Assistant stopped.")