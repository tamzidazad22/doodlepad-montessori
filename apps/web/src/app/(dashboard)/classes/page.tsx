import { redirect } from 'next/navigation'
import { getClassesContext, isMultiProgramEnabled } from '@/lib/classes-server'
import type { SchoolClass, Program } from '@/lib/classes'
import type { CurriculumPlan, Subject } from '@/lib/curriculum'
import ClassesClient from './ClassesClient'
import { isAdmitted, isMissingColumn } from '@/lib/admission-access'
import { detectArchetype, normalizeModuleVisibility } from '@/lib/modules'
import { loadGrades } from '@/lib/grades-server'
import { getProgramsForSchool, getProgramsForTeacher } from '@/lib/programs-server'
export async function ClassesContent({ compact = false }: { compact?: boolean }) {
  const context = await getClassesContext()
  if ('error' in context) {
    if (context.status === 401) redirect('/login')
    return (
      <ClassesClient
        compact={compact}
        targetCount={1}
        initialClasses={[]}
        students={[]}
        teachers={[]}
        plans={[]}
        subjects={[]}
        isOperator={false}
        currentStaffId={null}
        loadError={context.error}
      />
    )
  }
  const { admin, schoolId, setupClassCount, isOperator, role, currentStaffId } = context
  const [classes, students, teachers, plans, subjects, upcoming, activitiesRes, gradesRes, school] = await Promise.all([
    (async () => {
      let res: any = await admin
        .from('school_classes')
        .select(
          'id, name, grouping, grade_notes, archived, student_ids, guide_ids, assignments, custom_subjects, materials, program_id, version, updated_at',
        )
        .eq('school_id', schoolId)
        .order('name')
      if (isMissingColumn(res.error)) {
        res = await admin
          .from('school_classes')
          .select(
            'id, name, grouping, grade_notes, archived, student_ids, guide_ids, assignments, custom_subjects, materials, version, updated_at',
          )
          .eq('school_id', schoolId)
          .order('name')
        if (isMissingColumn(res.error)) {
          res = await admin
            .from('school_classes')
            .select(
              'id, name, grouping, grade_notes, archived, student_ids, guide_ids, assignments, version, updated_at',
            )
            .eq('school_id', schoolId)
            .order('name')
        }
      }
      return res
    })(),
    // Children still waiting on their admission fee cannot be placed in a class yet.
    (async () => {
      const query = (columns: string) =>
        admin.from('students').select(columns).eq('school_id', schoolId).order('first_name')
      let result = await query('id, first_name, last_name, status, grade_level, admission_status')
      if (isMissingColumn(result.error)) result = await query('id, first_name, last_name, status, grade_level')
      return {
        error: result.error,
        data: ((result.data ?? []) as unknown as Array<{
          id: string
          first_name: string
          last_name: string
          status: string
          grade_level?: string
          admission_status?: string | null
        }>).filter(isAdmitted),
      }
    })(),
    admin
      .from('staff_members')
      .select('id, name, email, status')
      .eq('school_id', schoolId)
      .eq('role', 'teacher_guide')
      .order('name'),
    admin
      .from('curriculum_plans')
      .select(
        'id, subject_id, title, source_type, source_name, source_url, overview, goals, units, version, updated_at',
      )
      .eq('school_id', schoolId)
      .order('title'),
    admin.from('curriculum_subjects').select('id, name').eq('school_id', schoolId).order('name'),
    admin
      .from('learning_sessions')
      .select('class_id,activity_snapshot,starts_at,timezone')
      .eq('school_id', schoolId)
      .eq('status', 'planned')
      .gte('ends_at', new Date().toISOString())
      .order('starts_at')
      .limit(200),
    admin
      .from('learning_activities')
      .select('id, plan_id, unit_index, unit_title, title')
      .eq('school_id', schoolId)
      .eq('archived', false)
      .order('title'),
    loadGrades(admin, schoolId).catch(() => ({ grades: [] })),
    (async () => {
      let sRes: any = await admin.from('schools').select('module_visibility, multi_program').eq('id', schoolId).maybeSingle()
      if (isMissingColumn(sRes.error)) {
        sRes = await admin.from('schools').select('module_visibility').eq('id', schoolId).maybeSingle()
      }
      return sRes
    })(),
  ])
  const failed = [classes, students, teachers, plans, subjects].some((r) => r.error)
  // The earliest upcoming planned session for each class. This is a convenience, so a failed
  // lookup just leaves the line out.
  const nextSessions: Record<string, { startsAt: string; timezone: string; title: string }> = {}
  for (const s of upcoming.data ?? []) {
    const id = s.class_id as string
    if (!nextSessions[id])
      nextSessions[id] = {
        startsAt: s.starts_at as string,
        timezone: s.timezone as string,
        title: (s.activity_snapshot?.title as string) || 'Session',
      }
  }
  const schoolGrades = ('grades' in gradesRes ? gradesRes.grades : []).map((g) => g.name)
  const visibility = normalizeModuleVisibility(school.data?.module_visibility)
  const multiProgramEnabled = isMultiProgramEnabled(school.data)

  let programs: Program[] = []
  if (multiProgramEnabled) {
    if (role === 'teacher_guide' && currentStaffId) {
      programs = await getProgramsForTeacher(schoolId, currentStaffId)
    } else {
      programs = await getProgramsForSchool(schoolId)
    }
  }

  return (
    <ClassesClient
      compact={compact}
      targetCount={setupClassCount}
      initialClasses={(classes.data || []) as unknown as SchoolClass[]}
      multiProgramEnabled={multiProgramEnabled}
      programs={programs}
      students={(students.data || []).map((s) => ({
        id: s.id,
        name: `${s.first_name} ${s.last_name}`,
        status: s.status,
        gradeLevel: (s as { grade_level?: string }).grade_level,
      }))}
      teachers={(teachers.data || []).map((g) => ({
        id: g.id,
        name: g.name || g.email,
        email: g.email,
        status: g.status,
      }))}
      plans={(plans.data || []) as CurriculumPlan[]}
      subjects={(subjects.data || []) as Subject[]}
      schoolGrades={schoolGrades}
      schoolModel={detectArchetype(visibility)}
      dailyCareEnabled={visibility.daily_care}
      activities={(activitiesRes?.data || []) as {
        id: string
        plan_id: string
        unit_index: number
        unit_title: string
        title: string
      }[]}
      isOperator={isOperator}
      currentStaffId={currentStaffId}
      nextSessions={nextSessions}
      loadError={
        failed
          ? 'We could not load classes and their choices. Reload the page to try again.'
          : undefined
      }
    />
  )
}

export default function ClassesPage() {
  return <ClassesContent />
}
