import { randomUUID } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { workflowAccess } from '@/lib/workflow-access'
import { isUuid } from '@/lib/curriculum'
import { resolveLearningFileType, LEARNING_FILE_TYPE_ERROR } from '@/lib/learning-file-types'
export async function POST(req: NextRequest) {
  try {
    const a = await workflowAccess()
    if ('error' in a) return NextResponse.json({ error: a.error }, { status: a.status })
    if (a.role === 'parent')
      return NextResponse.json({ error: 'Teaching or student access required.' }, { status: 403 })
    if (Number(req.headers.get('content-length') || 0) > 11000000)
      return NextResponse.json({ error: 'Use a file under 10 MB.' }, { status: 413 })
    const form = await req.formData(),
      file = form.get('file'),
      sessionId = form.get('session_id'),
      assignmentId = form.get('assignment_id')
    if (!(file instanceof File) || file.size <= 0 || file.size > 10485760)
      return NextResponse.json(
        { error: 'Choose a file between 1 byte and 10 MB.' },
        { status: 400 },
      )
    const resolvedType = resolveLearningFileType(file.type, file.name)
    if (!resolvedType)
      return NextResponse.json({ error: LEARNING_FILE_TYPE_ERROR }, { status: 400 })
    if (a.role === 'student') {
      if (isUuid(sessionId)) {
        const { data: session } = await a.db
          .from('learning_sessions')
          .select('id')
          .eq('id', sessionId)
          .eq('school_id', a.schoolIds[0])
          .contains('student_ids', [a.student!.id])
          .neq('status', 'cancelled')
          .maybeSingle()
        if (!session) return NextResponse.json({ error: 'Session access denied.' }, { status: 403 })
      } else if (isUuid(assignmentId)) {
        const { data: assignment } = await a.db
          .from('assignments')
          .select('id,class_id,status')
          .eq('id', assignmentId)
          .eq('school_id', a.schoolIds[0])
          .eq('status', 'published')
          .maybeSingle()
        if (!assignment) {
          return NextResponse.json({ error: 'Assignment access denied.' }, { status: 403 })
        }
        if (assignment.class_id) {
          const { data: schoolClass } = await a.db
            .from('school_classes')
            .select('id')
            .eq('id', assignment.class_id)
            .eq('school_id', a.schoolIds[0])
            .contains('student_ids', [a.student!.id])
            .maybeSingle()
          if (!schoolClass) {
            return NextResponse.json({ error: 'Assignment access denied.' }, { status: 403 })
          }
        }
      } else {
        return NextResponse.json(
          { error: 'Choose your learning session or assignment first.' },
          { status: 400 },
        )
      }
    }
    const id = randomUUID()
    const normalizedName = (file.name || 'Resource')
      .normalize('NFKD')
      .replace(/[ -⁯ ]/g, ' ')
      .replace(/[\x00-\x1f/\\]/g, '')
      .trim()
      .slice(0, 200) || 'Resource'
    const safeStorageKey = normalizedName
      .replace(/[^\w.\- ]+/g, '_')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 150) || 'file'
    const path = `${a.schoolIds[0]}/${id}/${safeStorageKey}`
    const rawContentType = resolvedType || file.type || ''
    const contentType = rawContentType.split(';')[0].trim() || resolvedType!.split(';')[0].trim()
    const arrayBuffer = await file.arrayBuffer()
    const buffer = Buffer.from(arrayBuffer)
    const { error: uploadError } = await a.db.storage
      .from('learning-resources')
      .upload(path, buffer, { contentType, upsert: true })
    if (uploadError) {
      console.error('[learning-files] upload error:', uploadError)
      throw new Error(uploadError.message || 'The file could not be uploaded. Try again.')
    }
    const { error } = await a.db
      .from('learning_files')
      .insert({
        id,
        school_id: a.schoolIds[0],
        path,
        name: normalizedName,
        media_type: resolvedType,
        bytes: file.size,
        uploaded_by: a.user.id,
        session_id: a.role === 'student' && isUuid(sessionId) ? sessionId : null,
      })
    if (error) {
      await a.db.storage.from('learning-resources').remove([path])
      throw new Error('The file could not be recorded. Try again.')
    }
    return NextResponse.json({ file: { id, name: normalizedName }, resource: { title: normalizedName, file_id: id, url: `/api/learning-files/${id}` } })
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Upload failed.' },
      { status: 400 },
    )
  }
}
