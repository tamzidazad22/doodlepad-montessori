-- Throttling / debouncing for conversation email notifications.
-- notification_deliveries stores { [recipientUserId]: isoTimestamp } of when each recipient was last emailed for this conversation.
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS notification_deliveries JSONB NOT NULL DEFAULT '{}'::jsonb;

COMMENT ON COLUMN conversations.notification_deliveries IS 'Stores { [recipientUserId]: isoTimestamp } of when the recipient was last emailed for this conversation.';
