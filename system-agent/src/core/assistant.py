from src.agent.agent_controller import AgentController
from src.audio.text_to_speech import speak
from src.brain.memory import ConversationMemory
from src.utils.logger import get_logger

logger = get_logger(__name__)

# Commands that trigger a memory clear (checked before sending to LLM)
_RESET_COMMANDS = {"clear memory", "reset memory", "clear history", "start over", "forget everything"}


class Assistant:

    def __init__(self):
        self.agent = AgentController()
        self.memory = ConversationMemory()

    def process(self, user_text):

        logger.info(f"User: {user_text}")

        # ── Memory reset shortcut (bypass LLM entirely) ──────────────────────
        if user_text.lower().strip() in _RESET_COMMANDS:
            self.memory.clear()
            response = "Conversation history cleared. Starting fresh."
            logger.info(f"Assistant: {response}")
            speak(response)
            return response

        response = None
        try:
            response = self.agent.handle(user_text, self.memory)

        except Exception as e:
            response = f"Something went wrong: {str(e)}"
            logger.error(f"Agent error: {e}", exc_info=True)

        finally:
            # Always persist both turns — even if the agent threw an exception.
            self.memory.add_user_message(user_text)
            if response is not None:
                self.memory.add_assistant_message(response)

        logger.info(f"Assistant: {response}")

        speak(response)

        return response


