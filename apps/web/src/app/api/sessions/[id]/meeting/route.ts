import 'server-only'
import { NextRequest, NextResponse } from 'next/server'
import { workflowAccess } from '@/lib/workflow-access'
import { createAdminClient } from '@/lib/supabase/admin'

type SessionRow = {
  id: string
  school_id: string
  class_id: string
  student_ids: string[] | null
  guide_ids: string[] | null
  starts_at: string | null
  ends_at: string | null
  activity_snapshot: Record<string, unknown> | null
  private_notes: string | null
}

function isWithinSessionMeetingWindow(startsAt?: string | null, endsAt?: string | null): boolean {
  if (!startsAt) return false
  const now = Date.now()
  const start = new Date(startsAt).getTime()
  if (isNaN(start)) return false
  const windowStart = start - 15 * 60 * 1000 // 15 mins before starts_at

  let windowEnd: number
  if (endsAt) {
    const end = new Date(endsAt).getTime()
    if (!isNaN(end)) {
      windowEnd = end + 30 * 60 * 1000 // 30 mins after ends_at
    } else {
      windowEnd = start + (60 + 30) * 60 * 1000
    }
  } else {
    windowEnd = start + (60 + 30) * 60 * 1000
  }

  return now >= windowStart && now <= windowEnd
}

function resolveSessionMeetingUrl(session: SessionRow): string | null {
  const snap = (session.activity_snapshot ?? {}) as Record<string, unknown>
  if (snap.meeting_url === null) return null
  if (typeof snap.meeting_url === 'string' && snap.meeting_url.trim() && !snap.meeting_url.includes('jit.si')) {
    return snap.meeting_url.trim()
  }
  const resources = Array.isArray(snap.resources) ? snap.resources : []
  for (const r of resources) {
    if (r && typeof r === 'object' && typeof (r as any).url === 'string') {
      const u = ((r as any).url as string).trim()
      if (/(meet\.google\.com|zoom\.us|teams\.microsoft\.com)/i.test(u) || /^https?:\/\//i.test(u)) {
        return u
      }
    }
  }
  if (typeof session.private_notes === 'string' && session.private_notes) {
    const match = session.private_notes.match(/(https?:\/\/(?:meet\.google\.com|zoom\.us\/j|teams\.microsoft\.com\/l)[^\s]*)/i)
    if (match) return match[1]
  }
  return null
}

function generateMeetUrl(): string {
  const rand = (n: number) =>
    Array.from({ length: n }, () => 'abcdefghijklmnopqrstuvwxyz'[Math.floor(Math.random() * 26)]).join('')
  return `https://meet.google.com/${rand(3)}-${rand(4)}-${rand(3)}`
}

async function fetchSession(sessionId: string): Promise<SessionRow | null> {
  const admin = createAdminClient()
  const { data, error } = await admin
    .from('learning_sessions')
    .select('id,school_id,class_id,student_ids,guide_ids,starts_at,ends_at,activity_snapshot,private_notes')
    .eq('id', sessionId)
    .maybeSingle()
  if (error) throw error
  return data as SessionRow | null
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: sessionId } = await context.params
    const a = await workflowAccess()
    if ('error' in a) return NextResponse.json({ error: a.error }, { status: a.status as number })

    const session = await fetchSession(sessionId)
    if (!session) return NextResponse.json({ error: 'Session not found.' }, { status: 404 })

    const snap = (session.activity_snapshot ?? {}) as Record<string, unknown>
    let configuredUrl = resolveSessionMeetingUrl(session)
    if (!configuredUrl && session.class_id) {
      const admin = createAdminClient()
      const { data: cls } = await admin
        .from('school_classes')
        .select('meet_url')
        .eq('id', session.class_id)
        .maybeSingle()
      if (cls && typeof (cls as any).meet_url === 'string' && (cls as any).meet_url.trim()) {
        configuredUrl = (cls as any).meet_url.trim()
      }
    }
    const effectiveUrl = (snap.meeting_url as string) || configuredUrl || null

    if (a.role === 'student') {
      let studentInClass = false
      if (session.class_id) {
        // Authorize student if enrolled via student?.class_id or school_classes.student_ids
        const studentClassId = (a.student as { class_id?: string | null } | undefined)?.class_id
        if (studentClassId === session.class_id) {
          studentInClass = true
        } else {
          const admin = createAdminClient()
          const { data: cls } = await admin
            .from('school_classes')
            .select('student_ids')
            .eq('id', session.class_id)
            .maybeSingle()
          if (cls && Array.isArray(cls.student_ids) && cls.student_ids.includes(a.student!.id)) {
            studentInClass = true
          }
        }
      }

      const hasAccess =
        session.school_id === a.student!.school_id &&
        (
          (session.student_ids ?? []).includes(a.student!.id) ||
          studentInClass ||
          !session.student_ids ||
          session.student_ids.length === 0
        )

      if (!hasAccess) {
        return NextResponse.json({ error: 'Access denied.' }, { status: 403 })
      }

      const isWithinMeetingWindow = isWithinSessionMeetingWindow(session.starts_at, session.ends_at)
      const isJoinable = Boolean(snap.meeting_active) || (Boolean(effectiveUrl) && isWithinMeetingWindow)

      if (!isJoinable) {
        return NextResponse.json({ active: false, meet_url: null, message: 'Online Session has not started yet.' })
      }
      return NextResponse.json({ active: true, meet_url: effectiveUrl, label: 'Online Session' })
    }

    if (a.role === 'parent') {
      const studentIds = session.student_ids ?? []
      const hasChild = a.studentIds.some((id) => studentIds.includes(id)) || studentIds.length === 0
      if (!hasChild) return NextResponse.json({ error: 'Access denied.' }, { status: 403 })
      const isWithinMeetingWindow = isWithinSessionMeetingWindow(session.starts_at, session.ends_at)
      const isJoinable = Boolean(snap.meeting_active) || (Boolean(effectiveUrl) && isWithinMeetingWindow)
      if (!isJoinable) {
        return NextResponse.json({ active: false, meet_url: null, message: 'Online Session has not started yet.' })
      }
      return NextResponse.json({ active: true, meet_url: effectiveUrl, label: 'Online Session' })
    }

    if (!a.schoolIds.includes(session.school_id)) {
      return NextResponse.json({ error: 'Access denied.' }, { status: 403 })
    }

    const isWithinMeetingWindow = isWithinSessionMeetingWindow(session.starts_at, session.ends_at)
    const isJoinable = Boolean(snap.meeting_active) || (Boolean(effectiveUrl) && isWithinMeetingWindow)

    return NextResponse.json({
      active: isJoinable,
      meet_url: effectiveUrl,
      configured_url: configuredUrl,
    })
  } catch {
    return NextResponse.json({ error: 'Could not load session meeting status.' }, { status: 500 })
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: sessionId } = await context.params
    const a = await workflowAccess()
    if ('error' in a) return NextResponse.json({ error: a.error }, { status: a.status as number })

    if (a.role === 'student' || a.role === 'parent') {
      return NextResponse.json({ error: 'Only teachers can manage online sessions.' }, { status: 403 })
    }

    const session = await fetchSession(sessionId)
    if (!session) return NextResponse.json({ error: 'Session not found.' }, { status: 404 })

    if (!a.schoolIds.includes(session.school_id)) {
      return NextResponse.json({ error: 'Access denied.' }, { status: 403 })
    }

    if (a.role === 'teacher_guide') {
      const guideIds = session.guide_ids ?? []
      const teachesClass = a.classes.some((c) => c.id === session.class_id)
      if (!guideIds.includes(a.user.id) && !teachesClass) {
        return NextResponse.json({ error: 'Access denied.' }, { status: 403 })
      }
    }

    let body: { action?: unknown; meet_url?: unknown }
    try {
      body = (await req.json()) as { action?: unknown; meet_url?: unknown }
    } catch {
      return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 })
    }

    const { action, meet_url } = body
    if (action !== 'start' && action !== 'end') {
      return NextResponse.json({ error: 'action must be "start" or "end".' }, { status: 400 })
    }

    const admin = createAdminClient()
    const snap = (session.activity_snapshot ?? {}) as Record<string, unknown>

    if (action === 'start') {
      let rawUrl = typeof meet_url === 'string' ? meet_url.trim() : ''
      if (rawUrl && !/^https?:\/\//i.test(rawUrl)) {
        rawUrl = `https://${rawUrl}`
      }
      const existingUrl =
        typeof snap.meeting_url === 'string' && !snap.meeting_url.includes('jit.si')
          ? snap.meeting_url.trim()
          : resolveSessionMeetingUrl(session) || ''
      const effectiveUrl = rawUrl || existingUrl || generateMeetUrl()

      const newSnap = {
        ...snap,
        meeting_active: true,
        meeting_url: effectiveUrl,
        meeting_started_at: new Date().toISOString(),
      }
      const { error } = await admin
        .from('learning_sessions')
        .update({ activity_snapshot: newSnap })
        .eq('id', sessionId)
        .eq('school_id', session.school_id)
      if (error) throw error
      return NextResponse.json({ ok: true, active: true, meet_url: effectiveUrl })
    }

    if (action === 'end') {
      const clearLink = meet_url === ''
      const newSnap: Record<string, unknown> = {
        ...snap,
        meeting_active: false,
        meeting_ended_at: new Date().toISOString(),
      }
      if (clearLink) {
        // A null link suppresses legacy links without rewriting the session's notes or resources.
        newSnap.meeting_url = null
        delete newSnap.meeting_started_at
        delete newSnap.meeting_ended_at
      }
      const { error } = await admin
        .from('learning_sessions')
        .update({ activity_snapshot: newSnap })
        .eq('id', sessionId)
        .eq('school_id', session.school_id)
      if (error) throw error
      const preservedUrl = clearLink ? null : (newSnap.meeting_url as string) || resolveSessionMeetingUrl(session)
      return NextResponse.json({ ok: true, active: false, meet_url: preservedUrl })
    }
  } catch {
    return NextResponse.json({ error: 'Could not update session meeting status.' }, { status: 500 })
  }
}
