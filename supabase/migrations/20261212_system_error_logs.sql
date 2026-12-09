-- Migration: 20261212_system_error_logs.sql
-- System-wide error telemetry table for tracking API & client runtime failures in admin panel.

CREATE TABLE IF NOT EXISTS public.system_error_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  school_id UUID REFERENCES public.schools(id) ON DELETE SET NULL,
  user_id UUID,
  user_email TEXT,
  source TEXT NOT NULL DEFAULT 'api', -- 'api' | 'client'
  endpoint TEXT,                      -- e.g. 'POST /api/assignments'
  error_message TEXT NOT NULL,
  error_code TEXT,                    -- e.g. '42703', '23502', 'PGRST116'
  error_stack TEXT,
  metadata JSONB DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_error_logs_created ON public.system_error_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_error_logs_school ON public.system_error_logs (school_id);
CREATE INDEX IF NOT EXISTS idx_error_logs_source ON public.system_error_logs (source);
