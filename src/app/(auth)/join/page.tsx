import Link from 'next/link'
import Image from 'next/image'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { findInviteByToken, inviteState } from '@/lib/invitations'
import JoinForm from './JoinForm'

export const metadata = { title: 'Join your school · Doodlepad' }

const PROBLEMS = {
  missing: 'This invitation link is not valid.',
  used: 'This invitation has already been used.',
  revoked: 'This invitation was replaced by a newer one.',
  expired: 'This invitation has expired.',
} as const

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#fbfaf7] p-4">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <Image src="/logo.png" alt="Doodlepad" width={180} height={52} className="mx-auto" />
        </div>
        <section className="rounded-2xl border border-[var(--line)] bg-white p-8 shadow-sm">
          {children}
        </section>
      </div>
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
            ? 'Teachers and parents join through a link their school sends them. Ask your school for yours.'
            : `${PROBLEMS[state as keyof typeof PROBLEMS]} Ask your school for a new link.`}
        </p>
        <div className="mt-6 flex flex-wrap gap-x-4 gap-y-2 text-sm">
          <Link className="font-medium text-[var(--navy)] underline" href="/login">
            Sign in
          </Link>
          <Link className="text-[var(--slate)] underline" href="/signup">
            Start a school
          </Link>
        </div>
      </Shell>
    )
  }

  const [{ data: school }, auth] = await Promise.all([
    admin.from('schools').select('name').eq('id', invite.school_id).maybeSingle(),
    createClient().then((db) => db.auth.getUser()),
  ])
  const signedInEmail = auth.data.user?.email ?? null

  return (
    <Shell>
      <JoinForm
        token={token}
        email={invite.email}
        role={invite.role}
        schoolName={school?.name || 'your school'}
        signedInEmail={signedInEmail}
      />
    </Shell>
  )
}
