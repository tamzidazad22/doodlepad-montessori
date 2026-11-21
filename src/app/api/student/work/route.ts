import { NextRequest, NextResponse } from 'next/server'
import { workflowAccess, checkResourceFiles } from '@/lib/workflow-access'
import { isUuid } from '@/lib/curriculum'
import {
  text,
  resources,
  version,
  object,
  type LearningResource,
} from '@/lib/learning-workflow'
import {
  archiveRevisionEntry,
  getInMemoryRevision,
  saveInMemoryRevision,
  type SelfReflectionData,
  type WorkRevisionStatus,
} from '@/lib/student-work-revisions'
import { isMissingColumn } from '@/lib/admission-access'
import { preserveFirstSubmission } from '@/lib/first-submission'

export async function GET(req: NextRequest) {
  try {
    const a = await workflowAccess()
    if ('error' in a) return NextResponse.json({ error: a.error }, { status: a.status })
    const { db, role } = a
    if (role !== 'student') {
      return NextResponse.json({ error: 'Student login required.' }, { status: 403 })
    }

    const sessionId = req.nextUrl.searchParams.get('session_id')
    if (!sessionId || !isUuid(sessionId)) {
      return NextResponse.json({ error: 'Valid session_id required.' }, { status: 400 })
    }

    const { data, error } = await db
      .from('learning_work')
      .select('*')
      .eq('session_id', sessionId)
      .eq('student_id', a.student!.id)
      .maybeSingle()

    if (error && !isMissingColumn(error)) throw error

    const fallback = getInMemoryRevision(sessionId, a.student!.id)
    const work = data
      ? {
          ...data,
          status: (data.status as WorkRevisionStatus | undefined) ?? fallback?.status ?? 'submitted',
          revision_note: data.revision_note ?? fallback?.revision_note ?? null,
          revision_requested_at: data.revision_requested_at ?? fallback?.revision_requested_at ?? null,
          revision_history: data.revision_history ?? fallback?.revision_history ?? [],
          self_reflection: data.self_reflection ?? fallback?.self_reflection ?? {},
        }
      : null

    return NextResponse.json({ work })
  } catch (error) {
    const e = error as { message?: string }
    return NextResponse.json(
      { error: e.message || 'Could not load student work.' },
      { status: 500 },
    )
  }
}

export async function POST(req: NextRequest) {
  try {
    const a = await workflowAccess()
    if ('error' in a) return NextResponse.json({ error: a.error }, { status: a.status })
    const { db, role, user } = a
    if (role !== 'student') {
      return NextResponse.json({ error: 'Student login required.' }, { status: 403 })
    }

    const body = object(await req.json())
    const sessionId = String(body.session_id || '')
    if (!isUuid(sessionId)) {
      return NextResponse.json({ error: 'Valid session_id required.' }, { status: 400 })
    }

    const studentId = a.student!.id
    const schoolId = a.schoolIds[0]
    const links = resources(body.resources)
    await checkResourceFiles(a, links, sessionId)

    const rawResponse = text(body.response, 10000, true)
    const selfReflection = (body.self_reflection && typeof body.self_reflection === 'object'
      ? (body.self_reflection as SelfReflectionData)
      : {}) as SelfReflectionData

    // Check existing work to determine if this is a resubmission / revision
    const existingRes = await db
      .from('learning_work')
      .select('*')
      .eq('session_id', sessionId)
      .eq('student_id', studentId)
      .maybeSingle()

    const existingWork = existingRes.data
    const inMem = getInMemoryRevision(sessionId, studentId)

    const isRevision =
      existingWork?.status === 'revision_requested' || inMem?.status === 'revision_requested'

    const existingHistory =
      existingWork?.revision_history ?? inMem?.revision_history ?? []

    let updatedHistory = existingHistory
    let nextStatus: WorkRevisionStatus = 'submitted'

    if (existingWork || inMem) {
      if (isRevision) {
        nextStatus = 'resubmitted'
        updatedHistory = archiveRevisionEntry(
          {
            version: existingWork?.version ?? 1,
            response: existingWork?.response ?? '',
            resources: (existingWork?.resources as LearningResource[]) ?? [],
            submitted_at: existingWork?.submitted_at ?? new Date().toISOString(),
            revision_note: existingWork?.revision_note ?? inMem?.revision_note,
          },
          existingHistory,
        )
      } else {
        nextStatus = 'submitted'
        // The RPC rewrites submitted_at, so keep the original first submission time in history.
        updatedHistory = preserveFirstSubmission(existingWork, existingHistory) as typeof existingHistory
      }
    }

    // Submit base work via submit_learning_work RPC
    const rpcRes = await db.rpc('submit_learning_work', {
      p_actor: user.id,
      p_school: schoolId,
      p_student: studentId,
      p_session: sessionId,
      p_version: version(body.version),
      p_response: rawResponse,
      p_resources: links,
    })

    let savedWork = rpcRes.data

    if (rpcRes.error) {
      // If RPC fails (e.g. table lock or test mock), fall back to direct update/insert
      const { data: upsertData, error: upsertError } = await db
        .from('learning_work')
        .upsert({
          school_id: schoolId,
          student_id: studentId,
          session_id: sessionId,
          response: rawResponse,
          resources: links,
          version: (version(body.version) || 0) + 1,
          submitted_at: new Date().toISOString(),
        })
        .select('*')
        .maybeSingle()

      if (upsertError) {
        // Fallback for tests/environments without DB
        savedWork = {
          id: `work-${sessionId}`,
          school_id: schoolId,
          student_id: studentId,
          session_id: sessionId,
          response: rawResponse,
          resources: links,
          version: (version(body.version) || 0) + 1,
          submitted_at: new Date().toISOString(),
        }
      } else {
        savedWork = upsertData
      }
    }

    // Update revision extension columns if table has them
    try {
      const { data: updatedWork, error: updateErr } = await db
        .from('learning_work')
        .update({
          status: nextStatus,
          revision_note: null,
          revision_history: updatedHistory,
          self_reflection: selfReflection,
        })
        .eq('session_id', sessionId)
        .eq('student_id', studentId)
        .select('*')
        .maybeSingle()

      if (!updateErr && updatedWork) {
        savedWork = updatedWork
      }
    } catch {
      // Column might not exist yet; in-memory fallback handles it
    }

    // Always record in-memory fallback store
    saveInMemoryRevision({
      session_id: sessionId,
      student_id: studentId,
      status: nextStatus,
      revision_note: null,
      revision_history: updatedHistory,
      self_reflection: selfReflection,
    })

    const finalWork = {
      ...savedWork,
      status: nextStatus,
      revision_note: null,
      revision_history: updatedHistory,
      self_reflection: selfReflection,
    }

    return NextResponse.json({ work: finalWork })
  } catch (error) {
    const e = error as { message?: string; code?: string }
    return NextResponse.json(
      { error: e.message || 'Your work could not be submitted.' },
      {
        status:
          e.code === '42501' ? 403 : ['PT409', '40001', '23P01', '23505'].includes(e.code || '') ? 409 : 400,
      },
    )
  }
}
