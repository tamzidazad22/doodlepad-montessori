import Link from 'next/link'
import {
  FileText,
  School,
  KeyRound,
  ShieldAlert,
  UserCheck,
  Palette,
  Activity,
  AlertTriangle,
  Clock,
  Scale,
  Mail,
  ArrowRight,
  ShieldCheck,
} from 'lucide-react'
import { Logo } from '@/components/brand/Logo'

export const metadata = {
  title: 'Terms of Service · Doodlepad Microschools',
}

const sections = [
  {
    number: '01',
    title: 'Acceptance & Educational Scope',
    icon: FileText,
    body: 'These Terms of Service constitute a legally binding agreement between Doodlepad Microschools (“Doodlepad”, “we”, “us”) and the educational institution, microschool operator, educator, or authorized user (“School”, “Customer”, or “User”) accessing or utilizing the Doodlepad platform, whiteboards, student portfolios, communication tools, and related services. By accessing or using the platform, the subscribing institution and its authorized members agree to be governed by these Terms and our integrated Privacy Policy.',
  },
  {
    number: '02',
    title: 'School Authorization & Guardian Notice',
    icon: School,
    body: 'The subscribing school represents and warrants that it possesses full legal authority under applicable federal, state, and local educational regulations (including FERPA and COPPA) to contract for Doodlepad services and to authorize student accounts. The school affirms that it provides all required notices to parents and legal guardians, obtains parental consent where mandated by law, and acts as the designated agent authorizing student participation in educational technology tools.',
  },
  {
    number: '03',
    title: 'Account Security & Credential Protection',
    icon: KeyRound,
    body: 'School operators, educators, and guardians are responsible for maintaining the confidentiality and integrity of their login credentials, passwords, and multi-tenant authentication keys. Accounts may not be shared across individuals outside authorized household or classroom assignments. The school agrees to promptly notify Doodlepad at support@doodlepad.ai of any unauthorized account access, credential compromise, or suspected security breach.',
  },
  {
    number: '04',
    title: 'Acceptable Use & Collaborative Etiquette',
    icon: ShieldAlert,
    body: 'Doodlepad provides a safe, nurturing learning ecosystem. Users agree not to engage in unlawful conduct, harassment, bullying, transmission of malicious code, unauthorized reverse engineering, or inappropriate media sharing. Doodlepad and supervising educators maintain the unrestricted right to lock canvases, freeze drawing desks, mute real-time channels, or revoke access for any user violating classroom etiquette or community safety policies.',
  },
  {
    number: '05',
    title: 'Educator-Supervised Classroom Sessions',
    icon: UserCheck,
    body: 'Real-time collaborative whiteboard rooms, drawing sessions, and live interactive desks are designed exclusively for educator-supervised instruction. An active, verified educator or school-approved guide must initiate and maintain presence during live collaborative sessions. Unmoderated student gathering rooms are strictly prohibited by system architecture; session channels terminate automatically upon educator exit.',
  },
  {
    number: '06',
    title: 'Intellectual Property & Educational Content',
    icon: Palette,
    body: 'Doodlepad retains all exclusive rights, title, and intellectual property in and to the platform software, user interface design, logos, brand assets, proprietary algorithms, and underlying infrastructure. Conversely, the subscribing educational institution and its students retain 100% ownership, copyright, and title to all original educational curriculum, student drawings, written submissions, portfolio artifacts, and school-uploaded materials.',
  },
  {
    number: '07',
    title: 'Service Availability & Maintenance',
    icon: Activity,
    body: 'Doodlepad strives to provide 99.9% uptime during standard school instructional hours. Routine maintenance windows and system upgrades are scheduled outside peak school hours whenever practicable, with advance notification provided to school administrators. Doodlepad is not liable for temporary service interruptions caused by third-party internet backbone disruptions, local network failures, or circumstances beyond our reasonable control.',
  },
  {
    number: '08',
    title: 'Disclaimer of Warranties & Limitation of Liability',
    icon: AlertTriangle,
    body: 'Except as expressly provided in an executed enterprise service agreement, Doodlepad is provided on an “as is” and “as available” basis without warranties of any kind, whether express or implied. To the maximum extent permitted by applicable law, in no event shall Doodlepad be liable for indirect, incidental, special, or consequential damages. Total cumulative liability under these Terms shall not exceed the aggregate fees paid by the customer to Doodlepad in the twelve (12) months preceding the incident.',
  },
  {
    number: '09',
    title: 'Term, Suspension & Deletion',
    icon: Clock,
    body: 'These Terms remain in effect throughout the duration of the school\'s active subscription or pilot term. Either party may terminate for material breach if uncured within thirty (30) days of written notice. Upon termination or expiration, Doodlepad will provide the school thirty (30) days to export all institutional records, following which all school data will be permanently purged in accordance with our data destruction protocols.',
  },
  {
    number: '10',
    title: 'Governing Law & Dispute Resolution',
    icon: Scale,
    body: 'These Terms are governed by and construed in accordance with the laws of the State of Delaware, without regard to conflict of law principles. Any dispute, claim, or controversy arising out of or relating to these Terms shall be resolved first through good-faith executive negotiation, and if unresolved, through binding arbitration or state/federal courts of competent jurisdiction.',
  },
  {
    number: '11',
    title: 'Google APIs Terms of Service & AI NCII Prohibition',
    icon: ShieldCheck,
    body: 'In strict compliance with the Google APIs Terms of Service and Google API Services User Data Policy (including Limited Use requirements), Doodlepad Microschools and its users are prohibited from utilizing Google APIs, integrations, or platform artificial intelligence capabilities to generate, host, distribute, or facilitate AI-generated Non-Consensual Intimate Imagery (AI NCII), sexually explicit content, or non-consensual media under any circumstances. Doodlepad accesses Google Calendar APIs (https://www.googleapis.com/auth/calendar and https://www.googleapis.com/auth/calendar.events) exclusively to synchronize class schedules, session times, and educator availability for Doodlepad Microschools (https://school.doodlepad.ai). Google user data is never sold, transferred to data brokers, used for advertising, or used to train AI or ML models. OAuth tokens and calendar data are encrypted at rest (AES-256) and in transit (TLS 1.3), retained only while the integration is active, and permanently deleted within 30 days of disconnection or upon request to support@doodlepad.ai.',
  },
  {
    number: '12',
    title: 'Legal Inquiries & Contact',
    icon: Mail,
    body: 'For formal legal notices, contract administration, licensing questions, or terms inquiries, please contact our legal department at support@doodlepad.ai or reach out directly to your assigned school partner representative.',
  },
]

export default function TermsPage() {
  return (
    <main className="min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      <header className="sticky top-0 z-20 border-b border-[#E2E8F0] bg-white/90 backdrop-blur-sm">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-4 sm:px-6">
          <Link href="/" aria-label="Doodlepad Microschools home">
            <Logo height={32} />
          </Link>
          <div className="flex items-center gap-4 text-sm font-semibold">
            <Link
              href="/"
              className="text-[#64748B] transition hover:text-[#0F172A]"
            >
              Home
            </Link>
            <Link
              href="/login"
              className="rounded-lg bg-[#0F172A] px-3.5 py-1.5 text-white transition hover:bg-[#1E293B]"
            >
              Sign in
            </Link>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-4xl px-5 py-12 sm:px-6 lg:py-16">
        <div className="border-b border-[#E2E8F0] pb-10">
          <span className="inline-flex items-center rounded-full bg-[rgba(16,185,129,0.13)] px-3.5 py-1.5 text-xs font-bold uppercase tracking-wide text-[#0E9E72]">
            Educational Institutional Agreement
          </span>
          <h1 className="mt-4 text-4xl font-extrabold leading-[1.1] tracking-tight sm:text-5xl text-[#0F172A]">
            Terms of Service
          </h1>
          <p className="mt-3 text-sm font-medium text-[#64748B]">
            Effective Date: December 2025 · Master Terms of Service
          </p>
          <p className="mt-5 text-base leading-8 text-[#475569]">
            Welcome to Doodlepad Microschools. These Terms of Service outline the rules, rights, and responsibilities governing the use of our collaborative educational software, whiteboards, student portfolios, and administrative tools by educational institutions, operators, teachers, parents, and students.
          </p>
        </div>

        <div className="mt-10 space-y-6">
          {sections.map(({ number, title, icon: Icon, body }) => (
            <section
              key={number}
              className="rounded-[13px] border border-[#E2E8F0] bg-white p-6 sm:p-7 shadow-xs"
            >
              <div className="flex items-start gap-4">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F1F5F9] text-[#0E9E72]">
                  <Icon className="h-5 w-5" />
                </div>
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-[#94A3B8]">
                      Section {number}
                    </span>
                  </div>
                  <h2 className="mt-1 text-lg font-bold text-[#0F172A]">
                    {title}
                  </h2>
                  <p className="mt-3 text-sm leading-7 text-[#475569]">
                    {body}
                  </p>
                </div>
              </div>
            </section>
          ))}
        </div>

        <div className="mt-12 rounded-[13px] border border-[#E2E8F0] bg-[#0F172A] p-7 text-white sm:flex sm:items-center sm:justify-between">
          <div>
            <h3 className="text-lg font-bold">Questions about our Terms?</h3>
            <p className="mt-1 text-sm text-[#94A3B8]">
              Contact our Legal &amp; Institutional Compliance Counsel.
            </p>
          </div>
          <a
            href="mailto:support@doodlepad.ai"
            className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#10B981] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#0E9E72] sm:mt-0"
          >
            <span>Email support@doodlepad.ai</span>
            <ArrowRight className="h-4 w-4" />
          </a>
        </div>

        <footer className="mt-14 border-t border-[#E2E8F0] pt-8 text-center text-xs text-[#64748B]">
          <div className="flex flex-wrap items-center justify-center gap-6 font-medium">
            <Link href="/" className="hover:text-[#0F172A] transition">
              Home
            </Link>
            <Link href="/pilot" className="hover:text-[#0F172A] transition">
              Request a pilot
            </Link>
            <Link href="/privacy" className="hover:text-[#0F172A] transition">
              Privacy Policy
            </Link>
            <Link href="/login" className="hover:text-[#0F172A] transition">
              Sign in
            </Link>
          </div>
          <p className="mt-4 text-[#94A3B8]">
            © {new Date().getFullYear()} Doodlepad Microschools. All rights reserved.
          </p>
        </footer>
      </div>
    </main>
  )
}
