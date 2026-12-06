import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { getCurriculumContext } from '@/lib/curriculum-server'
import { getRoleHomePath, getUserRole, isOperatorRole } from '@/lib/auth/roles'
import type { Subject, CurriculumPlan } from '@/lib/curriculum'
import type { SchoolClass } from '@/lib/classes'
import CurriculumClient from './CurriculumClient'
import { getRequestUser } from '@/lib/auth/request-user'
import { createAdminClient } from '@/lib/supabase/admin'
import { normalizeModuleVisibility } from '@/lib/modules'
import {
  getMontessoriStudentsSummary,
  getMontessoriChildPlan,
  getMontessoriLessonRecords,
} from '@/lib/montessori-server'
import type { MontessoriStudentSummary, MontessoriChildPlan, MontessoriLessonRecord } from '@/lib/montessori'

export async function CurriculumContent({ compact = false }: { compact?: boolean }) {
  const context = await getCurriculumContext()
  if ('error' in context) {
    if (context.status === 401) redirect('/login')
    const user = await getRequestUser()
    const role = getUserRole(user)
    if (!isOperatorRole(role)) redirect(getRoleHomePath(role))
    return (
      <CurriculumClient
        compact={compact}
        classes={[]}
        initialSubjects={[]}
        initialPlans={[]}
        loadError={context.error}
        hasMontessori={false}
        initialMontessoriStudents={[]}
        initialMontessoriPlan={null}
        initialMontessoriRecords={[]}
        schoolId=""
      />
    )
  }
  const admin = createAdminClient()
  const [subjects, plans, classes, schoolRes] = await Promise.all([
    admin
      .from('curriculum_subjects')
      .select('id, name')
      .eq('school_id', context.schoolId)
      .order('name'),
    admin
      .from('curriculum_plans')
      .select(
        'id, subject_id, title, source_type, source_name, source_url, overview, goals, units, version, updated_at',
      )
      .eq('school_id', context.schoolId)
      .order('updated_at', { ascending: false }),
    admin
      .from('school_classes')
      .select('id,name,grouping,grade_notes,archived,student_ids,guide_ids,assignments,version,updated_at')
      .eq('school_id', context.schoolId)
      .eq('archived', false)
      .order('name'),
    admin
      .from('schools')
      .select('module_visibility')
      .eq('id', context.schoolId)
      .maybeSingle(),
  ])

  const visibility = normalizeModuleVisibility(schoolRes.data?.module_visibility)
  const hasMontessori = Boolean(visibility['curriculum.montessori'])

  let initialMontessoriStudents: MontessoriStudentSummary[] = []
  let initialMontessoriPlan: MontessoriChildPlan | null = null
  let initialMontessoriRecords: MontessoriLessonRecord[] = []

  if (hasMontessori) {
    initialMontessoriStudents = await getMontessoriStudentsSummary(context.schoolId)
    const firstStudentId =
      initialMontessoriStudents[0]?.student_id ||
      (initialMontessoriStudents[0] as unknown as { studentId?: string })?.studentId
    if (firstStudentId) {
      const [plan, records] = await Promise.all([
        getMontessoriChildPlan(context.schoolId, firstStudentId),
        getMontessoriLessonRecords(context.schoolId, firstStudentId),
      ])
      initialMontessoriPlan = plan
      initialMontessoriRecords = records || []
    }
  }

  const failed = subjects.error || plans.error || classes.error
  return (
    <CurriculumClient
      compact={compact}
      classes={((classes.data || []) as SchoolClass[]).filter((c) => !c.archived)}
      initialSubjects={(subjects.data || []) as Subject[]}
      initialPlans={(plans.data || []) as CurriculumPlan[]}
      loadError={
        failed
          ? 'We could not load curriculum. Please try again. If this continues, contact your school administrator.'
          : undefined
      }
      schoolId={context.schoolId}
      hasMontessori={hasMontessori}
      initialMontessoriStudents={initialMontessoriStudents}
      initialMontessoriPlan={initialMontessoriPlan}
      initialMontessoriRecords={initialMontessoriRecords}
    />
  )
}

export default function CurriculumPage() {
  return (
    <Suspense fallback={null}>
      <CurriculumContent />
    </Suspense>
  )
}
