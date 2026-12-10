import { redirect } from 'next/navigation'
import { getRequestUser } from '@/lib/auth/request-user'
import { getRoleHomePath, getUserRole, isOperatorRole } from '@/lib/auth/roles'
import { gradebookContext } from '@/lib/gradebook-route'
import { resolveGradebookTab } from '@/lib/gradebook-report-card'
import { normalizeModuleVisibility } from '@/lib/modules'
import GradebookClient from './GradebookClient'

function Notice({ title, body }: { title: string; body: string }) {
  return (
    <div className="mx-auto max-w-3xl p-4 sm:p-6 lg:p-8">
      <div className="rounded-[12px] border border-[var(--line)] bg-white p-6">
        <h1 className="text-xl font-bold text-[var(--navy)]">{title}</h1>
        <p className="mt-2 text-sm text-[var(--slate)]">{body}</p>
      </div>
    </div>
  )
}

export default async function GradebookPage({
  searchParams,
}: {
  searchParams?: Promise<{ class?: string; tab?: string; view?: string }>
}) {
  const user = await getRequestUser()
  if (!user) redirect('/login')
  const role = getUserRole(user)
  if (!isOperatorRole(role) && role !== 'teacher_guide') redirect(getRoleHomePath(role))

  let result
  try {
    result = await gradebookContext()
  } catch {
    return (
      <p role="alert" className="p-8 text-red-700">
        The gradebook could not be loaded. Refresh to try again.
      </p>
    )
  }
  if (!result.ok) return <Notice title="Gradebook" body={result.error} />

  const classes = result.ctx.classes
    .filter((c) => !c.archived)
    .map((c) => ({ id: c.id, name: c.name, studentCount: (c.student_ids ?? []).length }))
  const params = await searchParams
  const requested = params?.class
  const initialTab = resolveGradebookTab({ tab: params?.tab, view: params?.view })
  const { data: school } = await result.ctx.db
    .from('schools')
    .select('name, module_visibility, philosophy')
    .eq('id', result.ctx.schoolId)
    .maybeSingle()
  const visibility = normalizeModuleVisibility(school?.module_visibility)
  const hasMontessori = Boolean(
    (school as unknown as { has_montessori?: boolean })?.has_montessori ||
    visibility['curriculum.montessori'] ||
    school?.philosophy === 'montessori'
  )
  const schoolName = typeof school?.name === 'string' ? school.name : ''
  const initialClassId = classes.find((c) => c.id === requested)?.id ?? classes[0]?.id ?? ''

  return <GradebookClient classes={classes} initialClassId={initialClassId} role={isOperatorRole(role) ? 'operator' : 'teacher_guide'} initialTab={initialTab} schoolName={schoolName} hasMontessori={hasMontessori} />
}
