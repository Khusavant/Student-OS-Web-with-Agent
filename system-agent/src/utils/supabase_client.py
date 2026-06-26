import os
from supabase import create_client, Client

# Ensure env is loaded
if not os.getenv("SUPABASE_URL"):
    from dotenv import load_dotenv
    env_path = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), ".env")
    load_dotenv(env_path)

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_KEY")
STUDENT_USER_ID = os.getenv("STUDENT_USER_ID", "00000000-0000-0000-0000-000000000000")

if not SUPABASE_URL or not SUPABASE_KEY:
    import logging
    logger = logging.getLogger(__name__)
    logger.warning("SUPABASE_URL or SUPABASE_KEY missing from environment.")

supabase: Client = create_client(
    SUPABASE_URL or "https://placeholder.supabase.co",
    SUPABASE_KEY or "placeholder_key"
)
