"""
Audio Device Configuration — Linux PipeWire/PulseAudio Share Fix
================================================================
On Linux, sounddevice can open ALSA streams in a semi-exclusive mode
that blocks other applications (Google Meet, Zoom, etc.) from using
the microphone at the same time.

This module forces sounddevice to route through PulseAudio/PipeWire,
which acts as a software mixer and safely shares the mic between
multiple applications concurrently.
"""

import sounddevice as sd
from src.utils.logger import get_logger

logger = get_logger(__name__)


def get_pulse_input_device() -> int | None:
    """
    Find the PulseAudio/PipeWire input device index from sounddevice's device list.
    Returns the device index, or None if not found (fallback to system default).
    """
    devices = sd.query_devices()
    
    # Priority 1: PipeWire (modern Ubuntu 22.04+)
    # Priority 2: PulseAudio
    # Priority 3: Any ALSA 'default' device which on most systems routes through PA
    priority_keywords = ["pipewire", "pulse", "default"]
    
    for keyword in priority_keywords:
        for i, dev in enumerate(devices):
            if (keyword in dev["name"].lower() 
                    and dev["max_input_channels"] > 0):
                logger.info(f"🎙️ Audio: Using shared device [{i}]: {dev['name']!r}")
                return i
    
    return None


def configure_shared_audio() -> None:
    """
    Configure sounddevice to use PulseAudio/PipeWire for mic sharing.
    Call this ONCE at startup before any audio streams are opened.
    
    This is the key fix that allows other applications (Meet, Zoom, Discord)
    to use the microphone simultaneously while the assistant is listening.
    """
    pulse_device = get_pulse_input_device()
    
    if pulse_device is not None:
        # Set the global default input device to PulseAudio/PipeWire
        sd.default.device[0] = pulse_device
        logger.info(f"✅ Audio sharing enabled via PulseAudio/PipeWire (device={pulse_device})")
        print(f"🎙️ Microphone sharing enabled — other apps can use the mic simultaneously.")
    else:
        logger.warning(
            "⚠️ PulseAudio/PipeWire device not found — falling back to system default. "
            "Other apps may not be able to use the microphone simultaneously."
        )
        # Explicitly set to None to use system default (still better than ALSA direct)
        sd.default.device[0] = None
