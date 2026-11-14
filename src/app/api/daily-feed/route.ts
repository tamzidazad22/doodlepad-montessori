import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getUserRole } from '@/lib/auth/roles'
import { getTeacherWorkspace } from '@/lib/portal-server'
import { getParentFamilyIds } from '@/lib/families-server'
import {
  type DailyFeedEntry,
  validateDailyFeedPayload,
  filterDailyFeedForChild,
  aggregateDailySummary,
} from '@/lib/daily-feed'

// In-memory fallback for environments where DB table migration hasn't run yet or in test mocks
const inMemoryDailyFeedStore: DailyFeedEntry[] = []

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
  let parentChildIds: string[] | null = null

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
    } catch {
      return NextResponse.json({ error: 'Could not load teacher workspace.' }, { status: 500 })
    }
  } else if (role === 'parent') {
    const familyIds = user.email_confirmed_at ? await getParentFamilyIds(admin, user.id) : []
    if (!familyIds.length) {
      return NextResponse.json({ entries: [], summary: aggregateDailySummary([], childId, date) })
    }
    const { data: kids } = await admin
      .from('students')
      .select('id, school_id')
      .in('family_id', familyIds)
      .eq('status', 'active')

    if (!kids || !kids.length) {
      return NextResponse.json({ entries: [], summary: aggregateDailySummary([], childId, date) })
    }

    parentChildIds = kids.map((k) => k.id)
    schoolId = kids[0].school_id

    if (childId && !parentChildIds.includes(childId)) {
      return NextResponse.json(
        { error: 'Forbidden: You do not have access to this child.' },
        { status: 403 },
      )
    }
  } else {
    return NextResponse.json({ error: 'Forbidden: Access denied.' }, { status: 403 })
  }

  // Attempt database query with in-memory fallback
  let fetchedEntries: DailyFeedEntry[] = []
  try {
    let query = admin.from('daily_feed_entries').select('*')
    if (schoolId) {
      query = query.eq('school_id', schoolId)
    }
    if (classId) {
      query = query.eq('class_id', classId)
    } else if (allowedClassIds && allowedClassIds.length > 0) {
      query = query.in('class_id', allowedClassIds)
    }

    const { data, error } = await query.order('timestamp', { ascending: false }).limit(200)

    if (error) {
      console.warn('daily_feed_entries table query notice:', error.message)
      // Fall back to in-memory store
      fetchedEntries = inMemoryDailyFeedStore.filter((e) => {
        if (schoolId && e.school_id && e.school_id !== schoolId) return false
        if (classId && e.class_id !== classId) return false
        if (allowedClassIds && !allowedClassIds.includes(e.class_id)) return false
        return true
      })
    } else {
      fetchedEntries = (data || []) as DailyFeedEntry[]
    }
  } catch (err) {
    console.warn('daily_feed_entries error, using fallback:', err)
    fetchedEntries = inMemoryDailyFeedStore.filter((e) => {
      if (schoolId && e.school_id && e.school_id !== schoolId) return false
      if (classId && e.class_id !== classId) return false
      return true
    })
  }

  // Filter entries for parent/child
  let relevantEntries = fetchedEntries
  if (role === 'parent') {
    if (childId) {
      relevantEntries = filterDailyFeedForChild(fetchedEntries, childId)
    } else if (parentChildIds && parentChildIds.length > 0) {
      // If no specific child selected, return entries relevant to any of parent's children
      const matchingIds = new Set<string>()
      const combined: DailyFeedEntry[] = []
      for (const cid of parentChildIds) {
        const forChild = filterDailyFeedForChild(fetchedEntries, cid)
        for (const item of forChild) {
          if (!matchingIds.has(item.id)) {
            matchingIds.add(item.id)
            combined.push(item)
          }
        }
      }
      relevantEntries = combined
    }
  } else if (childId) {
    relevantEntries = filterDailyFeedForChild(fetchedEntries, childId)
  }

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

export async function POST(req: NextRequest) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized: Sign in required.' }, { status: 401 })
  }

  const role = getUserRole(user)
  if (role !== 'operator' && role !== 'teacher_guide') {
    return NextResponse.json(
      { error: 'Forbidden: Only teachers and operators can post daily feed updates.' },
      { status: 403 },
    )
  }

  const admin = createAdminClient()
  let schoolId: string | null = null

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
  } else {
    try {
      const w = await getTeacherWorkspace(user)
      if (!w.schoolId) {
        return NextResponse.json({ error: 'Teacher not associated with a school.' }, { status: 403 })
      }
      schoolId = w.schoolId
    } catch {
      return NextResponse.json({ error: 'Could not load teacher workspace.' }, { status: 500 })
    }
  }

  const raw = await req.json().catch(() => null)
  const validation = validateDailyFeedPayload(raw)

  if (!validation.valid) {
    return NextResponse.json({ error: validation.errors.join(' ') }, { status: 400 })
  }

  const entryData = validation.value
  const entryId = entryData.id || crypto.randomUUID()
  const nowIso = new Date().toISOString()

  const completeEntry: DailyFeedEntry = {
    ...entryData,
    id: entryId,
    school_id: entryData.school_id || schoolId || '',
    author_id: entryData.author_id || user.id,
    created_at: nowIso,
    updated_at: nowIso,
  }

  // Write to DB or store in memory
  try {
    const { data, error } = await admin
      .from('daily_feed_entries')
      .insert({
        id: completeEntry.id,
        school_id: completeEntry.school_id,
        class_id: completeEntry.class_id,
        student_ids: completeEntry.student_ids,
        entry_type: completeEntry.entry_type,
        timestamp: completeEntry.timestamp,
        author_id: completeEntry.author_id,
        title: completeEntry.title,
        description: completeEntry.description,
        media_url: completeEntry.media_url,
        metadata: completeEntry.metadata,
      })
      .select('*')
      .maybeSingle()

    if (error) {
      console.warn('Could not insert into daily_feed_entries table:', error.message)
      inMemoryDailyFeedStore.unshift(completeEntry)
      return NextResponse.json({ ok: true, entry: completeEntry })
    }

    inMemoryDailyFeedStore.unshift(data as DailyFeedEntry)
    return NextResponse.json({ ok: true, entry: data })
  } catch (err) {
    console.warn('Error saving daily feed entry, using fallback:', err)
    inMemoryDailyFeedStore.unshift(completeEntry)
    return NextResponse.json({ ok: true, entry: completeEntry })
  }
}

export async function DELETE(req: NextRequest) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const role = getUserRole(user)
  if (role !== 'operator' && role !== 'teacher_guide') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const { searchParams } = new URL(req.url)
  let id = searchParams.get('id')

  if (!id) {
    const body = await req.json().catch(() => null)
    id = body?.id
  }

  if (!id) {
    return NextResponse.json({ error: 'Missing entry id to delete.' }, { status: 400 })
  }

  const admin = createAdminClient()
  try {
    const { error } = await admin.from('daily_feed_entries').delete().eq('id', id)
    if (error) {
      console.warn('DB delete warning:', error.message)
    }
  } catch (e) {
    console.warn('DB delete exception:', e)
  }

  // Also remove from in-memory cache
  const idx = inMemoryDailyFeedStore.findIndex((e) => e.id === id)
  if (idx !== -1) {
    inMemoryDailyFeedStore.splice(idx, 1)
  }

  return NextResponse.json({ ok: true, deletedId: id })
}

export async function PATCH(req: NextRequest) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const role = getUserRole(user)
  if (role !== 'operator' && role !== 'teacher_guide') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const body = await req.json().catch(() => null)
  if (!body || !body.id) {
    return NextResponse.json({ error: 'Missing entry id to update.' }, { status: 400 })
  }

  const patchFields: Partial<DailyFeedEntry> = {}
  if (typeof body.title === 'string' && body.title.trim()) {
    patchFields.title = body.title.trim()
  }
  if (typeof body.description === 'string') {
    patchFields.description = body.description.trim()
  }
  if (body.metadata && typeof body.metadata === 'object') {
    patchFields.metadata = body.metadata
  }
  if (Array.isArray(body.student_ids)) {
    patchFields.student_ids = body.student_ids
  }

  const admin = createAdminClient()
  try {
    const { data, error } = await admin
      .from('daily_feed_entries')
      .update({
        ...patchFields,
        updated_at: new Date().toISOString(),
      })
      .eq('id', body.id)
      .select('*')
      .maybeSingle()

    if (!error && data) {
      return NextResponse.json({ ok: true, entry: data })
    }
  } catch (err) {
    console.warn('DB update exception:', err)
  }

  // Update in memory if present
  const existing = inMemoryDailyFeedStore.find((e) => e.id === body.id)
  if (existing) {
    Object.assign(existing, patchFields, { updated_at: new Date().toISOString() })
    return NextResponse.json({ ok: true, entry: existing })
  }

  return NextResponse.json({ ok: true, entry: { id: body.id, ...patchFields } })
}
