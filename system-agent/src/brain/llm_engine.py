import os
import requests
import json

from config.settings import SYSTEM_PROMPT
from src.utils.logger import get_logger

logger = get_logger(__name__)

GROQ_API_KEY = os.getenv("GROQ_API_KEY")
# Llama 3 70b is excellent at following JSON instructions
GROQ_MODEL = "llama-3.3-70b-versatile"

_student_name_cache = None

def get_dynamic_system_prompt():
    global _student_name_cache
    if _student_name_cache is None:
        try:
            from src.utils.supabase_client import supabase, STUDENT_USER_ID
            res = supabase.table('users').select('name').eq('id', STUDENT_USER_ID).execute()
            if res.data:
                _student_name_cache = res.data[0].get('name', 'Student')
            else:
                _student_name_cache = 'Student'
        except Exception as e:
            logger.warning(f"Could not fetch user name: {e}")
            _student_name_cache = 'Student'
            
    prefix = f"You are talking to {_student_name_cache}.\n"
    return prefix + SYSTEM_PROMPT

def generate_response(user_text, history=None):
    """
    Generate a response from the LLM via Groq API.
    """
    dynamic_prompt = get_dynamic_system_prompt()
    messages = [{"role": "system", "content": dynamic_prompt}]

    if history:
        messages.extend(history)

    # Append current user message
    messages.append({"role": "user", "content": user_text})

    try:
        logger.debug(f"LLM request — model={GROQ_MODEL}, history_len={len(history or [])}")
        
        headers = {
            "Authorization": f"Bearer {GROQ_API_KEY}",
            "Content-Type": "application/json"
        }
        
        data = {
            "model": GROQ_MODEL,
            "messages": messages,
            "temperature": 0.5,
            # Force the model to output valid JSON to comply with our prompt
            "response_format": {"type": "json_object"}
        }
        
        response = requests.post(
            "https://api.groq.com/openai/v1/chat/completions",
            headers=headers,
            json=data,
            timeout=10
        )
        response.raise_for_status()
        
        content = response.json()["choices"][0]["message"]["content"]
        logger.debug(f"LLM response: {content[:120]!r}{'...' if len(content) > 120 else ''}")
        return content
    except Exception as e:
        logger.error(f"LLM request failed: {e}")
        return '{"tool":"chat","argument":"Sorry, I could not reach the assistant brain. Please try again."}'
