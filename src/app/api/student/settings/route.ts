import { NextRequest, NextResponse } from 'next/server'
import { workflowAccess } from '@/lib/workflow-access'
import { object } from '@/lib/learning-workflow'
import {
  determineInterfaceMode,
  getInMemoryStudentMode,
  saveInMemoryStudentMode,
  type StudentInterfaceMode,
} from '@/lib/student-work-revisions'

export async function GET(req: NextRequest) {
  try {
    const a = await workflowAccess()
    if ('error' in a) return NextResponse.json({ error: a.error }, { status: a.status })
    const { db, role } = a

    let studentId = a.student?.id
    if (role === 'teacher_guide' || role === 'operator') {
      const qStudent = req.nextUrl.searchParams.get('student_id')
      if (qStudent) studentId = qStudent
    }

    if (!studentId) {
      return NextResponse.json({ error: 'Student record not found.' }, { status: 404 })
    }

    let explicitMode: StudentInterfaceMode | null = getInMemoryStudentMode(studentId)
    let dob: string | null = null

    try {
      const { data, error } = await db
        .from('students')
        .select('id,interface_mode,date_of_birth')
        .eq('id', studentId)
        .maybeSingle()

      if (!error && data) {
        if (data.interface_mode === 'young_learner' || data.interface_mode === 'standard') {
          explicitMode = data.interface_mode
        }
        dob = (data.date_of_birth as string) ?? null
      }
    } catch {
      // In-memory fallback handles missing column
    }

    const effectiveMode = determineInterfaceMode({
      interface_mode: explicitMode,
      date_of_birth: dob,
    })

    return NextResponse.json({
      student_id: studentId,
      interface_mode: explicitMode,
      effective_mode: effectiveMode,
      date_of_birth: dob,
    })
  } catch (error) {
    const e = error as { message?: string }
    return NextResponse.json(
      { error: e.message || 'Could not fetch student settings.' },
      { status: 500 },
    )
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const a = await workflowAccess()
    if ('error' in a) return NextResponse.json({ error: a.error }, { status: a.status })
    const { db, role } = a

    const body = object(await req.json())
    const mode = String(body.interface_mode || '')

    if (mode !== 'young_learner' && mode !== 'standard') {
      return NextResponse.json(
        { error: "Invalid interface_mode. Must be 'young_learner' or 'standard'." },
        { status: 400 },
      )
    }

    let studentId = a.student?.id
    if (role === 'teacher_guide' || role === 'operator') {
      if (typeof body.student_id === 'string' && body.student_id) {
        studentId = body.student_id
      }
    }

    if (!studentId) {
      return NextResponse.json({ error: 'Student record not found.' }, { status: 404 })
    }

    // Save in-memory fallback
    saveInMemoryStudentMode(studentId, mode as StudentInterfaceMode)

    // Attempt DB update
    try {
      await db
        .from('students')
        .update({ interface_mode: mode })
        .eq('id', studentId)
    } catch {
      // Missing column gracefully handled by in-memory fallback
    }

    return NextResponse.json({
      success: true,
      student_id: studentId,
      interface_mode: mode,
    })
  } catch (error) {
    const e = error as { message?: string }
    return NextResponse.json(
      { error: e.message || 'Could not update student settings.' },
      { status: 500 },
    )
  }
}
