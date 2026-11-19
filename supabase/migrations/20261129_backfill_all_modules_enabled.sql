-- Backfill existing schools so all 12 modules are enabled by default for all school models,
-- updating legacy preset schools (such as Sage Montessori) where gradebook, daily_care,
-- communication, or other modules were previously disabled under old archetype defaults.
UPDATE schools
SET module_visibility = jsonb_build_object(
  'portfolios', true,
  'curriculum', true,
  'gradebook', true,
  'daily_care', true,
  'health_safety', true,
  'attendance', true,
  'scheduling', true,
  'billing', true,
  'vouchers_esa', true,
  'feed', true,
  'communication', true,
  'forms', true,
  'school_model', COALESCE(module_visibility->>'school_model', 'microschool'),
  'onboarding_completed_at', module_visibility->>'onboarding_completed_at'
)
WHERE module_visibility IS NOT NULL
  AND (module_visibility->>'school_model' IS NULL OR module_visibility->>'school_model' IN ('microschool', 'childcare', 'elementary'));
