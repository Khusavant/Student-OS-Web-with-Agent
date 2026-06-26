import os
import asyncio
import tempfile
import threading

from src.utils.logger import get_logger

logger = get_logger(__name__)

# Choose your favorite voice!
# Some great options: "en-US-AriaNeural" (Female), "en-US-GuyNeural" (Male), "en-GB-SoniaNeural" (UK Female)
VOICE = "en-US-AriaNeural"


def speak(text: str) -> None:
    """
    Speak text using Microsoft Edge Neural TTS (edge-tts).

    IMPORTANT: pygame.mixer is initialised and quit INSIDE this function
    on every call.  This prevents it from holding the audio device open
    permanently, which would block sounddevice from accessing the
    microphone for wake-word detection and recording.
    """
    if not text or not text.strip():
        return

    def _speak_blocking():
        """Runs the full TTS pipeline in a dedicated thread with its own event loop."""
        temp_path = None
        try:
            # Suppress pygame welcome banner
            os.environ['PYGAME_HIDE_SUPPORT_PROMPT'] = "hide"
            import pygame
            import edge_tts

            # Create a fresh event loop for this thread
            loop = asyncio.new_event_loop()
            asyncio.set_event_loop(loop)

            async def _generate():
                communicate = edge_tts.Communicate(text, VOICE)
                nonlocal temp_path
                with tempfile.NamedTemporaryFile(delete=False, suffix=".mp3") as fp:
                    temp_path = fp.name
                await communicate.save(temp_path)

            loop.run_until_complete(_generate())
            loop.close()

            # Init mixer ONLY now, play, then immediately quit to release the device
            pygame.mixer.init()
            pygame.mixer.music.load(temp_path)
            pygame.mixer.music.play()

            # Block until playback finishes
            while pygame.mixer.music.get_busy():
                pygame.time.wait(50)

            pygame.mixer.music.unload()
            pygame.mixer.quit()

        except Exception as e:
            logger.warning(f"Edge TTS error: {e}")
            # Make sure mixer is released even on error
            try:
                import pygame
                if pygame.mixer.get_init():
                    pygame.mixer.quit()
            except Exception:
                pass
        finally:
            if temp_path:
                try:
                    os.remove(temp_path)
                except OSError:
                    pass

    # Run in a thread so the main thread is not blocked by asyncio or pygame
    t = threading.Thread(target=_speak_blocking, daemon=True)
    t.start()
    t.join(timeout=300)
    if t.is_alive():
        logger.warning("TTS timed out after 300s — skipping.")