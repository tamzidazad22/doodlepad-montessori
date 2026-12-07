import Link from 'next/link'
import {
  ShieldCheck,
  Lock,
  EyeOff,
  BotOff,
  Users,
  Database,
  FileCheck,
  Mail,
  ArrowRight,
  Calendar,
} from 'lucide-react'
import { Logo } from '@/components/brand/Logo'

export const metadata = {
  title: 'Privacy Policy · Doodlepad Microschools',
}

const sections = [
  {
    number: '01',
    title: 'Purpose-Limited Educational Use',
    icon: EyeOff,
    body: 'Doodlepad Microschools (hosted at https://school.doodlepad.ai) collects and processes student personal information exclusively to deliver, maintain, and enhance educational services contracted by partner schools. Doodlepad does not sell, rent, monetize, or commercialize student data under any circumstances. There is no behavioral profiling, commercial advertising, or third-party marketing on the platform. Personal records are processed strictly within the authorized instructional and administrative scope defined by the enrolled educational institution.',
  },
  {
    number: '02',
    title: 'COPPA & FERPA Compliance Standards',
    icon: FileCheck,
    body: 'Doodlepad operates as an authorized educational service provider under the direct supervision, control, and authority of each subscribing school. Doodlepad complies with the Family Educational Rights and Privacy Act (FERPA) and the Children\'s Online Privacy Protection Act (COPPA). Participating schools act as the educational authority delegating service provision, granting consent on behalf of parents and legal guardians for educational use, and maintaining custody over student educational records.',
  },
  {
    number: '03',
    title: 'Enterprise Data Security & Encryption',
    icon: Lock,
    body: 'All platform communications and data in transit are encrypted using modern Transport Layer Security (TLS 1.3) protocols. All stored records, media files, and database backups are protected using industry-standard AES-256 encryption at rest. Doodlepad enforces strict multi-tenant logical isolation and granular role-based access control (RBAC), ensuring that operators, teacher-guides, parents, and students can only access records specifically provisioned to their verified roles.',
  },
  {
    number: '04',
    title: 'Artificial Intelligence Safeguards',
    icon: BotOff,
    body: 'Student submissions, creative drawings, whiteboard canvases, uploaded media, audio/video streams, and collaborative dialogues are NEVER used to train, fine-tune, or evaluate public or third-party commercial AI foundation models. AI capabilities within Doodlepad are restricted strictly to transient pedagogical scaffolding, instructional assistance, and classroom workflows within the verified school tenant.',
  },
  {
    number: '05',
    title: 'Real-Time Whiteboard & Media Protection',
    icon: ShieldCheck,
    body: 'Collaborative whiteboard rooms and live interactive drawing desks are strictly teacher-gated. Students cannot initiate, enter, or remain in unmoderated virtual rooms without an active, verified educator present. Real-time media feeds and canvas sockets automatically terminate the moment the supervising educator leaves or closes the session. Doodlepad does not maintain persistent media feeds or unmoderated student lobbies.',
  },
  {
    number: '06',
    title: 'Institutional Data Ownership & Portability',
    icon: Database,
    body: 'The subscribing educational institution retains 100% legal ownership, title, and copyright over all student educational records, roster data, learning portfolios, and student-generated media. Schools may request a full export of their data in standardized, machine-readable formats at any time. Upon formal contract conclusion or written school request, Doodlepad permanently purges all school data from primary databases and backup systems within thirty (30) calendar days, providing written verification of complete destruction.',
  },
  {
    number: '07',
    title: 'Parental & Guardian Rights',
    icon: Users,
    body: 'Parents and legal guardians maintain the fundamental right to inspect, review, and verify the accuracy of their child\'s educational records held within Doodlepad. Parents may request record corrections or request the termination of their student\'s digital account through their school administration. Doodlepad collaborates promptly with school officials to honor and fulfill all verified parental data requests in accordance with federal and state regulations.',
  },
  {
    number: '08',
    title: 'Google User Data Access & Scopes',
    icon: Calendar,
    body: 'Doodlepad Microschools (https://school.doodlepad.ai) requests access to Google Calendar APIs solely to synchronize classroom schedules, session times, and educator availability. Specifically, Doodlepad requests the following OAuth 2.0 scopes: https://www.googleapis.com/auth/calendar (read and write access to Google Calendar to create, update, and delete school schedule events) and https://www.googleapis.com/auth/calendar.events (read and write access to Google Calendar events to synchronize class sessions and educator availability). These scopes are requested only when educators or administrators explicitly connect their Google Calendar account within the platform settings.',
  },
  {
    number: '09',
    title: 'Google User Data Usage',
    icon: EyeOff,
    body: 'Google user data accessed via Google APIs — including Google Calendar data, OAuth tokens, and associated calendar information — is used solely to coordinate school schedules, class sessions, and educator calendars within Doodlepad Microschools. Doodlepad does not use Google user data for advertising, marketing, profiling, or any purpose unrelated to the educational scheduling services described at the time of authorization. Use of Google user data is limited to providing or improving the features visible to the user within the authorized context.',
  },
  {
    number: '10',
    title: 'No Sharing or Transfer of Google Data',
    icon: ShieldCheck,
    body: 'We do not sell, rent, trade, transfer, or disclose Google user data or calendar data to any third parties, data brokers, or advertising networks for any reason. Google user data is not shared with other users, tenants, or schools beyond what is strictly necessary to deliver the requested scheduling feature. Doodlepad does not allow any third-party service to access Google user data obtained through our Google API integration, except as required to operate the platform under the direct control of the authorized school or educator.',
  },
  {
    number: '11',
    title: 'Data Protection & Encryption of Google Data',
    icon: Lock,
    body: 'All Google OAuth tokens and calendar information are encrypted in transit via TLS 1.3 and encrypted at rest using AES-256 encryption. We enforce strict role-based access control and tenant isolation, ensuring that Google Calendar tokens and calendar data belonging to one educator or school are never accessible to other tenants. OAuth refresh tokens are stored in encrypted, access-controlled backend storage and are never exposed to the client browser or other users.',
  },
  {
    number: '12',
    title: 'Data Retention & Deletion Policy',
    icon: Database,
    body: 'Google user data and OAuth tokens are retained only while the user\'s Google integration remains actively connected. Users can disconnect Google Calendar at any time from their account settings, which immediately revokes our OAuth token access. Users may also request permanent deletion of all stored Google data by contacting support@doodlepad.ai. All associated Google user data, OAuth tokens, and calendar information are permanently destroyed within 30 days of disconnection or deletion request. Doodlepad does not retain any Google user data after the authorized integration is revoked.',
  },
  {
    number: '13',
    title: 'No AI Model Training on Google User Data',
    icon: BotOff,
    body: 'Google user data obtained via Google APIs is NEVER used to train, develop, fine-tune, or improve generalized or non-personalized artificial intelligence (AI) or machine learning (ML) models. This prohibition applies to all Google user data, including Google Calendar data, event details, scheduling information, and any OAuth-scoped user information. AI features within Doodlepad operate exclusively on data the user explicitly provides within the platform context, and never on Google API data.',
  },
  {
    number: '14',
    title: 'Google APIs Terms of Service & AI NCII Prohibition',
    icon: ShieldCheck,
    body: 'Doodlepad Microschools complies strictly with the Google APIs Terms of Service and Google API Services User Data Policy, including the Limited Use requirements. Doodlepad does not utilize Google APIs or artificial intelligence capabilities to create, process, distribute, or facilitate AI-generated Non-Consensual Intimate Imagery (AI NCII), sexually explicit materials, or harmful synthetic media under any circumstances. Google Workspace and Calendar integration data is processed strictly to coordinate educational learning sessions, class schedules, and attendance for students and educators, and is never sold, shared with data brokers, or used to train artificial intelligence models.',
  },
  {
    number: '15',
    title: 'Security Inquiries & Contact',
    icon: Mail,
    body: 'Doodlepad maintains a dedicated security and compliance team to answer questions, facilitate data audits, and promptly investigate inquiries from school administrators and parents. For formal inquiries, compliance audits, data protection concerns, or Google data deletion requests, please contact our compliance officer at support@doodlepad.ai.',
  },
]

export default function PrivacyPage() {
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
            Student Privacy Commitment
          </span>
          <h1 className="mt-4 text-4xl font-extrabold leading-[1.1] tracking-tight sm:text-5xl text-[#0F172A]">
            Privacy Policy
          </h1>
          <p className="mt-3 text-sm font-medium text-[#64748B]">
            Effective Date: December 2025 · Dedicated Educational Service Provider Standards
          </p>
          <p className="mt-5 text-base leading-8 text-[#475569]">
            Doodlepad Microschools is purpose-built for children, educators, and innovative learning communities. We believe in radical data minimalism and absolute institutional ownership: schools own their records, student creative works are sacred, and educational data is never monetized or exposed.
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
            <h3 className="text-lg font-bold">Have privacy or data questions?</h3>
            <p className="mt-1 text-sm text-[#94A3B8]">
              Reach out directly to our Data Protection &amp; Security Team.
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
            <Link href="/terms" className="hover:text-[#0F172A] transition">
              Terms of Service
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
