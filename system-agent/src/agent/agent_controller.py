import json
import re

from src.agent.tools import (
    open_app, open_website, close_app,
    search_web, search_youtube, get_weather, set_volume, create_note,
    get_time, get_date,
    read_notes, read_emails, set_reminder, screenshot,
    clipboard_read, clipboard_write,
    schedule_check, generate_plan, ask_notes
)
from src.brain.llm_engine import generate_response
from src.utils.helpers import clean_command
from src.utils.logger import get_logger

logger = get_logger(__name__)

# ── Keywords that mean "yes, confirmed" ───────────────────────────────────────
_CONFIRM_YES = {"yes", "yeah", "sure", "do it", "go ahead", "confirm", "ok", "okay", "yep", "yup"}
_CONFIRM_NO  = {"no", "nope", "cancel", "stop", "never mind", "don't", "abort"}

# ── Tool routing table ────────────────────────────────────────────────────────
# Maps tool names to their handler functions.
# Tools that take an argument use the "argument" value directly.
# Tools that take no argument are called with "" (empty string).
_TOOL_TABLE = {
    # System
    "open_app":        open_app,
    "open_website":    open_website,
    "set_volume":      set_volume,
    "get_time":        get_time,
    "get_date":        get_date,
    "screenshot":      screenshot,
    # Productivity
    "create_note":     create_note,
    "read_notes":      read_notes,
    "read_emails":     read_emails,
    "set_reminder":    set_reminder,
    # Utility
    "clipboard_read":  clipboard_read,
    "clipboard_write": clipboard_write,
    # Search
    "search_web":      search_web,
    "search_youtube":  search_youtube,
    "get_weather":     get_weather,
    # StudentOS
    "schedule_check":  schedule_check,
    "generate_plan":   generate_plan,
    "ask_notes":       ask_notes,
}

# Tools that require user confirmation before execution
_RISKY_TOOLS = {"close_app"}


def _extract_json(text: str) -> list[dict] | None:
    """
    Robustly extract JSON tool calls from LLM output.
    Returns a list of commands, supporting both single objects and arrays.
    """
    def _parse(s: str) -> list[dict] | None:
        try:
            parsed = json.loads(s)
            if isinstance(parsed, dict):
                return [parsed]
            if isinstance(parsed, list) and all(isinstance(x, dict) for x in parsed):
                return parsed
        except json.JSONDecodeError:
            pass
        return None

    # 1. Try direct parse
    res = _parse(text.strip())
    if res: return res

    # 2. Strip markdown fences
    stripped = re.sub(r"```(?:json)?\s*|\s*```", "", text).strip()
    res = _parse(stripped)
    if res: return res

    # 3. Regex-find JSON array [...]
    match_array = re.search(r"\[.*?\]", text, re.DOTALL)
    if match_array:
        res = _parse(match_array.group())
        if res: return res

    # 4. Regex-find single JSON object {...} — use GREEDY match to capture nested braces
    match_obj = re.search(r"\{.*\}", text, re.DOTALL)
    if match_obj:
        res = _parse(match_obj.group())
        if res: return res

    return None


class AgentController:
    """
    Routes LLM tool calls to the correct tool functions.

    Features:
    - Multi-step execution (handles lists of tool calls)
    - Data-driven tool routing via _TOOL_TABLE
    - Safety confirmation state machine for risky tools
    """

    def __init__(self):
        self._pending_action: dict | None = None

    def handle(self, user_text: str, memory) -> str:

        # ── Safety confirmation check ─────────────────────────────────────
        if self._pending_action:
            return self._handle_confirmation(user_text)

        cleaned_text = clean_command(user_text)
        ai_output = generate_response(cleaned_text, history=memory.get_history())
        commands = _extract_json(ai_output)

        if not commands:
            # LLM returned plain text or unparseable format
            return ai_output

        results = []
        for command in commands:
            if "tool" not in command:
                continue

            tool = command["tool"]
            # Handle both "argument" and "arguments" format gracefully
            arg = command.get("argument")
            if arg is None:
                arg = command.get("arguments", "")

            # If arguments is a dict (like {"level": 30}), convert to string/int as needed
            if isinstance(arg, dict):
                arg = str(next(iter(arg.values()))) if arg else ""
            else:
                arg = str(arg)

            logger.info(f"Tool selected: {tool!r}  arg={arg!r}")

            # ── Chat response ──────────────────────────────────────────────
            if tool == "chat":
                results.append(arg)
                continue

            # ── Risky tools (pause execution for confirmation) ─────────────
            if tool in _RISKY_TOOLS:
                self._pending_action = {"tool": tool, "argument": arg}
                msg = f"Are you sure you want me to close {arg}?"
                results.append(msg)
                break  # Stop processing further commands until confirmed

            # ── Execute safe tool ──────────────────────────────────────────
            handler = _TOOL_TABLE.get(tool)
            if handler:
                out = handler(arg)
                if out:
                    results.append(out)
            else:
                results.append(f"I don't know the tool '{tool}'.")

        if not results:
            return "I'm not sure how to do that. Could you try rephrasing?"

        # Join the outputs spoken back to the user
        return " ".join(results)

    def _handle_confirmation(self, user_text: str) -> str:
        """Resolve a pending risky action based on yes/no response."""
        pending = self._pending_action
        self._pending_action = None

        # Use word-set intersection to avoid substring false positives
        # e.g. "ok" matching inside "book", or "no" inside "I know"
        response_words = set(user_text.lower().strip().split())
        if response_words & _CONFIRM_YES:
            tool = pending["tool"]
            arg  = pending["argument"]
            logger.info(f"Confirmed execution of {tool!r} with arg={arg!r}")
            if tool == "close_app":
                return close_app(arg)

        logger.info(f"User cancelled pending action: {pending}")
        return "Okay, cancelled."