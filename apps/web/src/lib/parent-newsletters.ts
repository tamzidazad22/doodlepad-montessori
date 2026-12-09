// Pure rules for which newsletters a parent may see (NL-2). No server-only, no Supabase.
// A parent sees SENT newsletters that are school-wide (class_id null) or for a class one of their
// linked, admitted children is in. Drafts and other classes' newsletters never appear.

export type ParentNewsletterRow = {
  id: string
  school_id: string
  class_id: string | null
  status: string
  sent_at: string | null
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** PostgREST filter for class_id: school-wide plus the given classes. Ids come from our own database, and are re-checked. */
export function parentClassFilter(classIds: readonly string[]): string {
  const safe = classIds.filter((id) => UUID.test(id))
  return safe.length ? `class_id.is.null,class_id.in.(${safe.join(',')})` : 'class_id.is.null'
}

/** Keeps sent newsletters for the school(s) and classes the parent is linked to, newest sent first. */
export function filterParentNewsletters<T extends ParentNewsletterRow>(
  rows: readonly T[] | null | undefined,
  scope: { schoolIds: readonly string[]; classIds: readonly string[] },
): T[] {
  return (rows ?? [])
    .filter(
      (r) =>
        r.status === 'sent' &&
        scope.schoolIds.includes(r.school_id) &&
        (r.class_id === null || scope.classIds.includes(r.class_id)),
    )
    .sort((a, b) => (b.sent_at ?? '').localeCompare(a.sent_at ?? ''))
}
