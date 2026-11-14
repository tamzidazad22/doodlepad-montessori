import { randomUUID } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { workflowAccess } from '@/lib/workflow-access'
import { isUuid } from '@/lib/curriculum'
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
      sessionId = form.get('session_id')
    if (!(file instanceof File) || file.size <= 0 || file.size > 10485760)
      return NextResponse.json(
        { error: 'Choose a file between 1 byte and 10 MB.' },
        { status: 400 },
      )
    const allowed = [
      'application/pdf',
      'image/jpeg',
      'image/png',
      'image/webp',
      'text/plain',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    ]
    // Voice reflections: students can record a spoken answer instead of typing. Match only the
    // base type, since browsers append codec parameters (e.g. "audio/webm;codecs=opus").
    const isAudio = /^audio\/(webm|ogg|mp4|mpeg|wav|x-m4a|aac)(;|$)/.test(file.type)
    if (!allowed.includes(file.type) && !isAudio)
      return NextResponse.json(
        { error: 'Upload a PDF, image, audio clip, text file, Word document, spreadsheet or slide deck.' },
        { status: 400 },
      )
    if (a.role === 'student') {
      if (!isUuid(sessionId))
        return NextResponse.json({ error: 'Choose your learning session first.' }, { status: 400 })
      const { data: session } = await a.db
        .from('learning_sessions')
        .select('id')
        .eq('id', sessionId)
        .eq('school_id', a.schoolIds[0])
        .contains('student_ids', [a.student!.id])
        .neq('status', 'cancelled')
        .maybeSingle()
      if (!session) return NextResponse.json({ error: 'Session access denied.' }, { status: 403 })
    }
    const id = randomUUID(),
      name = file.name.replace(/[\x00-\x1f/\\]/g, '').slice(0, 200) || 'Resource',
      path = `${a.schoolIds[0]}/${id}/${name}`
    const { error: uploadError } = await a.db.storage
      .from('learning-resources')
      .upload(path, await file.arrayBuffer(), { contentType: file.type, upsert: false })
    if (uploadError) throw new Error('The file could not be uploaded. Try again.')
    const { error } = await a.db
      .from('learning_files')
      .insert({
        id,
        school_id: a.schoolIds[0],
        path,
        name,
        media_type: file.type,
        bytes: file.size,
        uploaded_by: a.user.id,
        session_id: a.role === 'student' ? sessionId : null,
      })
    if (error) {
      await a.db.storage.from('learning-resources').remove([path])
      throw new Error('The file could not be recorded. Try again.')
    }
    return NextResponse.json({ file: { id, name }, resource: { title: name, file_id: id } })
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Upload failed.' },
      { status: 400 },
    )
  }
}
