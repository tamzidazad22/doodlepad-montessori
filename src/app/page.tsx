import Link from 'next/link'
import {
  ArrowRight,
  CalendarDays,
  CreditCard,
  LineChart,
  MessageSquare,
} from 'lucide-react'
import { Logo } from '@/components/brand/Logo'
import { createClient } from '@/lib/supabase/server'

const essentials = [
  {
    label: 'Billing',
    icon: CreditCard,
    copy: 'Invoice families, track payments, and send reminders before late fees apply.',
  },
  {
    label: 'Communication',
    icon: MessageSquare,
    copy: 'Message families and post school updates in one shared place.',
  },
  {
    label: 'Progress',
    icon: LineChart,
    copy: 'Track each student and share clear progress with their parents.',
  },
  {
    label: 'Scheduling',
    icon: CalendarDays,
    copy: 'Plan the weekly routine and keep classes predictable for everyone.',
  },
]

export default async function LandingPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  const primaryHref = user ? '/dashboard' : '/signup'
  const primaryLabel = user ? 'Open dashboard' : 'Start your pilot'

  return (
    <main className="flex min-h-screen flex-col bg-[#F8FAFC] text-[#0F172A]">
      <header className="border-b border-[#E2E8F0]">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-4 sm:px-6">
          <Link href="/" aria-label="Doodlepad Microschools home">
            <Logo height={32} />
          </Link>
          <Link
            href={user ? '/dashboard' : '/login'}
            className="text-sm font-semibold text-[#64748B] transition hover:text-[#0F172A]"
          >
            {user ? 'Go to portal' : 'Sign in'}
          </Link>
        </div>
      </header>

      <section className="flex flex-1 items-center px-5 py-16 sm:px-6 sm:py-24">
        <div className="mx-auto w-full max-w-5xl">
          <div className="mx-auto max-w-2xl text-center">
            <span className="inline-flex items-center rounded-full bg-[rgba(16,185,129,0.13)] px-3.5 py-1.5 text-xs font-bold uppercase tracking-wide text-[#0E9E72]">
              Built for microschool operators
            </span>
            <h1 className="mt-6 text-4xl font-extrabold leading-[1.08] tracking-tight sm:text-5xl">
              Run your whole microschool from one simple place.
            </h1>
            <p className="mx-auto mt-5 max-w-xl text-lg leading-8 text-[#64748B]">
              Billing, family messages, progress, and scheduling — together, so a
              small team can run a real school without juggling separate tools.
            </p>
            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link
                href={primaryHref}
                className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#0F172A] px-7 text-sm font-bold text-white transition hover:bg-[#1B2A4A] sm:w-auto"
              >
                {primaryLabel}
                <ArrowRight className="h-4 w-4" />
              </Link>
              {!user && (
                <Link
                  href="/login"
                  className="inline-flex h-12 w-full items-center justify-center rounded-full border border-[#E2E8F0] bg-white px-7 text-sm font-bold text-[#0F172A] transition hover:border-[#CBD5E1] sm:w-auto"
                >
                  Sign in
                </Link>
              )}
            </div>
          </div>

          <div className="mx-auto mt-14 grid max-w-4xl gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {essentials.map(({ label, icon: Icon, copy }) => (
              <div
                key={label}
                className="rounded-[13px] border border-[#E2E8F0] bg-white p-5 text-left"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F1F5F9]">
                  <Icon className="h-5 w-5 text-[#64748B]" />
                </div>
                <h2 className="mt-4 text-base font-bold text-[#0F172A]">{label}</h2>
                <p className="mt-1.5 text-sm leading-6 text-[#64748B]">{copy}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <footer className="bg-[#0F172A] px-5 py-8 sm:px-6">
        <div className="mx-auto flex max-w-5xl flex-col items-center justify-between gap-4 sm:flex-row">
          <Logo variant="reversed" height={26} />
          <p className="text-xs text-white/60">
            © {new Date().getFullYear()} Doodlepad Microschools
          </p>
        </div>
      </footer>
    </main>
  )
}
