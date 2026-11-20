-- Migration: 20261205_attendance_nullable_status.sql
-- Description: Allow status to be nullable on attendance records to support advance notes for future dates.

ALTER TABLE attendance ALTER COLUMN status DROP NOT NULL;
