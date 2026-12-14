import { NextRequest, NextResponse } from 'next/server'
import { workflowAccess } from '@/lib/workflow-access'
import { canAccessEvidenceFile } from '@/lib/gradebook-access'
import { listScoresWithEvidenceFile } from '@/lib/gradebook-server'
import type { LearningSession, LearningWork } from '@/lib/learning-workflow'
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const a = await workflowAccess()
    if ('error' in a) return NextResponse.json({ error: a.error }, { status: a.status })
    const { id } = await params
    const { data: file } = await a.db
      .from('learning_files')
      .select('*')
      .eq('id', id)
      .in('school_id', a.schoolIds)
      .maybeSingle()
    if (!file) return NextResponse.json({ error: 'File not found.' }, { status: 404 })
    // Families only ever open a file attached as evidence to their own child's score (GB-4).
    let allowed =
      a.role !== 'parent' &&
      (a.role === 'operator' ||
        file.uploaded_by === a.user.id ||
        (a.role === 'teacher_guide' && !file.session_id))
    if (!allowed && a.role !== 'parent') {
      let query = a.db.from('learning_sessions').select('*').in('school_id', a.schoolIds)
      if (a.role === 'student') query = query.contains('student_ids', [a.student!.id])
      else
        query = query.in(
          'class_id',
          a.classes.map((c) => c.id),
        )
      const { data: sessions, error } = await query
      if (error) throw error
      allowed = ((sessions as LearningSession[]) || []).some((s) =>
        s.activity_snapshot?.resources?.some((r) => r.file_id === id) ||
        (s.activity_snapshot as any)?.whiteboard_work?.some((w: any) => w.file_id === id),
      )
      if (!allowed && a.role === 'teacher_guide') {
        const { data: work, error: workError } = await a.db
          .from('learning_work')
          .select('resources')
          .in('school_id', a.schoolIds)
          .in(
            'session_id',
            (sessions || []).map((s) => s.id),
          )
        if (workError) throw workError
        allowed = ((work as LearningWork[]) || []).some((w) =>
          w.resources.some((r) => r.file_id === id),
        )
      }
    }
    if (!allowed) {
      const scores = await listScoresWithEvidenceFile(file.school_id as string, id)
      allowed = canAccessEvidenceFile(
        {
          role: a.role,
          classIds: a.classes.map((c) => c.id),
          studentIds: a.studentIds,
          schoolIds: a.schoolIds,
        },
        { id, school_id: file.school_id as string },
        scores,
      )
    }
    if (!allowed && a.schoolIds.includes(file.school_id as string)) {
      const { data: assignments } = await a.db
        .from('assignments')
        .select('template_materials')
        .eq('school_id', file.school_id)

      if (assignments && Array.isArray(assignments)) {
        allowed = assignments.some((asgn: { template_materials?: unknown }) => {
          const materials = asgn.template_materials
          if (!Array.isArray(materials)) return false
          return materials.some((m: any) => {
            if (!m) return false
            if (m.id === id) return true
            if (typeof m.url === 'string' && m.url.includes(id)) return true
            if (typeof m.doctored_url === 'string' && m.doctored_url.includes(id)) return true
            return false
          })
        })
      }

      if (!allowed) {
        const { data: submissions } = await a.db
          .from('assignment_submissions')
          .select('attachments')
          .eq('school_id', file.school_id)

        if (submissions && Array.isArray(submissions)) {
          allowed = submissions.some((sub: { attachments?: unknown }) => {
            const attachments = sub.attachments
            if (!Array.isArray(attachments)) return false
            return attachments.some((att: any) => {
              if (!att) return false
              if (typeof att.url === 'string' && att.url.includes(id)) return true
              return false
            })
          })
        }
      }
    }
    if (!allowed)
      return NextResponse.json(
        { error: a.role === 'parent' ? 'This file is not shared with families.' : 'File access denied.' },
        { status: 403 },
      )
    const isPreview = _req?.url ? new URL(_req.url, 'http://localhost').searchParams.get('preview') === '1' : false
    const options = isPreview ? undefined : { download: file.name }
    const { data, error } = await a.db.storage
      .from('learning-resources')
      .createSignedUrl(file.path, 86400, options)
    if (error || !data?.signedUrl) throw new Error('File could not be opened.')
    return NextResponse.redirect(data.signedUrl)
  } catch {
    return NextResponse.json({ error: 'File could not be opened. Try again.' }, { status: 503 })
  }
}
