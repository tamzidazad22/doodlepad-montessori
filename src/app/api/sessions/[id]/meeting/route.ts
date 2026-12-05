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
  activity_snapshot: Record<string, unknown> | null
}

function randLetters(n: number): string {
  return Math.random().toString(36).substring(2, 2 + n).padEnd(n, 'a')
}

function generateMeetUrl(): string {
  return `https://meet.google.com/${randLetters(3)}-${randLetters(4)}-${randLetters(3)}`
}

async function fetchSession(sessionId: string): Promise<SessionRow | null> {
  const admin = createAdminClient()
  const { data, error } = await admin
    .from('learning_sessions')
    .select('id,school_id,class_id,student_ids,guide_ids,activity_snapshot')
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

    if (a.role === 'student') {
      if (
        session.school_id !== a.student!.school_id ||
        !(session.student_ids ?? []).includes(a.student!.id)
      ) {
        return NextResponse.json({ error: 'Access denied.' }, { status: 403 })
      }
      if (snap.meeting_active !== true) {
        return NextResponse.json({ active: false, meet_url: null, message: 'Online Session has not started yet.' })
      }
      return NextResponse.json({ active: true, meet_url: (snap.meeting_url as string) || null, label: 'Online Session' })
    }

    if (a.role === 'parent') {
      const studentIds = session.student_ids ?? []
      const hasChild = a.studentIds.some((id) => studentIds.includes(id))
      if (!hasChild) return NextResponse.json({ error: 'Access denied.' }, { status: 403 })
      if (snap.meeting_active !== true) {
        return NextResponse.json({ active: false, meet_url: null, message: 'Online Session has not started yet.' })
      }
      return NextResponse.json({ active: true, meet_url: (snap.meeting_url as string) || null, label: 'Online Session' })
    }

    if (!a.schoolIds.includes(session.school_id)) {
      return NextResponse.json({ error: 'Access denied.' }, { status: 403 })
    }

    return NextResponse.json({
      active: Boolean(snap.meeting_active),
      meet_url: (snap.meeting_url as string) || null,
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
      const effectiveUrl =
        (typeof meet_url === 'string' && meet_url.trim())
          ? meet_url.trim()
          : (typeof snap.meeting_url === 'string' && snap.meeting_url)
            ? snap.meeting_url
            : generateMeetUrl()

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
      const newSnap = {
        ...snap,
        meeting_active: false,
        meeting_ended_at: new Date().toISOString(),
      }
      const { error } = await admin
        .from('learning_sessions')
        .update({ activity_snapshot: newSnap })
        .eq('id', sessionId)
        .eq('school_id', session.school_id)
      if (error) throw error
      return NextResponse.json({ ok: true, active: false })
    }
  } catch {
    return NextResponse.json({ error: 'Could not update session meeting status.' }, { status: 500 })
  }
}
