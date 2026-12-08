import Link from 'next/link'
import { CalendarCheck, Check, Wrench } from 'lucide-react'
import { Logo } from '@/components/brand/Logo'
import { PilotRequestForm } from './PilotRequestForm'

export const metadata = {
  title: 'Start your pilot · Doodlepad Microschools',
}

const included = [
  'Up to 3 operator accounts',
  'Up to 5 teachers',
  'Up to 50 students, with parent accounts included',
  'Unlimited customizations, built with you',
]

const expectations = [
  {
    icon: Wrench,
    title: 'Done-for-you setup',
    copy: 'We implement your whole school — roster, classes, billing and messaging — so you start ready to run.',
  },
  {
    icon: CalendarCheck,
    title: 'Bi-weekly check-ins',
    copy: 'We meet every two weeks to hear your feedback and shape the product around how your school actually works.',
  },
  {
    icon: Check,
    title: 'Three months at the pilot rate',
    copy: 'Tailored founding pilot rate agreed upon together before we launch.',
  },
]

export default function PilotPage() {
  return (
    <main className="min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      <header className="border-b border-[#E2E8F0]">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4 sm:px-6">
          <Link href="/" aria-label="Doodlepad Microschools home">
            <Logo height={32} />
          </Link>
          <Link
            href="/login"
            className="rounded-lg bg-[#0F172A] px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-[#1E293B]"
          >
            Sign in
          </Link>
        </div>
      </header>

      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-14 sm:px-6 lg:grid-cols-2 lg:gap-14 lg:py-20">
        <section>
          <span className="inline-flex items-center rounded-full bg-[rgba(16,185,129,0.13)] px-3.5 py-1.5 text-xs font-bold uppercase tracking-wide text-[#0E9E72]">
            Founding pilot
          </span>
          <h1 className="mt-6 text-4xl font-extrabold leading-[1.08] tracking-tight sm:text-5xl">
            Start your Doodlepad pilot.
          </h1>
          <p className="mt-4 max-w-md text-lg leading-8 text-[#64748B]">
            A hands-on pilot for microschool operators. We set your school up, run it with you,
            and shape the product around your needs.
          </p>

          <div className="mt-8 rounded-[13px] border border-[#E2E8F0] bg-white p-6">
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-extrabold text-[#0F172A]">Custom Quote</span>
              <span className="text-sm font-semibold text-[#64748B]">tailored pilot</span>
            </div>
            <p className="mt-1 text-sm font-medium text-[#0E9E72]">
              Transparent pricing based on your school profile
            </p>
            <ul className="mt-5 space-y-2.5">
              {included.map((item) => (
                <li key={item} className="flex items-center gap-2.5 text-sm text-[#0F172A]">
                  <Check className="h-4 w-4 shrink-0 text-[#10B981]" />
                  {item}
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-8 space-y-5">
            <p className="text-sm font-bold uppercase tracking-wide text-[#64748B]">
              What to expect
            </p>
            {expectations.map(({ icon: Icon, title, copy }) => (
              <div key={title} className="flex gap-4">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F1F5F9]">
                  <Icon className="h-5 w-5 text-[#64748B]" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#0F172A]">{title}</h3>
                  <p className="mt-1 text-sm leading-6 text-[#64748B]">{copy}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="lg:pt-2">
          <PilotRequestForm />
        </section>
      </div>
    </main>
  )
}
