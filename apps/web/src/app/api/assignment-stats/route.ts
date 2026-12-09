import { NextRequest, NextResponse } from 'next/server'
import { workflowAccess } from '@/lib/workflow-access'
import { authorizeStatsRequest, parseRange } from '@/lib/assignment-tracking'
import { loadClassAssignmentStats, loadStudentAssignmentStats } from '@/lib/assignment-tracking-server'

/** Submitted vs on-time counts. The school always comes from the signed-in account, never the request. */
export async function GET(request: NextRequest) {
  try {
    const a = await workflowAccess()
    if ('error' in a) return NextResponse.json({ error: a.error }, { status: a.status })
    const params = request.nextUrl.searchParams
    const decision = authorizeStatsRequest(
      { role: a.role, classIds: a.classes.map((c) => c.id), studentIds: a.studentIds },
      { studentId: params.get('studentId'), classId: params.get('classId') },
    )
    if (!decision.ok) return NextResponse.json({ error: decision.error }, { status: decision.status })
    const range = parseRange(params.get('from'), params.get('to'))
    if (!range) return NextResponse.json({ error: 'Use valid dates for from and to.' }, { status: 400 })

    if ('classId' in decision.scope) {
      const stats = await loadClassAssignmentStats(a.schoolIds[0], decision.scope.classId, range, a.db)
      if (!stats) return NextResponse.json({ error: 'Class not found.' }, { status: 404 })
      return NextResponse.json({ classId: decision.scope.classId, students: stats })
    }
    // A parent with children at several schools: the loader's school filter finds the right one.
    for (const schoolId of a.schoolIds) {
      const stats = await loadStudentAssignmentStats(schoolId, decision.scope.studentId, range, a.db)
      if (stats) return NextResponse.json({ studentId: decision.scope.studentId, stats })
    }
    return NextResponse.json({ error: 'Learner not found.' }, { status: 404 })
  } catch {
    return NextResponse.json({ error: 'Assignment counts could not be loaded. Try again.' }, { status: 500 })
  }
}
