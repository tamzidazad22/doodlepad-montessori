import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireOperatorSchool } from '@/lib/auth/operator'
import { parseAnnouncement } from '@/lib/announcements'

export async function GET() {
  const access = await requireOperatorSchool()
  if ('error' in access) return NextResponse.json({ error: access.error }, { status: access.status })

  const { data, error } = await createAdminClient()
    .from('announcements')
    .select('*')
    .eq('school_id', access.schoolId)
    .order('is_pinned', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(100)
  if (error) return NextResponse.json({ error: 'Announcements could not be loaded.' }, { status: 503 })
  return NextResponse.json({ announcements: data || [] })
}

export async function POST(req: NextRequest) {
  const access = await requireOperatorSchool()
  if ('error' in access) return NextResponse.json({ error: access.error }, { status: access.status })

  const parsed = parseAnnouncement(await req.json().catch(() => null))
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })

  const { data, error } = await createAdminClient()
    .from('announcements')
    .insert({ ...parsed.value, school_id: access.schoolId })
    .select()
    .single()
  if (error) return NextResponse.json({ error: 'The announcement could not be saved.' }, { status: 500 })
  return NextResponse.json({ announcement: data })
}

/** Edit an announcement, pin or unpin it, or set or clear its end date. */
export async function PATCH(req: NextRequest) {
  const access = await requireOperatorSchool()
  if ('error' in access) return NextResponse.json({ error: access.error }, { status: access.status })

  const id = new URL(req.url).searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 })
  const parsed = parseAnnouncement(await req.json().catch(() => null), { partial: true })
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })
  if (Object.keys(parsed.value).length === 0)
    return NextResponse.json({ error: 'Nothing to change.' }, { status: 400 })

  const { data, error } = await createAdminClient()
    .from('announcements')
    .update(parsed.value)
    .eq('id', id)
    .eq('school_id', access.schoolId)
    .select()
    .maybeSingle()
  if (error) return NextResponse.json({ error: 'The announcement could not be saved.' }, { status: 500 })
  if (!data) return NextResponse.json({ error: 'Announcement not found.' }, { status: 404 })
  return NextResponse.json({ announcement: data })
}

export async function DELETE(req: NextRequest) {
  const access = await requireOperatorSchool()
  if ('error' in access) return NextResponse.json({ error: access.error }, { status: access.status })

  const id = new URL(req.url).searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 })

  const { error } = await createAdminClient()
    .from('announcements')
    .delete()
    .eq('id', id)
    .eq('school_id', access.schoolId)
  if (error) return NextResponse.json({ error: 'The announcement could not be deleted.' }, { status: 500 })
  return NextResponse.json({ success: true })
}
