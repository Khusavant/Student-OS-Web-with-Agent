"""
Centralized logging setup for the Voice Assistant.

Usage (in any module):
    from src.utils.logger import get_logger
    logger = get_logger(__name__)

Log levels:
    logger.debug(...)    → detailed diagnostic info (file only)
    logger.info(...)     → normal operational events (console + file)
    logger.warning(...)  → recoverable issues (console + file)
    logger.error(...)    → failures that need attention (console + file)
"""

import logging
import os
from logging.handlers import RotatingFileHandler

# ── Constants ──────────────────────────────────────────────────────────────────
_LOG_DIR  = "logs"
_LOG_FILE = os.path.join(_LOG_DIR, "assistant.log")
_MAX_BYTES   = 1 * 1024 * 1024   # 1 MB per file
_BACKUP_COUNT = 3                 # keep last 3 rotated files

# ── Formatters ─────────────────────────────────────────────────────────────────
_FILE_FMT    = "[%(asctime)s] [%(levelname)s] %(name)s: %(message)s"
_CONSOLE_FMT = "%(message)s"       # clean console — just the message text
_DATE_FMT    = "%Y-%m-%d %H:%M:%S"

# ── One-time setup flag ────────────────────────────────────────────────────────
_configured = False


def _setup() -> None:
    """Configure the root logger once. Called lazily on first get_logger()."""
    global _configured
    if _configured:
        return

    os.makedirs(_LOG_DIR, exist_ok=True)

    root = logging.getLogger()
    root.setLevel(logging.DEBUG)   # capture everything at root level

    # ── File handler — rotating, DEBUG and above ────────────────────────────
    fh = RotatingFileHandler(
        _LOG_FILE,
        maxBytes=_MAX_BYTES,
        backupCount=_BACKUP_COUNT,
        encoding="utf-8",
    )
    fh.setLevel(logging.DEBUG)
    fh.setFormatter(logging.Formatter(_FILE_FMT, datefmt=_DATE_FMT))

    # ── Console handler — INFO and above ───────────────────────────────────
    ch = logging.StreamHandler()
    ch.setLevel(logging.INFO)
    ch.setFormatter(logging.Formatter(_CONSOLE_FMT))

    root.addHandler(fh)
    root.addHandler(ch)

    _configured = True


def get_logger(name: str) -> logging.Logger:
    """Return a named logger. Call _setup() once on first invocation."""
    _setup()
    return logging.getLogger(name)
