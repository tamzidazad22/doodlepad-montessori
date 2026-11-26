-- Migration: 20261126_message_reactions_and_lifecycle.sql
-- Adds soft-delete, edit tracking, reply/quote, and reactions columns to messages,
-- and creates the message_user_states table for per-user star/hidden state.

ALTER TABLE messages ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ DEFAULT NULL;
ALTER TABLE messages ADD COLUMN IF NOT EXISTS edited_at TIMESTAMPTZ DEFAULT NULL;
ALTER TABLE messages ADD COLUMN IF NOT EXISTS reply_to_id UUID REFERENCES messages(id) ON DELETE SET NULL;
ALTER TABLE messages ADD COLUMN IF NOT EXISTS reply_preview JSONB DEFAULT NULL;
ALTER TABLE messages ADD COLUMN IF NOT EXISTS reactions JSONB NOT NULL DEFAULT '{}'::jsonb;

CREATE INDEX IF NOT EXISTS messages_reply_to_idx ON messages (reply_to_id);
CREATE INDEX IF NOT EXISTS messages_reactions_gin_idx ON messages USING GIN (reactions);

CREATE TABLE IF NOT EXISTS message_user_states (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  message_id UUID NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  is_starred BOOLEAN NOT NULL DEFAULT FALSE,
  is_hidden BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (message_id, user_id)
);

CREATE INDEX IF NOT EXISTS message_user_states_user_msg_idx
  ON message_user_states (user_id, message_id);
CREATE INDEX IF NOT EXISTS message_user_states_starred_idx
  ON message_user_states (user_id) WHERE is_starred = TRUE;
CREATE INDEX IF NOT EXISTS message_user_states_hidden_idx
  ON message_user_states (user_id) WHERE is_hidden = TRUE;

ALTER TABLE message_user_states ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users read own message states" ON message_user_states
  FOR SELECT USING (user_id = auth.uid());

CREATE POLICY "Users insert own message states" ON message_user_states
  FOR INSERT WITH CHECK (user_id = auth.uid());

CREATE POLICY "Users update own message states" ON message_user_states
  FOR UPDATE USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());
