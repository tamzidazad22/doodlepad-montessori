import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getUserRole, isOperatorRole } from '@/lib/auth/roles'
import { getPrimarySchoolIdForUser } from '@/lib/school-context'
import { normalizeModuleVisibility } from '@/lib/modules'
import { getProgramsForSchool } from '@/lib/programs-server'
import type { SchoolClass } from '@/lib/classes'
import ProgramsContentClient from './ProgramsContentClient'

export const metadata = {
  title: 'Learning Blocks & Cohort Schedules | Doodlepad',
}

function ProgramsContentSkeleton() {
  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-12 font-[var(--font-jakarta)] animate-pulse">
      <div className="space-y-2">
        <div className="h-4 w-28 bg-slate-200 rounded" />
        <div className="h-8 w-64 bg-slate-200 rounded-lg" />
        <div className="h-4 w-96 bg-slate-100 rounded" />
      </div>
      <div className="h-20 bg-slate-100 rounded-[12px] border border-slate-200" />
      <div className="space-y-4">
        {[...Array(3)].map((_, i) => (
          <div key={i} className="h-32 bg-slate-100 rounded-[12px] border border-slate-200" />
        ))}
      </div>
    </div>
  )
}

export default async function ProgramsContentPage() {
  const db = await createClient()
  const {
    data: { user },
  } = await db.auth.getUser()

  if (!user) redirect('/login')

  const role = getUserRole(user)
  const isOperator = isOperatorRole(role)
  const isTeacher = role === 'teacher_guide'
  if (!isOperator && !isTeacher) redirect('/dashboard')

  const schoolId = await getPrimarySchoolIdForUser(user, role)
  if (!schoolId) redirect('/dashboard')

  const admin = createAdminClient()
  const { data: school } = await admin
    .from('schools')
    .select('id, name, module_visibility, multi_program')
    .eq('id', schoolId)
    .maybeSingle()

  if (!school) redirect('/dashboard')

  const visibility = normalizeModuleVisibility(school.module_visibility)
  const canManageContent = Boolean(
    visibility['multi_program.cohort_scoping'] ||
    visibility['multi_program.programs_catalog'] ||
    school.multi_program
  )

  if (!isTeacher && !canManageContent) {
    redirect('/programs')
  }

  const [programs, classesRes, teachersRes] = await Promise.all([
    getProgramsForSchool(schoolId),
    admin
      .from('school_classes')
      .select('id, name, grouping, grade_notes, archived, student_ids, guide_ids, assignments, custom_subjects, materials, program_id, version, updated_at')
      .eq('school_id', schoolId)
      .eq('archived', false)
      .order('name'),
    admin
      .from('staff_members')
      .select('id, name, email, status')
      .eq('school_id', schoolId)
      .eq('status', 'active')
      .order('name'),
  ])

  return (
    <Suspense fallback={<ProgramsContentSkeleton />}>
      <ProgramsContentClient
        schoolId={schoolId}
        schoolName={school.name}
        programs={programs}
        initialClasses={(classesRes.data || []) as unknown as SchoolClass[]}
        teachers={(teachersRes.data || []).map((t: { id: string; name: string | null; email: string; status: string }) => ({
          id: t.id,
          name: t.name || t.email,
          email: t.email,
          status: t.status,
        }))}
        isTeacher={isTeacher}
      />
    </Suspense>
  )
}
