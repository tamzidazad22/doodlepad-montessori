import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getRequestUser } from '@/lib/auth/request-user'
import { getRoleHomePath, getUserRole, isOperatorRole } from '@/lib/auth/roles'
import { getTeacherWorkspace } from '@/lib/portal-server'
import { createAdminClient } from '@/lib/supabase/admin'
import { normalizeModuleVisibility } from '@/lib/modules'

export default async function RoomLogPage() {
  const user = await getRequestUser()
  if (!user) redirect('/login')
  const role = getUserRole(user)
  if (!isOperatorRole(role) && role !== 'teacher_guide') redirect(getRoleHomePath(role))

  const admin = createAdminClient()
  const workspace = role === 'teacher_guide' ? await getTeacherWorkspace(user) : null
  if (workspace && !workspace.schoolId) redirect(getRoleHomePath(role))
  const schoolQuery = admin.from('schools').select('id,module_visibility')
  const { data: school, error: schoolError } = await (workspace
    ? schoolQuery.eq('id', workspace.schoolId ?? '')
    : schoolQuery.eq('operator_id', user.id)
  ).maybeSingle()

  if (schoolError) throw new Error('We could not load your school. Try again.')
  if (!school || !normalizeModuleVisibility(school.module_visibility).daily_care) {
    redirect(getRoleHomePath(role))
  }

  const { data: operatorRooms, error: roomsError } = workspace
    ? { data: null, error: null }
    : await admin.from('school_classes')
        .select('id,name')
        .eq('school_id', school.id)
        .eq('archived', false)
        .order('name')

  if (roomsError) throw new Error('We could not load your rooms. Try again.')
  const rooms = workspace?.classes ?? operatorRooms ?? []

  return (
    <div className="mx-auto max-w-4xl space-y-5 p-4 sm:p-6 lg:p-8">
      <header>
        <h1 className="text-2xl font-bold text-[var(--navy)]">Room Log</h1>
        <p className="mt-1 text-sm text-[var(--slate)]">Choose a room to log care or view its timeline.</p>
      </header>
      {rooms.length ? (
        <ul className="divide-y divide-[var(--line)] rounded-[13px] border border-[var(--line)] bg-white">
          {rooms.map((room) => (
            <li key={room.id}>
              <Link
                href={`/classes/${room.id}/daily-feed`}
                className="flex min-h-14 items-center justify-between gap-3 px-4 py-3 text-sm font-semibold text-[var(--navy)] hover:bg-[var(--bg-soft)]"
              >
                <span>{room.name}</span>
                <span className="font-medium text-[var(--slate)]">Open log →</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-[13px] border border-[var(--line)] bg-white p-5 text-sm text-[var(--slate)]">
          {isOperatorRole(role) ? 'No rooms have been set up.' : 'No rooms are assigned to you yet. Ask your school operator to assign you to a room.'}
          {isOperatorRole(role) && (
            <Link href="/classes" className="ml-2 font-semibold text-[var(--navy)] underline">Set up rooms</Link>
          )}
        </p>
      )}
    </div>
  )
}
