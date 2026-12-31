import { redirect } from 'next/navigation'
import { getClassesContext } from '@/lib/classes-server'
import type { SchoolClass } from '@/lib/classes'
import ClassesClient from './ClassesClient'
import { isAdmitted, isMissingColumn } from '@/lib/admission-access'
import { detectArchetype, normalizeModuleVisibility } from '@/lib/modules'
import { loadGrades } from '@/lib/grades-server'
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
        isOperator={false}
        currentStaffId={null}
        loadError={context.error}
      />
    )
  }
  const { admin, schoolId, setupClassCount, isOperator, currentStaffId } = context
  const [classes, students, teachers, gradesRes, school] = await Promise.all([
    admin
      .from('school_classes')
      .select('id, name, grouping, grade_notes, archived, student_ids, guide_ids, version, updated_at')
      .eq('school_id', schoolId)
      .order('name'),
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
    loadGrades(admin, schoolId).catch(() => ({ grades: [] })),
    admin.from('schools').select('module_visibility').eq('id', schoolId).maybeSingle(),
  ])
  const failed = [classes, students, teachers].some((r) => r.error)
  const schoolGrades = ('grades' in gradesRes ? gradesRes.grades : []).map((g) => g.name)
  const visibility = normalizeModuleVisibility(school.data?.module_visibility)

  return (
    <ClassesClient
      compact={compact}
      targetCount={setupClassCount}
      initialClasses={(classes.data || []) as unknown as SchoolClass[]}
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
      schoolGrades={schoolGrades}
      schoolModel={detectArchetype(visibility)}
      dailyCareEnabled={visibility.daily_care}
      isOperator={isOperator}
      currentStaffId={currentStaffId}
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
