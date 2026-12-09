// Resolve a user-supplied `next` destination to a safe, same-origin relative path.
// Rejects absolute URLs, protocol-relative (`//host`) and backslash tricks so a password
// reset link can never be turned into an open redirect to an attacker-controlled host.
export function safeNextPath(next: string | null | undefined): string | null {
  if (typeof next !== 'string' || next.length === 0) return null
  // Must be a single-slash root-relative path.
  if (!next.startsWith('/') || next.startsWith('//')) return null
  // Backslashes can be normalised to `/` by browsers, so `/\evil.com` would escape the origin.
  if (next.includes('\\')) return null
  return next
}
