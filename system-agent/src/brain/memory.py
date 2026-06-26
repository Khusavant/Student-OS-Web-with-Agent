MAX_HISTORY = 20   # keep the last 10 turns (20 messages) to avoid LLM context overflow


class ConversationMemory:

    def __init__(self):
        self.history = []

    def add_user_message(self, message):
        self.history.append({"role": "user", "content": message})

    def add_assistant_message(self, message):
        self.history.append({"role": "assistant", "content": message})

    def get_history(self):
        # Return only the most recent MAX_HISTORY messages to prevent context overflow
        return self.history[-MAX_HISTORY:]

    def clear(self):
        self.history = []