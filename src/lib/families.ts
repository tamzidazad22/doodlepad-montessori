export type DirectoryStudent = {
  id: string
  first_name: string
  last_name: string
  grade_level: string | null
  parent_name: string | null
  parent_email: string | null
  parent_phone?: string | null
  status?: string | null
}

export type Family = {
  email: string
  name: string
  phone: string
  children: { id: string; name: string; grade: string }[]
}

const clean = (value: string | null | undefined) => (value ?? '').trim()

/**
 * Groups active students into families by parent email, so siblings share one entry.
 * Active students with no parent email are returned separately so the school can fix them.
 */
export function groupFamilies(students: DirectoryStudent[]) {
  const byEmail = new Map<string, Family>()
  const withoutEmail: DirectoryStudent[] = []
  for (const s of students) {
    if (s.status && s.status !== 'active') continue
    const email = clean(s.parent_email).toLowerCase()
    if (!email) {
      withoutEmail.push(s)
      continue
    }
    let family = byEmail.get(email)
    if (!family) {
      family = { email, name: '', phone: '', children: [] }
      byEmail.set(email, family)
    }
    // Siblings may be entered with slightly different details; keep the first one filled in.
    family.name ||= clean(s.parent_name)
    family.phone ||= clean(s.parent_phone)
    family.children.push({
      id: s.id,
      name: `${clean(s.first_name)} ${clean(s.last_name)}`.trim(),
      grade: clean(s.grade_level),
    })
  }
  const label = (f: Family) => (f.name || f.email).toLowerCase()
  const families = [...byEmail.values()]
    .map((f) => ({ ...f, children: [...f.children].sort((a, b) => a.name.localeCompare(b.name)) }))
    .sort((a, b) => label(a).localeCompare(label(b)))
  withoutEmail.sort((a, b) => `${a.first_name} ${a.last_name}`.localeCompare(`${b.first_name} ${b.last_name}`))
  return { families, withoutEmail }
}

export function searchFamilies(families: Family[], query: string) {
  const q = query.trim().toLowerCase()
  if (!q) return families
  return families.filter(
    (f) =>
      f.name.toLowerCase().includes(q) ||
      f.email.includes(q) ||
      f.phone.replace(/\D/g, '').includes(q.replace(/\D/g, '') || '\u0000') ||
      f.children.some((c) => c.name.toLowerCase().includes(q)),
  )
}
