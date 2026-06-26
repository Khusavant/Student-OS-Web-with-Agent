# 🤖 Agentic AI - Advanced Voice Assistant

Agentic AI is a modular, privacy-focused voice assistant powered by local LLMs and advanced audio processing. It combines wake-word detection, robust speech-to-text, and a data-driven tool routing system to provide a seamless desktop automation experience.

## 🚀 Key Features

### 🎙️ Advanced Audio Stack
- **Wake Word Detection**: Powered by `openWakeWord` for ultra-low latency, offline activation without API keys.
- **High-Accuracy STT**: Utilizes `faster-whisper` for fast and reliable speech recognition.
- **Voice Activity Detection (VAD)**: Integrated `Silero VAD` to handle noisy environments robustly.
- **Noise Reduction**: Pre-processes audio to remove background hum and interference.

### 🧠 Intelligent Brain
- **Cloud LLM Integration**: Powered by Groq's high-speed API (Llama-3.3-70B), ensuring lightning-fast response times.
- **Conversation Memory**: Maintains stateful interactions with a context-aware history system.
- **Smart Tool Routing**: Automatically identifies when a user request requires a system tool vs. a conversational response using JSON-enforced prompts.

### 🛠️ Desktop & Cloud Tools
- **Productivity**: Create and read local notes, set reminders, and manage your clipboard.
- **System Control**: Adjust volume, take screenshots, and open/close desktop applications.
- **Web Integration**: Real-time web search and weather updates.
- **Safety First**: "Risky" actions (like closing applications) require explicit user confirmation.

## 📂 Project Structure

```text
Agentic AI/
├── src/
│   ├── agent/       # Tool routing and handler logic
│   ├── audio/       # STT/TTS and audio management
│   ├── brain/       # LLM orchestration and memory
│   ├── core/        # Main Assistant coordination
│   └── utils/       # Shared logging and text utilities
├── config/          # Project configurations
├── assets/          # Media and UI resources
└── main.py          # Entry point
```

## 🛠️ Technical Stack

- **Language**: Python 3.11+
- **AI Models**: Groq (Llama-3.3-70B), Whisper (STT), openWakeWord (Wake Word)
- **Audio Stack**: sounddevice, edge-tts, Silero-VAD
- **System Automation**: Pillow (Screenshots), ddgs (Web Search)

## 📋 Prerequisites

Before you begin, ensure you have the following installed and configured:

1.  **Groq API Key**: [Get a free key here](https://console.groq.com/keys) (Required for the assistant's brain).
2.  **Python 3.11+**: [Download Python](https://www.python.org/downloads/).
3.  **Linux Dependencies (Optional)**: If you use Linux, ensure `wpctl` or `pactl` is installed for volume control, and `xclip` or `xsel` for clipboard functionality.

## 🔧 Installation

1. **Clone the Repo**:
   ```bash
   git clone https://github.com/Khusavant/Agentic-AI.git
   cd Agentic-AI
   ```

2. **Setup Virtual Environment**:
   ```bash
   python -m venv venv
   source venv/bin/activate  # On Windows: venv\Scripts\activate
   ```

3. **Install Dependencies**:
   ```bash
   pip install -r requirements.txt
   ```

4. **Configure Environment**:
   Create a `.env` file in the root directory and add your Groq API key:
   ```env
   GROQ_API_KEY=your_api_key_here
   EMAIL_ADDRESS=your_email@example.com
   EMAIL_PASSWORD=your_app_password
   ```

## 🎮 Usage

Run the assistant from the root directory:
```bash
python main.py
```

---
*Created with ❤️ for the world of Agentic Coding.*
