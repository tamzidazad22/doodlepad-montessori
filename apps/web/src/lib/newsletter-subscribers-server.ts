import 'server-only'
import { randomUUID } from 'node:crypto'
import { createAdminClient } from '@/lib/supabase/admin'
import { normalizeModuleVisibility } from '@/lib/modules'
import {
  AUDIENCE_TAG_LABELS,
  normalizeAudienceTag,
  VALID_AUDIENCE_TAGS,
  type AudienceGroup,
  type ExternalAudienceTag,
  type ExternalContact,
} from '@/lib/external-audience'

export type DatabaseContact = {
  id: string
  name: string
  email: string
  category: string
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const INQUIRY_STATUSES = ['inquiry', 'offer_sent', 'submitted', 'waitlist', 'waitlisted']
const MAX_SUBSCRIBERS_PER_SCHOOL = 2000
const MAX_GROUPS_PER_SCHOOL = 100

// Process-level fallback store used only if Supabase is unreachable in local/offline environments.
const fallbackStore = new Map<string, ExternalContact[]>()
const fallbackGroupsStore = new Map<string, AudienceGroup[]>()

function parseStoredSubscribers(raw: unknown): ExternalContact[] {
  if (!Array.isArray(raw)) return []
  const out: ExternalContact[] = []
  const seenEmails = new Set<string>()
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue
    const r = item as Record<string, unknown>
    const email = typeof r.email === 'string' ? r.email.trim().toLowerCase() : ''
    if (!email || !email.includes('@') || seenEmails.has(email)) continue
    seenEmails.add(email)
    const name = typeof r.name === 'string' && r.name.trim() ? r.name.trim().slice(0, 120) : email.split('@')[0] || 'Subscriber'
    const tag = normalizeAudienceTag(r.tag)
    const id = typeof r.id === 'string' && r.id.trim() ? r.id.trim() : randomUUID()
    const created_at = typeof r.created_at === 'string' && r.created_at ? r.created_at : new Date().toISOString()
    out.push({ id, name, email, tag, created_at })
  }
  return out
}

export async function getProspectiveInquiryEmails(schoolId: string): Promise<string[]> {
  try {
    const db = createAdminClient()
    const { data, error } = await db
      .from('enrolment_applications')
      .select('parent_email')
      .eq('school_id', schoolId)
      .in('status', INQUIRY_STATUSES)
      .limit(1000)
    if (error || !data) return []
    const emails = new Set<string>()
    for (const row of data as { parent_email?: unknown }[]) {
      if (typeof row.parent_email === 'string') {
        const clean = row.parent_email.trim().toLowerCase()
        if (clean.includes('@')) emails.add(clean)
      }
    }
    return [...emails]
  } catch {
    return []
  }
}

export async function getEnrolledFamilyCount(schoolId: string): Promise<number> {
  try {
    const db = createAdminClient()
    const { data, error } = await db
      .from('families')
      .select('email')
      .eq('school_id', schoolId)
      .eq('status', 'active')
      .limit(1000)
    if (error || !data) return 0
    const emails = new Set<string>()
    for (const row of data as { email?: unknown }[]) {
      if (typeof row.email === 'string') {
        const clean = row.email.trim().toLowerCase()
        if (clean.includes('@')) emails.add(clean)
      }
    }
    return emails.size
  } catch {
    return 0
  }
}

export async function listAllSchoolContacts(
  schoolId: string,
  externalSubscribers: ExternalContact[],
): Promise<DatabaseContact[]> {
  const byEmail = new Map<string, DatabaseContact>()

  try {
    const db = createAdminClient()
    const [familiesRes, inquiriesRes] = await Promise.all([
      db
        .from('families')
        .select('id, email, name')
        .eq('school_id', schoolId)
        .eq('status', 'active')
        .limit(1000),
      db
        .from('enrolment_applications')
        .select('id, parent_email, parent_first_name, parent_last_name')
        .eq('school_id', schoolId)
        .in('status', INQUIRY_STATUSES)
        .limit(1000),
    ])

    if (!familiesRes.error && Array.isArray(familiesRes.data)) {
      for (const row of familiesRes.data as Array<{ id?: unknown; email?: unknown; name?: unknown }>) {
        if (typeof row.email !== 'string') continue
        const email = row.email.trim().toLowerCase()
        if (!email.includes('@') || byEmail.has(email)) continue
        const name =
          typeof row.name === 'string' && row.name.trim()
            ? row.name.trim()
            : email.split('@')[0] || 'Enrolled Family'
        const id = typeof row.id === 'string' && row.id ? `family:${row.id}` : `family:${email}`
        byEmail.set(email, { id, name, email, category: 'Enrolled Family' })
      }
    }

    if (!inquiriesRes.error && Array.isArray(inquiriesRes.data)) {
      for (const row of inquiriesRes.data as Array<{
        id?: unknown
        parent_email?: unknown
        parent_first_name?: unknown
        parent_last_name?: unknown
      }>) {
        if (typeof row.parent_email !== 'string') continue
        const email = row.parent_email.trim().toLowerCase()
        if (!email.includes('@') || byEmail.has(email)) continue
        const first = typeof row.parent_first_name === 'string' ? row.parent_first_name.trim() : ''
        const last = typeof row.parent_last_name === 'string' ? row.parent_last_name.trim() : ''
        const fullName = [first, last].filter(Boolean).join(' ')
        const name = fullName || email.split('@')[0] || 'Prospective'
        const id = typeof row.id === 'string' && row.id ? `inquiry:${row.id}` : `inquiry:${email}`
        byEmail.set(email, { id, name, email, category: 'Prospective' })
      }
    }
  } catch {
    // Return whatever external contacts we have if Supabase is unreachable
  }

  for (const sub of externalSubscribers) {
    const email = sub.email.trim().toLowerCase()
    if (!email.includes('@') || byEmail.has(email)) continue
    byEmail.set(email, {
      id: `ext:${sub.id}`,
      name: sub.name,
      email,
      category: AUDIENCE_TAG_LABELS[sub.tag] ?? 'Subscriber',
    })
  }

  return [...byEmail.values()].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }))
}

export async function listSchoolSubscribers(schoolId: string): Promise<{
  subscribers: ExternalContact[]
  enrolledCount: number
  inquiryCount: number
}> {
  const [enrolledCount, inquiryEmails] = await Promise.all([
    getEnrolledFamilyCount(schoolId),
    getProspectiveInquiryEmails(schoolId),
  ])

  try {
    const db = createAdminClient()
    const { data, error } = await db.from('schools').select('module_visibility').eq('id', schoolId).maybeSingle()
    if (error || !data) {
      return {
        subscribers: fallbackStore.get(schoolId) ?? [],
        enrolledCount,
        inquiryCount: inquiryEmails.length,
      }
    }
    const mv = data.module_visibility as Record<string, unknown> | null
    const subscribers = parseStoredSubscribers(mv?.newsletter_subscribers)
    return { subscribers, enrolledCount, inquiryCount: inquiryEmails.length }
  } catch {
    return {
      subscribers: fallbackStore.get(schoolId) ?? [],
      enrolledCount,
      inquiryCount: inquiryEmails.length,
    }
  }
}

async function saveSchoolSubscribers(schoolId: string, subscribers: ExternalContact[]): Promise<ExternalContact[]> {
  const bounded = subscribers.slice(0, MAX_SUBSCRIBERS_PER_SCHOOL)
  fallbackStore.set(schoolId, bounded)

  try {
    const db = createAdminClient()
    const { data: row, error: readErr } = await db.from('schools').select('module_visibility').eq('id', schoolId).maybeSingle()
    if (readErr || !row) return bounded
    const current = row.module_visibility
    const base: Record<string, unknown> =
      current && typeof current === 'object' && !Array.isArray(current)
        ? { ...(current as Record<string, unknown>) }
        : { ...normalizeModuleVisibility(current) }

    if (bounded.length > 0) base.newsletter_subscribers = bounded
    else delete base.newsletter_subscribers

    await db.from('schools').update({ module_visibility: base }).eq('id', schoolId)
  } catch {
    // Fallback store already updated
  }
  return bounded
}

export async function upsertSchoolSubscribers(
  schoolId: string,
  incoming: Array<{ name: string; email: string; tag: ExternalAudienceTag }>,
  options?: { replace?: boolean },
): Promise<{ subscribers: ExternalContact[]; added: number; updated: number }> {
  const { subscribers: existing } = await listSchoolSubscribers(schoolId)
  const map = new Map<string, ExternalContact>()
  if (!options?.replace) {
    for (const s of existing) map.set(s.email.toLowerCase(), s)
  }

  let added = 0
  let updated = 0
  const now = new Date().toISOString()

  for (const item of incoming) {
    const email = item.email.trim().toLowerCase()
    if (!email || !email.includes('@')) continue
    const name = item.name.trim().slice(0, 120) || email.split('@')[0] || 'Subscriber'
    const tag = VALID_AUDIENCE_TAGS.includes(item.tag) ? item.tag : 'community'
    const prev = map.get(email)
    if (prev) {
      map.set(email, { ...prev, name, tag })
      updated += 1
    } else {
      map.set(email, { id: randomUUID(), name, email, tag, created_at: now })
      added += 1
    }
  }

  const next = [...map.values()].sort((a, b) => (b.created_at > a.created_at ? 1 : -1))
  const saved = await saveSchoolSubscribers(schoolId, next)
  return { subscribers: saved, added, updated }
}

export async function deleteSchoolSubscriber(schoolId: string, subscriberId: string): Promise<ExternalContact[]> {
  const { subscribers: existing } = await listSchoolSubscribers(schoolId)
  const next = existing.filter((s) => s.id !== subscriberId)
  return await saveSchoolSubscribers(schoolId, next)
}

function parseStoredAudienceGroups(raw: unknown): AudienceGroup[] {
  if (!Array.isArray(raw)) return []
  const out: AudienceGroup[] = []
  const seenIds = new Set<string>()
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue
    const r = item as Record<string, unknown>
    const name = typeof r.name === 'string' ? r.name.trim().slice(0, 80) : ''
    if (!name) continue
    const id = typeof r.id === 'string' && r.id.trim() ? r.id.trim() : randomUUID()
    if (seenIds.has(id)) continue
    seenIds.add(id)
    const description = typeof r.description === 'string' && r.description.trim() ? r.description.trim().slice(0, 240) : undefined
    const rawEmails = Array.isArray(r.members) ? r.members : Array.isArray(r.member_emails) ? r.member_emails : []
    const emails = [
      ...new Set(
        rawEmails
          .filter((e): e is string => typeof e === 'string')
          .map((e) => e.trim().toLowerCase())
          .filter((e) => e.includes('@')),
      ),
    ].slice(0, MAX_SUBSCRIBERS_PER_SCHOOL)
    const created_at = typeof r.created_at === 'string' && r.created_at ? r.created_at : new Date().toISOString()
    out.push({ id, name, ...(description ? { description } : {}), members: emails, created_at })
  }
  return out
}

export async function listSchoolAudienceGroups(schoolId: string): Promise<AudienceGroup[]> {
  try {
    const db = createAdminClient()
    const { data, error } = await db.from('schools').select('module_visibility').eq('id', schoolId).maybeSingle()
    if (error || !data) return fallbackGroupsStore.get(schoolId) ?? []
    const mv = data.module_visibility as Record<string, unknown> | null
    return parseStoredAudienceGroups(mv?.newsletter_audience_groups)
  } catch {
    return fallbackGroupsStore.get(schoolId) ?? []
  }
}

async function saveSchoolAudienceGroups(schoolId: string, groups: AudienceGroup[]): Promise<AudienceGroup[]> {
  const bounded = groups.slice(0, MAX_GROUPS_PER_SCHOOL)
  fallbackGroupsStore.set(schoolId, bounded)

  try {
    const db = createAdminClient()
    const { data: row, error: readErr } = await db.from('schools').select('module_visibility').eq('id', schoolId).maybeSingle()
    if (readErr || !row) return bounded
    const current = row.module_visibility
    const base: Record<string, unknown> =
      current && typeof current === 'object' && !Array.isArray(current)
        ? { ...(current as Record<string, unknown>) }
        : { ...normalizeModuleVisibility(current) }

    if (bounded.length > 0) base.newsletter_audience_groups = bounded
    else delete base.newsletter_audience_groups

    await db.from('schools').update({ module_visibility: base }).eq('id', schoolId)
  } catch {
    // Fallback store already updated
  }
  return bounded
}

export async function upsertSchoolAudienceGroup(
  schoolId: string,
  input: { id?: string; name: string; description?: string; members: string[] },
): Promise<AudienceGroup[]> {
  const existing = await listSchoolAudienceGroups(schoolId)
  const cleanName = input.name.trim().slice(0, 80)
  const cleanDesc = input.description?.trim().slice(0, 240)
  const cleanEmails = [
    ...new Set(
      input.members
        .map((e) => e.trim().toLowerCase())
        .filter((e) => e.includes('@')),
    ),
  ].slice(0, MAX_SUBSCRIBERS_PER_SCHOOL)

  const now = new Date().toISOString()
  const idx = input.id ? existing.findIndex((g) => g.id === input.id) : -1
  let next: AudienceGroup[]
  if (idx >= 0) {
    next = existing.map((g, i) =>
      i === idx
        ? {
            ...g,
            name: cleanName,
            ...(cleanDesc ? { description: cleanDesc } : {}),
            members: cleanEmails,
          }
        : g,
    )
  } else {
    const created: AudienceGroup = {
      id: randomUUID(),
      name: cleanName,
      ...(cleanDesc ? { description: cleanDesc } : {}),
      members: cleanEmails,
      created_at: now,
    }
    next = [created, ...existing]
  }
  return saveSchoolAudienceGroups(schoolId, next)
}

export async function deleteSchoolAudienceGroup(schoolId: string, groupId: string): Promise<AudienceGroup[]> {
  const existing = await listSchoolAudienceGroups(schoolId)
  const next = existing.filter((g) => g.id !== groupId)
  return saveSchoolAudienceGroups(schoolId, next)
}

export async function resolvePublicSchool(requestedSchoolId?: string | null): Promise<{
  id: string
  name: string
  logoUrl: string | null
} | null> {
  try {
    const db = createAdminClient()
    if (requestedSchoolId && UUID.test(requestedSchoolId)) {
      const { data } = await db.from('schools').select('id,name,logo_url').eq('id', requestedSchoolId).maybeSingle()
      if (data?.id) {
        return {
          id: data.id as string,
          name: typeof data.name === 'string' && data.name.trim() ? data.name.trim() : 'Our School',
          logoUrl: typeof data.logo_url === 'string' && data.logo_url.trim() ? data.logo_url.trim() : null,
        }
      }
    }
    const { data: first } = await db
      .from('schools')
      .select('id,name,logo_url')
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle()
    if (first?.id) {
      return {
        id: first.id as string,
        name: typeof first.name === 'string' && first.name.trim() ? first.name.trim() : 'Our School',
        logoUrl: typeof first.logo_url === 'string' && first.logo_url.trim() ? first.logo_url.trim() : null,
      }
    }
    return null
  } catch {
    return null
  }
}
