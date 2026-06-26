-- ============================================================
-- StudentOS Phase 4 — Chat Agent & Smart Memory
-- ============================================================

-- Chat Messages table — stores conversational history
CREATE TABLE IF NOT EXISTS chat_messages (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  content TEXT NOT NULL,
  is_important BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Index for fast user-scoped queries ordered by time
CREATE INDEX IF NOT EXISTS idx_chat_messages_user_time 
  ON chat_messages(user_id, created_at DESC);

-- Index for smart cleanup (find unimportant messages)
CREATE INDEX IF NOT EXISTS idx_chat_messages_cleanup 
  ON chat_messages(user_id, is_important, created_at ASC);

-- RLS Policies
ALTER TABLE chat_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can read own chat messages"
  ON chat_messages FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own chat messages"
  ON chat_messages FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own chat messages"
  ON chat_messages FOR DELETE
  USING (auth.uid() = user_id);

-- Service role can manage all messages (for cron cleanup)
CREATE POLICY "Service role full access to chat_messages"
  ON chat_messages FOR ALL
  USING (auth.role() = 'service_role');
