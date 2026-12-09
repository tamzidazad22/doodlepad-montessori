import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { isAdmitted, isMissingColumn } from '@/lib/admission-access'
import type { DailyFeedEntry } from '@/lib/daily-feed'
import { getParentFamilyIds } from '@/lib/families-server'

type FeedChild = { id: string; school_id: string }
type FeedRoom = { id: string; school_id: string; student_ids: string[] }

export async function getParentFeedChildren(admin: SupabaseClient, userId: string): Promise<FeedChild[]> {
  const familyIds = await getParentFamilyIds(admin, userId)
  if (!familyIds.length) return []

  const query = (columns: string) =>
    admin.from('students').select(columns).in('family_id', familyIds).eq('status', 'active')

  let result = await query('id,school_id,admission_status')
  if (isMissingColumn(result.error)) result = await query('id,school_id')
  if (result.error) return []

  return ((result.data ?? []) as unknown as Array<FeedChild & { admission_status?: unknown }>)
    .filter(isAdmitted)
}

export async function loadParentFeedEntries(
  admin: SupabaseClient,
  children: FeedChild[],
  filters: { classId?: string | null; date?: string | null } = {},
): Promise<DailyFeedEntry[]> {
  if (!children.length) return []

  const date = filters.date?.slice(0, 10)
  const dateStart = date ? new Date(`${date}T00:00:00.000Z`) : undefined
  if (dateStart && (Number.isNaN(dateStart.getTime()) || dateStart.toISOString().slice(0, 10) !== date)) return []
  const dateEnd = dateStart ? new Date(dateStart.getTime() + 86_400_000) : undefined

  const childrenBySchool = new Map<string, string[]>()
  for (const child of children) {
    if (!child.id || !child.school_id) continue
    const peers = childrenBySchool.get(child.school_id) || []
    childrenBySchool.set(child.school_id, [...peers, child.id])
  }

  const entriesBySchool = await Promise.all([...childrenBySchool].map(async ([schoolId, childIds]) => {
    let roomQuery = admin.from('school_classes')
      .select('id,school_id,student_ids')
      .eq('school_id', schoolId)
      .eq('archived', false)
      .overlaps('student_ids', childIds)
    if (filters.classId) roomQuery = roomQuery.eq('id', filters.classId)

    const { data: rooms, error: roomError } = await roomQuery
    const roomChildren = new Map<string, string[]>()
    for (const room of (roomError ? [] : rooms || []) as FeedRoom[]) {
      if (room.school_id !== schoolId || !Array.isArray(room.student_ids)) continue
      const memberIds = childIds.filter((id) => room.student_ids.includes(id))
      if (memberIds.length) roomChildren.set(room.id, memberIds)
    }

    const feedQuery = () => {
      let query = admin.from('daily_feed_entries').select('*').eq('school_id', schoolId)
      if (filters.classId) query = query.eq('class_id', filters.classId)
      if (dateStart && dateEnd) query = query.gte('timestamp', dateStart.toISOString()).lt('timestamp', dateEnd.toISOString())
      return query.order('timestamp', { ascending: false }).limit(200)
    }

    const [individual, group] = await Promise.all([
      feedQuery().overlaps('student_ids', childIds),
      roomChildren.size
        // The database uses an empty UUID array for class-wide posts.
        ? feedQuery().in('class_id', [...roomChildren.keys()]).filter('student_ids', 'eq', '{}')
        : null,
    ])

    return [
      ...(individual.error ? [] : individual.data || []),
      ...(group && !group.error ? group.data || [] : []),
    ].flatMap((entry: DailyFeedEntry) => {
      if (entry.school_id !== schoolId || !Array.isArray(entry.student_ids)) return []
      if (filters.classId && entry.class_id !== filters.classId) return []
      const recipients = entry.student_ids.length
        ? childIds.filter((id) => entry.student_ids.includes(id))
        : roomChildren.get(entry.class_id) || []
      // Redact other children tagged in a shared entry, and narrow room-wide posts to siblings in that room.
      return recipients.length ? [{ ...entry, student_ids: recipients }] : []
    })
  }))

  return entriesBySchool.flat()
    .sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp))
    .slice(0, 200)
}
