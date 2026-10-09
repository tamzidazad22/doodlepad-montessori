import { redirect } from 'next/navigation'
import { getCurriculumContext } from '@/lib/curriculum-server'
import { createClient } from '@/lib/supabase/server'
import { getRoleHomePath, getUserRole } from '@/lib/auth/roles'
import type { Subject, CurriculumPlan } from '@/lib/curriculum'
import type { SchoolClass } from '@/lib/classes'
import CurriculumClient from './CurriculumClient'

export async function CurriculumContent({ compact = false }: { compact?: boolean }) {
  const context = await getCurriculumContext()
  if ('error' in context) {
    if (context.status === 401) redirect('/login')
    const db = await createClient()
    const {
      data: { user },
    } = await db.auth.getUser()
    const role = getUserRole(user)
    if (role !== 'operator') redirect(getRoleHomePath(role))
    return (
      <CurriculumClient
        compact={compact}
        classes={[]}
        initialSubjects={[]}
        initialPlans={[]}
        loadError={context.error}
      />
    )
  }
  const [subjects, plans, classes] = await Promise.all([
    context.db
      .from('curriculum_subjects')
      .select('id, name')
      .eq('school_id', context.schoolId)
      .order('name'),
    context.db
      .from('curriculum_plans')
      .select(
        'id, subject_id, title, source_type, source_name, source_url, overview, goals, units, version, updated_at',
      )
      .eq('school_id', context.schoolId)
      .order('updated_at', { ascending: false }),
    context.db
      .from('school_classes')
      .select('id,name,grouping,grade_notes,archived,student_ids,guide_ids,assignments,version,updated_at')
      .eq('school_id', context.schoolId)
      .eq('archived', false)
      .order('name'),
  ])
  const failed = subjects.error || plans.error || classes.error
  return (
    <CurriculumClient
      compact={compact}
      classes={((classes.data || []) as SchoolClass[]).filter(
        (schoolClass) =>
          schoolClass.grouping !== 'unspecified' &&
          schoolClass.student_ids.length > 0 &&
          schoolClass.guide_ids.length > 0,
      )}
      initialSubjects={(subjects.data || []) as Subject[]}
      initialPlans={(plans.data || []) as CurriculumPlan[]}
      loadError={
        failed
          ? 'We could not load curriculum. Please try again. If this continues, contact your school administrator.'
          : undefined
      }
    />
  )
}

export default function CurriculumPage() {
  return <CurriculumContent />
}
