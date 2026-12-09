import { NextRequest, NextResponse } from 'next/server'
import { authorizeEvidenceOptions } from '@/lib/gradebook-access'
import { buildEvidenceOptions } from '@/lib/gradebook'
import { errorResponse, gradebookContext, serverError } from '@/lib/gradebook-route'

// GET /api/gradebook/evidence-options?classId=&studentId=
// Files from that student's own submitted work for sessions of the class. Operator or the class's
// teacher only, gradebook module required; school always comes from the signed-in user.
export async function GET(req: NextRequest) {
  try {
    const c = await gradebookContext()
    if (!c.ok) return errorResponse(c)
    const params = req.nextUrl.searchParams
    const access = authorizeEvidenceOptions(c.ctx, params.get('classId'), params.get('studentId'))
    if (!access.ok) return errorResponse(access)
    const { db, schoolId } = c.ctx
    const { data: sessions, error: sessionError } = await db
      .from('learning_sessions')
      .select('id,starts_at,activity_snapshot')
      .eq('school_id', schoolId)
      .eq('class_id', access.klass.id)
      .order('starts_at', { ascending: false })
      .limit(300)
    if (sessionError) throw new Error('Sessions could not be loaded.')
    const sessionIds = (sessions ?? []).map((s) => s.id as string)
    if (!sessionIds.length) return NextResponse.json({ options: [] })
    const { data: work, error: workError } = await db
      .from('learning_work')
      .select('session_id,student_id,resources')
      .eq('school_id', schoolId)
      .eq('student_id', access.studentId)
      .in('session_id', sessionIds)
    if (workError) throw new Error('Student work could not be loaded.')
    const fileIds = [
      ...new Set(
        (work ?? []).flatMap((w) =>
          ((w.resources as { file_id?: unknown }[] | null) ?? []).flatMap((r) =>
            typeof r?.file_id === 'string' ? [r.file_id] : [],
          ),
        ),
      ),
    ]
    const { data: files, error: fileError } = fileIds.length
      ? await db.from('learning_files').select('id,media_type').eq('school_id', schoolId).in('id', fileIds)
      : { data: [], error: null }
    if (fileError) throw new Error('Files could not be loaded.')
    const options = buildEvidenceOptions(sessions ?? [], work ?? [], files ?? [], access.studentId)
    return NextResponse.json({ options })
  } catch (e) {
    return serverError(e)
  }
}
