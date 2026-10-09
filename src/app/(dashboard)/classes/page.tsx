import { redirect } from 'next/navigation'
import { getClassesContext } from '@/lib/classes-server'
import type { SchoolClass } from '@/lib/classes'
import type { CurriculumPlan, Subject } from '@/lib/curriculum'
import ClassesClient from './ClassesClient'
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
        guides={[]}
        plans={[]}
        subjects={[]}
        loadError={context.error}
      />
    )
  }
  const { db, schoolId, setupClassCount } = context
  const [classes, students, guides, plans, subjects] = await Promise.all([
    db
      .from('school_classes')
      .select(
        'id, name, grouping, grade_notes, archived, student_ids, guide_ids, assignments, version, updated_at',
      )
      .eq('school_id', schoolId)
      .order('name'),
    db
      .from('students')
      .select('id, first_name, last_name, status')
      .eq('school_id', schoolId)
      .order('first_name'),
    db
      .from('staff_members')
      .select('id, name, email, status')
      .eq('school_id', schoolId)
      .eq('role', 'teacher_guide')
      .order('name'),
    db
      .from('curriculum_plans')
      .select(
        'id, subject_id, title, source_type, source_name, source_url, overview, goals, units, version, updated_at',
      )
      .eq('school_id', schoolId)
      .order('title'),
    db.from('curriculum_subjects').select('id, name').eq('school_id', schoolId).order('name'),
  ])
  const failed = [classes, students, guides, plans, subjects].some((r) => r.error)
  return (
    <ClassesClient
      compact={compact}
      targetCount={setupClassCount}
      initialClasses={(classes.data || []) as SchoolClass[]}
      students={(students.data || []).map((s) => ({
        id: s.id,
        name: `${s.first_name} ${s.last_name}`,
        status: s.status,
      }))}
      guides={(guides.data || []).map((g) => ({
        id: g.id,
        name: g.name || g.email,
        status: g.status,
      }))}
      plans={(plans.data || []) as CurriculumPlan[]}
      subjects={(subjects.data || []) as Subject[]}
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
