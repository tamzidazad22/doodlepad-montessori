import { redirect } from 'next/navigation'
import { getRequestUser } from '@/lib/auth/request-user'
import { getRoleHomePath, getUserRole, isOperatorRole } from '@/lib/auth/roles'
import { getPrimarySchoolIdForUser } from '@/lib/school-context'
import { createAdminClient } from '@/lib/supabase/admin'
import { normalizeModuleVisibility } from '@/lib/modules'
import {
  getMontessoriChildPlan,
  getMontessoriLessonRecords,
  getMontessoriStudentsSummary,
} from '@/lib/montessori-server'
import type { MontessoriChildPlan, MontessoriLessonRecord } from '@/lib/montessori'
import MontessoriClient from './MontessoriClient'

/** Montessori albums: lesson records and child plans per child. Operators only. */
export default async function MontessoriPage({
  searchParams,
}: {
  searchParams?: Promise<{ student?: string; area?: string }>
}) {
  const user = await getRequestUser()
  if (!user) redirect('/login')
  const role = getUserRole(user)
  if (!isOperatorRole(role)) redirect(getRoleHomePath(role))
  const schoolId = await getPrimarySchoolIdForUser(user, role)
  if (!schoolId) redirect('/dashboard')

  const params = searchParams ? await searchParams : {}
  const admin = createAdminClient()
  const { data: school } = await admin.from('schools').select('module_visibility').eq('id', schoolId).maybeSingle()
  const visibility = normalizeModuleVisibility(school?.module_visibility)
  if (!visibility['curriculum.montessori']) {
    return (
      <div className="mx-auto max-w-3xl p-8">
        <h1 className="text-2xl font-bold text-[var(--navy)]">Montessori albums</h1>
        <p className="mt-2 text-sm text-[var(--slate)]">
          Montessori albums are not switched on for this school. Ask your Doodlepad administrator to turn them on.
        </p>
      </div>
    )
  }

  const students = await getMontessoriStudentsSummary(schoolId)
  const selectedId =
    (params?.student && students.some((s) => s.student_id === params.student) ? params.student : null) ||
    students[0]?.student_id ||
    null
  let initialPlan: MontessoriChildPlan | null = null
  let initialRecords: MontessoriLessonRecord[] = []
  if (selectedId) {
    const [plan, records] = await Promise.all([
      getMontessoriChildPlan(schoolId, selectedId),
      getMontessoriLessonRecords(schoolId, selectedId),
    ])
    initialPlan = plan
    initialRecords = records || []
  }

  return (
    <MontessoriClient
      schoolId={schoolId}
      role="operator"
      students={students}
      initialSelectedStudentId={selectedId}
      initialPlan={initialPlan}
      initialRecords={initialRecords}
      initialArea={params?.area || 'practical_life'}
    />
  )
}
