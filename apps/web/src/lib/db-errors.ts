// Dependency-free helpers for mapping database error codes.
//
// Version ("this changed, refresh") conflicts raised by our SQL functions use the PostgREST custom
// SQLSTATE PT409, which PostgREST turns into HTTP 409. SQLSTATE 40001 (serialization_failure) is
// treated as retryable by the Supabase REST gateway and makes the request hang until a 504, so new
// functions must not use it. Older functions still raise 40001, hence both are accepted here.
export const VERSION_CONFLICT_CODE = 'PT409'
export const LEGACY_VERSION_CONFLICT_CODE = '40001'

export function isVersionConflictCode(code: unknown): boolean {
  return code === VERSION_CONFLICT_CODE || code === LEGACY_VERSION_CONFLICT_CODE
}
