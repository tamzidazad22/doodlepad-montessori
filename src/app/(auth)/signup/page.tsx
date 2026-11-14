import Link from 'next/link'
import { ArrowRight, ShieldCheck, Mail } from 'lucide-react'
import { Logo } from '@/components/brand/Logo'

export default function SignupPage() {
  return (
    <div className="min-h-screen bg-[#fbfaf7] flex items-center justify-center p-4">
      <div className="w-full max-w-lg">
        <div className="text-center mb-8">
          <div className="inline-flex items-center mb-2">
            <Logo height={40} />
          </div>
          <p className="text-[var(--slate)] text-sm">Doodlepad Microschools</p>
        </div>

        <div className="bg-white rounded-2xl p-8 shadow-sm border border-[var(--line)]">
          <div className="mb-6 text-center">
            <div className="inline-flex items-center gap-1.5 bg-[var(--emerald-tint)] text-[var(--emerald-dark)] text-xs font-semibold px-3 py-1 rounded-full mb-3">
              <ShieldCheck className="h-3.5 w-3.5" /> Curated Partner Onboarding
            </div>
            <h1 className="text-2xl font-bold text-gray-900 mb-2">
              School profiles are provisioned by our team
            </h1>
            <p className="text-sm text-gray-600 leading-relaxed">
              To ensure every microschool launches with tailored rhythms, billing, and curriculum,
              school creation is managed directly by Doodlepad administrators.
            </p>
          </div>

          <div className="space-y-4 my-6">
            <div className="rounded-xl border border-[var(--line)] bg-[#f8fafc] p-5">
              <h2 className="text-sm font-bold text-gray-900 mb-1">
                Want to launch a school on Doodlepad?
              </h2>
              <p className="text-xs text-gray-600 mb-4 leading-relaxed">
                Start with our founding pilot. We set up your school, configure your learning rhythms,
                and provide your dedicated operator account.
              </p>
              <Link
                href="/pilot"
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--navy)] px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#1B2A4A]"
              >
                Request your pilot <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            <div className="rounded-xl border border-[var(--line)] bg-white p-5">
              <h2 className="text-sm font-bold text-gray-900 mb-1">
                Already have a provisioned school account?
              </h2>
              <p className="text-xs text-gray-600 mb-4 leading-relaxed">
                If our team has created your client profile, sign in with your operator email and password.
              </p>
              <Link
                href="/login"
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-gray-300 bg-white px-4 py-2.5 text-sm font-bold text-gray-800 shadow-sm transition hover:bg-gray-50"
              >
                Sign in to your school
              </Link>
            </div>
          </div>

          <div className="rounded-xl bg-amber-50/70 border border-amber-200/60 p-4 text-xs text-amber-900 flex items-start gap-2.5">
            <Mail className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              <strong>Teachers, parents, &amp; students:</strong> You join through an invitation link sent directly by your school leader. Check your inbox or use Sign In above.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
