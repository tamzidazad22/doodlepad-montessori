-- Migration: Add line_items column to invoices table for structured line item recipes and itemization
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS line_items JSONB;
