import Link from 'next/link'
import { PoweredByDoodlepad, SchoolBrand } from '@/components/brand/SchoolBrand'
import { getSchoolProfile, type SchoolProfile } from '@/lib/school-profile'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { findInviteByToken, inviteState } from '@/lib/invitations'
import { findAuthUserByEmail } from '@/lib/staff'
import JoinForm from './JoinForm'

export const metadata = { title: 'Join your school' }

const PROBLEMS = {
  missing: 'This invitation link is not valid.',
  used: 'This invitation has already been used.',
  revoked: 'This invitation was replaced by a newer one.',
  expired: 'This invitation has expired.',
} as const

function Shell({ children, school }: { children: React.ReactNode; school?: SchoolProfile }) {
  return (
    <main className="flex min-h-screen flex-col items-center bg-[var(--bg)] p-4">
      <div className="my-auto w-full max-w-md py-8">
        <header className="mb-8 flex justify-center">
          <SchoolBrand name={school?.name} logoUrl={school?.logoUrl} />
        </header>
        <section className="rounded-2xl border border-[var(--line)] bg-white p-8 shadow-sm">
          {children}
        </section>
      </div>
      <footer className="py-4 text-center">
        <PoweredByDoodlepad />
      </footer>
    </main>
  )
}

export default async function JoinPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>
}) {
  const { token } = await searchParams
  const admin = createAdminClient()
  const invite = token ? await findInviteByToken(admin, token) : null
  const state = token ? inviteState(invite) : 'none'

  if (state !== 'ok' || !invite || !token) {
    return (
      <Shell>
        <h1 className="text-xl font-bold text-[var(--navy)]">
          {state === 'none' ? 'You need an invitation' : 'This link cannot be used'}
        </h1>
        <p className="mt-2 text-sm leading-6 text-[var(--slate)]">
          {state === 'none'
            ? 'Teachers, parents, and school operators join through a link their school sends them. Ask your school for yours.'
            : `${PROBLEMS[state as keyof typeof PROBLEMS]} Ask your school for a new link.`}
        </p>
        <div className="mt-6 flex flex-wrap gap-x-4 gap-y-2 text-sm">
          <Link className="font-medium text-[var(--navy)] underline" href="/login">
            Sign in
          </Link>
          <Link className="text-[var(--slate)] underline" href="/pilot">
            Start a school
          </Link>
        </div>
      </Shell>
    )
  }

  const [school, auth, existingUser] = await Promise.all([
    getSchoolProfile(admin, invite.school_id),
    createClient().then((db) => db.auth.getUser()),
    findAuthUserByEmail(invite.email),
  ])
  const signedInEmail = auth.data.user?.email ?? null

  return (
    <Shell school={school}>
      <JoinForm
        token={token}
        email={invite.email}
        role={invite.role}
        schoolName={school.name || 'your school'}
        signedInEmail={signedInEmail}
        hasAccount={Boolean(existingUser)}
      />
    </Shell>
  )
}
