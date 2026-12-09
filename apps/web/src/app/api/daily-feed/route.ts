import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getUserRole } from '@/lib/auth/roles'
import { getTeacherWorkspace } from '@/lib/portal-server'
import { getParentFeedChildren, loadParentFeedEntries } from '@/lib/parent-feed-server'
import {
  type DailyFeedEntry,
  validateDailyFeedPayload,
  filterDailyFeedForChild,
  aggregateDailySummary,
} from '@/lib/daily-feed'

export async function GET(req: NextRequest) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized: Sign in required.' }, { status: 401 })
  }

  const role = getUserRole(user)
  const { searchParams } = new URL(req.url)
  const classId = searchParams.get('classId')?.trim() || null
  const childId = searchParams.get('childId')?.trim() || null
  const date = searchParams.get('date')?.trim() || null

  const admin = createAdminClient()
  let schoolId: string | null = null
  let allowedClassIds: string[] | null = null

  if (role === 'operator') {
    const { data: school } = await admin
      .from('schools')
      .select('id')
      .eq('operator_id', user.id)
      .maybeSingle()
    if (!school) {
      return NextResponse.json({ error: 'School not found.' }, { status: 404 })
    }
    schoolId = school.id
  } else if (role === 'teacher_guide') {
    try {
      const w = await getTeacherWorkspace(user)
      if (!w.schoolId) {
        return NextResponse.json({ error: 'Teacher not associated with a school.' }, { status: 403 })
      }
      schoolId = w.schoolId
      allowedClassIds = w.classes.map((c) => c.id)

      if (classId && !allowedClassIds.includes(classId)) {
        return NextResponse.json(
          { error: 'Forbidden: You are not assigned to this class.' },
          { status: 403 },
        )
      }
      if (!allowedClassIds.length) {
        return NextResponse.json({ entries: [], summary: aggregateDailySummary([], childId, date) })
      }
    } catch {
      return NextResponse.json({ error: 'Could not load teacher workspace.' }, { status: 500 })
    }
  } else if (role === 'parent') {
    try {
      const children = user.email_confirmed_at ? await getParentFeedChildren(admin, user.id) : []
      const selectedChild = childId && childId !== 'all' ? childId : null
      const allowedChildren = selectedChild ? children.filter((child) => child.id === selectedChild) : children
      if (selectedChild && children.length && !allowedChildren.length) {
        return NextResponse.json(
          { error: 'Forbidden: You do not have access to this child.' },
          { status: 403 },
        )
      }
      const entries = await loadParentFeedEntries(admin, allowedChildren, { classId, date })
      return NextResponse.json({ entries, summary: aggregateDailySummary(entries, selectedChild, date) })
    } catch {
      return NextResponse.json({ error: 'Could not load the family feed.' }, { status: 500 })
    }
  } else {
    return NextResponse.json({ error: 'Forbidden: Access denied.' }, { status: 403 })
  }

  let fetchedEntries: DailyFeedEntry[] = []
  try {
    let query = admin.from('daily_feed_entries').select('*').eq('school_id', schoolId)
    if (classId) {
      query = query.eq('class_id', classId)
    } else if (allowedClassIds) {
      query = query.in('class_id', allowedClassIds)
    }

    const { data, error } = await query.order('timestamp', { ascending: false }).limit(200)
    if (error) return NextResponse.json({ error: 'Could not load the daily feed.' }, { status: 500 })
    fetchedEntries = (data || []) as DailyFeedEntry[]
  } catch {
    return NextResponse.json({ error: 'Could not load the daily feed.' }, { status: 500 })
  }

  let relevantEntries = childId ? filterDailyFeedForChild(fetchedEntries, childId) : fetchedEntries

  // Filter by date if specified
  if (date) {
    const targetDate = date.slice(0, 10)
    relevantEntries = relevantEntries.filter((e) => e.timestamp && e.timestamp.slice(0, 10) === targetDate)
  }

  // Compute summary
  const summary = aggregateDailySummary(relevantEntries, childId, date)

  return NextResponse.json({
    entries: relevantEntries,
    summary,
  })
}

const feedError = (error: string, status: number) => NextResponse.json({ error }, { status })

async function getFeedWriter() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { response: feedError('Sign in required.', 401) }

  const role = getUserRole(user)
  if (role !== 'operator' && role !== 'teacher_guide') {
    return { response: feedError('Only operators and assigned staff can update the room log.', 403) }
  }

  const admin = createAdminClient()
  let schoolId: string
  let assignedClasses: Set<string> | null = null
  if (role === 'teacher_guide') {
    const workspace = await getTeacherWorkspace(user)
    if (!workspace.schoolId) return { response: feedError('School not found.', 404) }
    schoolId = workspace.schoolId
    assignedClasses = new Set(workspace.classes.map((room) => room.id))
  } else {
    const { data, error } = await admin.from('schools').select('id').eq('operator_id', user.id).maybeSingle()
    if (error) throw new Error('School lookup failed')
    if (!data) return { response: feedError('School not found.', 404) }
    schoolId = data.id
  }

  async function getRoom(classId: string) {
    if (assignedClasses && !assignedClasses.has(classId)) return null
    const { data, error } = await admin.from('school_classes').select('id,student_ids')
      .eq('school_id', schoolId).eq('id', classId).eq('archived', false).maybeSingle()
    if (error) throw new Error('Room lookup failed')
    return data
  }

  async function getEntryRoom(entryId: string) {
    const { data, error } = await admin.from('daily_feed_entries').select('class_id')
      .eq('school_id', schoolId).eq('id', entryId).maybeSingle()
    if (error) throw new Error('Entry lookup failed')
    return data ? getRoom(data.class_id) : null
  }

  return { admin, schoolId, authorId: user.id, getRoom, getEntryRoom, response: undefined }
}

function isRosterSelection(studentIds: unknown, roster: string[]): studentIds is string[] {
  return Array.isArray(studentIds) && studentIds.every((id) => typeof id === 'string' && roster.includes(id))
}

export async function POST(req: NextRequest) {
  try {
    const writer = await getFeedWriter()
    if (writer.response) return writer.response

    const raw = await req.json().catch(() => null)
    const validation = validateDailyFeedPayload(raw)
    if (!validation.valid) return feedError(validation.errors.join(' '), 400)

    const entry = validation.value
    const room = await writer.getRoom(entry.class_id)
    if (!room) return feedError('Room not found.', 404)
    if (!isRosterSelection(raw.student_ids === undefined ? [] : raw.student_ids, room.student_ids || [])) {
      return feedError('Choose children from the room roster.', 400)
    }

    const { data, error } = await writer.admin.from('daily_feed_entries').insert({
      ...entry,
      school_id: writer.schoolId,
      author_id: writer.authorId,
    }).select('*').maybeSingle()
    if (error || !data) return feedError('Could not save the room log entry.', 500)
    return NextResponse.json({ ok: true, entry: data })
  } catch {
    return feedError('Could not save the room log entry.', 500)
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const writer = await getFeedWriter()
    if (writer.response) return writer.response

    const { searchParams } = new URL(req.url)
    const body = searchParams.has('id') ? null : await req.json().catch(() => null)
    const id = searchParams.get('id') ?? body?.id
    if (typeof id !== 'string' || !id.trim()) return feedError('Missing entry id to delete.', 400)

    const room = await writer.getEntryRoom(id)
    if (!room) return feedError('Room log entry not found.', 404)

    const { data, error } = await writer.admin.from('daily_feed_entries').delete()
      .eq('school_id', writer.schoolId).eq('class_id', room.id).eq('id', id).select('id').maybeSingle()
    if (error) return feedError('Could not delete the room log entry.', 500)
    if (!data) return feedError('Room log entry not found.', 404)
    return NextResponse.json({ ok: true, deletedId: data.id })
  } catch {
    return feedError('Could not delete the room log entry.', 500)
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const writer = await getFeedWriter()
    if (writer.response) return writer.response

    const body = await req.json().catch(() => null)
    const id = body?.id
    if (typeof id !== 'string' || !id.trim()) return feedError('Missing entry id to update.', 400)

    const room = await writer.getEntryRoom(id)
    if (!room) return feedError('Room log entry not found.', 404)

    const fields: Partial<DailyFeedEntry> = {}
    if (typeof body.title === 'string' && body.title.trim()) fields.title = body.title.trim()
    if (typeof body.description === 'string') fields.description = body.description.trim()
    if (body.metadata && typeof body.metadata === 'object' && !Array.isArray(body.metadata)) fields.metadata = body.metadata
    if (body.student_ids !== undefined) {
      if (!isRosterSelection(body.student_ids, room.student_ids || [])) {
        return feedError('Choose children from the room roster.', 400)
      }
      fields.student_ids = body.student_ids
    }

    const { data, error } = await writer.admin.from('daily_feed_entries')
      .update({ ...fields, updated_at: new Date().toISOString() })
      .eq('school_id', writer.schoolId).eq('class_id', room.id).eq('id', id).select('*').maybeSingle()
    if (error) return feedError('Could not update the room log entry.', 500)
    if (!data) return feedError('Room log entry not found.', 404)
    return NextResponse.json({ ok: true, entry: data })
  } catch {
    return feedError('Could not update the room log entry.', 500)
  }
}
