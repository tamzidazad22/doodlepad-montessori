-- Migration: 20261122_threaded_messaging.sql
-- Description: Real 1:1 and threaded messaging engine (Brightwheel/Procare standard).
-- Conversations group participants (by auth user id) and messages carry the thread body,
-- attachments, and per-user read receipts.

CREATE TABLE IF NOT EXISTS conversations (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  school_id UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  title TEXT NOT NULL DEFAULT '',
  type TEXT NOT NULL DEFAULT 'direct' CHECK (type IN ('direct', 'class', 'group')),
  -- Auth user ids of everyone in the thread, stored as text so parent, teacher and student
  -- accounts can all be addressed the same way.
  participant_ids TEXT[] NOT NULL DEFAULT '{}',
  student_id UUID REFERENCES students(id) ON DELETE SET NULL,
  class_id UUID REFERENCES school_classes(id) ON DELETE SET NULL,
  last_message_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS messages (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL,
  sender_name TEXT NOT NULL DEFAULT '',
  sender_role TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  attachments JSONB NOT NULL DEFAULT '[]'::jsonb,
  -- Auth user ids who have read this message.
  read_by TEXT[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS conversations_school_idx ON conversations (school_id);
CREATE INDEX IF NOT EXISTS conversations_participants_idx ON conversations USING GIN (participant_ids);
CREATE INDEX IF NOT EXISTS conversations_last_message_idx ON conversations (last_message_at DESC);
CREATE INDEX IF NOT EXISTS messages_conversation_idx ON messages (conversation_id, created_at);

ALTER TABLE conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;

-- Operators manage every conversation in their school; participants reach their own threads.
-- auth.uid()::text = ANY(participant_ids) lets a parent, teacher or student account that is a
-- member of the thread read and write without the operator having to be present.
CREATE POLICY "Operators and participants access conversations" ON conversations
  FOR ALL USING (
    school_id IN (SELECT id FROM schools WHERE operator_id = auth.uid())
    OR auth.uid()::text = ANY(participant_ids)
  )
  WITH CHECK (
    school_id IN (SELECT id FROM schools WHERE operator_id = auth.uid())
    OR auth.uid()::text = ANY(participant_ids)
  );

-- A message is reachable when the signed-in user belongs to its conversation (or owns the school).
CREATE POLICY "Participants read conversation messages" ON messages
  FOR SELECT USING (
    conversation_id IN (
      SELECT id FROM conversations
      WHERE auth.uid()::text = ANY(participant_ids)
         OR school_id IN (SELECT id FROM schools WHERE operator_id = auth.uid())
    )
  );

-- Only a member of the thread may post, and only as themselves.
CREATE POLICY "Participants send conversation messages" ON messages
  FOR INSERT WITH CHECK (
    sender_id = auth.uid()
    AND conversation_id IN (
      SELECT id FROM conversations
      WHERE auth.uid()::text = ANY(participant_ids)
         OR school_id IN (SELECT id FROM schools WHERE operator_id = auth.uid())
    )
  );

-- Read receipts: a participant may update read_by on messages in their own threads.
CREATE POLICY "Participants update their conversation messages" ON messages
  FOR UPDATE USING (
    conversation_id IN (
      SELECT id FROM conversations
      WHERE auth.uid()::text = ANY(participant_ids)
         OR school_id IN (SELECT id FROM schools WHERE operator_id = auth.uid())
    )
  );
