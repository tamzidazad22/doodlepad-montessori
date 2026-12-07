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
  ExternalLink,
  AlertTriangle,
  Server,
  CheckCircle2,
  Cookie,
  Clock,
  Shield,
  Scale,
} from 'lucide-react'
import { Logo } from '@/components/brand/Logo'

export const metadata = {
  title: 'Privacy Policy · Doodlepad Microschools',
  description:
    'Comprehensive Privacy Policy and Google API Services User Data Policy compliance disclosure for Doodlepad Microschools.',
}

export default function PrivacyPage() {
  return (
    <main className="min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      {/* Sticky Header */}
      <header className="sticky top-0 z-20 border-b border-[#E2E8F0] bg-white/95 backdrop-blur-sm">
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
              href="/terms"
              className="text-[#64748B] transition hover:text-[#0F172A]"
            >
              Terms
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
        {/* Hero Section */}
        <div className="border-b border-[#E2E8F0] pb-10">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[rgba(16,185,129,0.13)] px-3.5 py-1.5 text-xs font-bold uppercase tracking-wide text-[#0E9E72]">
            <ShieldCheck className="h-3.5 w-3.5" />
            Student Privacy Commitment &amp; Google API Disclosure
          </span>
          <h1 className="mt-4 text-4xl font-extrabold leading-[1.15] tracking-tight sm:text-5xl text-[#0F172A]">
            Privacy Policy
          </h1>
          <p className="mt-3 text-sm font-medium text-[#64748B]">
            Effective Date: December 2025 · Last Updated: December 2025 · Version 2.4
          </p>
          <p className="mt-5 text-base leading-8 text-[#475569]">
            Doodlepad Microschools (hosted at{' '}
            <a
              href="https://school.doodlepad.ai"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-[#0E9E72] underline hover:text-[#0b7e5b]"
            >
              https://school.doodlepad.ai
            </a>
            ) is an educational technology platform purpose-built for children, educators, and innovative learning communities. We adhere to radical data minimalism and absolute institutional ownership: participating schools own their records, student creative works are sacred, and educational data is never commercialized, monetized, or sold.
          </p>

          {/* Critical Google Limited Use Callout Banner */}
          <div className="mt-6 rounded-xl border-2 border-[#10B981]/40 bg-[#ECFDF5] p-5 sm:p-6 text-[#065F46]">
            <div className="flex items-start gap-3.5">
              <ShieldCheck className="h-6 w-6 shrink-0 text-[#059669] mt-0.5" />
              <div>
                <h2 className="text-base font-bold text-[#065F46]">
                  Google API Services User Data Policy Compliance
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[#047857]">
                  <strong>Doodlepad Microschools&apos; use and transfer of information received from Google APIs to any other app will adhere to{' '}
                  <a
                    href="https://developers.google.com/terms/api-services-user-data-policy"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-bold underline hover:text-[#065F46]"
                  >
                    Google API Services User Data Policy
                    <ExternalLink className="h-3 w-3 inline" />
                  </a>
                  , including the Limited Use requirements.</strong>
                </p>
                <p className="mt-2 text-xs leading-relaxed text-[#059669]">
                  Google user data obtained through Google APIs is utilized strictly to provide user-facing calendar synchronization for class schedules, lesson appointments, and educator availability within Doodlepad Microschools. We never sell, transfer, or use Google user data for advertising, marketing, or training artificial intelligence / machine learning models.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Quick Table of Contents Navigation */}
        <div className="my-8 rounded-xl border border-[#E2E8F0] bg-white p-5 sm:p-6 shadow-xs">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
            Table of Contents
          </h2>
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm">
            {[
              { id: 'section-1', title: '1. Introduction, Scope & Developer Identity' },
              { id: 'section-2', title: '2. Categories of Information We Collect' },
              { id: 'section-3', title: '3. Purpose of Processing & How We Use Data' },
              { id: 'section-4', title: '4. Google API Scopes & Limited Use Compliance' },
              { id: 'section-5', title: '5. Prohibition on AI/ML Foundation Model Training' },
              { id: 'section-6', title: '6. Google APIs Terms of Service & AI NCII Prohibition' },
              { id: 'section-7', title: '7. Data Sharing, Transfer & Third-Party Disclosure' },
              { id: 'section-8', title: '8. Enterprise Security, Storage & Encryption' },
              { id: 'section-9', title: '9. Data Retention & Deletion Policy' },
              { id: 'section-10', title: '10. Children’s Privacy (COPPA & FERPA Compliance)' },
              { id: 'section-11', title: '11. Institutional Ownership & Data Portability' },
              { id: 'section-12', title: '12. User Rights, Access & Choices' },
              { id: 'section-13', title: '13. Cookies & Session Technologies' },
              { id: 'section-14', title: '14. Changes to This Privacy Policy' },
              { id: 'section-15', title: '15. Contact Information & Compliance Officer' },
            ].map((item) => (
              <a
                key={item.id}
                href={`#${item.id}`}
                className="text-[#475569] hover:text-[#0E9E72] hover:underline transition truncate"
              >
                {item.title}
              </a>
            ))}
          </div>
        </div>

        {/* Detailed Policy Sections */}
        <div className="space-y-8">
          {/* SECTION 1 */}
          <section
            id="section-1"
            className="rounded-[13px] border border-[#E2E8F0] bg-white p-6 sm:p-8 shadow-xs scroll-mt-24"
          >
            <div className="flex items-start gap-4">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#F1F5F9] text-[#0E9E72]">
                <FileCheck className="h-5 w-5" />
              </div>
              <div className="flex-1">
                <span className="text-xs font-bold uppercase tracking-wider text-[#94A3B8]">
                  Section 01
                </span>
                <h2 className="mt-1 text-xl font-bold text-[#0F172A]">
                  Introduction, Scope &amp; Developer Identity
                </h2>

                <div className="mt-4 space-y-3.5 text-sm leading-7 text-[#475569]">
                  <p>
                    This Privacy Policy governs the collection, processing, storage, and protection of information by{' '}
                    <strong>Doodlepad Microschools</strong> (&ldquo;Doodlepad&rdquo;, &ldquo;we&rdquo;, &ldquo;us&rdquo;, or &ldquo;our&rdquo;), accessible via web application at{' '}
                    <a
                      href="https://school.doodlepad.ai"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-medium text-[#0E9E72] underline hover:text-[#0b7e5b]"
                    >
                      https://school.doodlepad.ai
                    </a>
                    . The application is developed and operated by Doodlepad, with primary engineering and compliance oversight directed by Tamzid Azad (contact:{' '}
                    <a href="mailto:tamzid@doodlepad.ai" className="font-medium text-[#0E9E72] underline">
                      tamzid@doodlepad.ai
                    </a>
                    ; general compliance desk:{' '}
                    <a href="mailto:support@doodlepad.ai" className="font-medium text-[#0E9E72] underline">
                      support@doodlepad.ai
                    </a>
                    ).
                  </p>
                  <p>
                    <strong>Scope of Policy:</strong> This policy applies to all registered individuals and participating institutions, including microschool founders, network administrators, school operators, teacher-guides, pedagogical mentors, enrolled students, and parents or legal guardians. It covers all features of Doodlepad Microschools, including digital whiteboard canvases, class scheduling modules, student rosters, attendance tracking, and connected third-party integrations such as Google Calendar.
                  </p>
                  <p>
                    <strong>Educational Service Provider Philosophy:</strong> Doodlepad operates strictly as a specialized, authorized Educational Service Provider under the direction and supervision of subscribing schools. We adhere to the foundational principles of radical data minimalism, complete institutional sovereignty, and zero data monetization. We collect and process only the minimal data strictly necessary to deliver authenticated instructional workflows and institutional scheduling services.
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* SECTION 2 */}
          <section
            id="section-2"
            className="rounded-[13px] border border-[#E2E8F0] bg-white p-6 sm:p-8 shadow-xs scroll-mt-24"
          >
            <div className="flex items-start gap-4">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#F1F5F9] text-[#0E9E72]">
                <Database className="h-5 w-5" />
              </div>
              <div className="flex-1">
                <span className="text-xs font-bold uppercase tracking-wider text-[#94A3B8]">
                  Section 02
                </span>
                <h2 className="mt-1 text-xl font-bold text-[#0F172A]">
                  Categories of Information We Collect
                </h2>

                <div className="mt-4 space-y-4 text-sm leading-7 text-[#475569]">
                  <p>
                    We collect only the information necessary to fulfill our educational and operational commitments to participating schools. Information is categorized as follows:
                  </p>

                  <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4.5 space-y-3">
                    <h3 className="font-bold text-[#0F172A] flex items-center gap-2">
                      <Users className="h-4 w-4 text-[#0E9E72]" />
                      A. Personal Information
                    </h3>
                    <p className="text-xs leading-relaxed text-[#475569]">
                      When school administrators, educators, or parents set up accounts, we collect:
                    </p>
                    <ul className="list-disc list-inside space-y-1 text-xs text-[#334155]">
                      <li><strong>Account Identifiers:</strong> Full legal name, preferred display name, and institutional or personal email address.</li>
                      <li><strong>Contact Information:</strong> Phone number (when explicitly provided by administrators for emergency institutional alerts).</li>
                      <li><strong>Institutional Affiliation:</strong> Name of participating microschool, school district, or homeschooling pod.</li>
                      <li><strong>Ecosystem Role:</strong> Assigned role within the school tenant (e.g., Microschool Operator, Teacher-Guide, Student, Parent/Guardian).</li>
                      <li><strong>Localization:</strong> Timezone and language preference to ensure accurate class scheduling.</li>
                    </ul>
                  </div>

                  <div className="rounded-lg border border-[#10B981]/30 bg-[#F0FDF4] p-4.5 space-y-3">
                    <h3 className="font-bold text-[#065F46] flex items-center gap-2">
                      <Calendar className="h-4 w-4 text-[#059669]" />
                      B. Google User Data via Google Calendar APIs
                    </h3>
                    <p className="text-xs leading-relaxed text-[#047857]">
                      When an authorized educator or school operator connects their Google account via OAuth 2.0 to sync classroom schedules, Doodlepad accesses and processes the following Google user data:
                    </p>
                    <ul className="list-disc list-inside space-y-1.5 text-xs text-[#065F46]">
                      <li><strong>Google Account Profile Information:</strong> Google account email address and primary Google user account identifier (used solely to link and display the connected account).</li>
                      <li><strong>Calendar Metadata:</strong> Google Calendar ID, primary calendar status, calendar title, and timezone setting.</li>
                      <li><strong>Event Scheduling Data:</strong> Event titles, descriptions, classroom/location strings, start dates, end dates, timestamps, recurrence rules (RRULE), and calendar event identifiers.</li>
                      <li><strong>Attendee &amp; Meeting Data:</strong> Attendee email addresses, display names, and RSVP/invitation responses associated with synchronized classroom sessions or parent conferences.</li>
                      <li><strong>OAuth Authentication Tokens:</strong> OAuth 2.0 access tokens and refresh tokens received from Google authorization servers, stored securely in encrypted server-side vaults to maintain authorized background calendar synchronization.</li>
                    </ul>
                  </div>

                  <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4.5 space-y-3">
                    <h3 className="font-bold text-[#0F172A] flex items-center gap-2">
                      <FileCheck className="h-4 w-4 text-[#0E9E72]" />
                      C. Educational Records &amp; Classroom Data
                    </h3>
                    <p className="text-xs leading-relaxed text-[#475569]">
                      Under the direction of participating schools, we process educational operational records:
                    </p>
                    <ul className="list-disc list-inside space-y-1 text-xs text-[#334155]">
                      <li><strong>Timetable Records:</strong> Academic subject modules, recurring class schedules, cohort timetables, and teacher-guide availability blocks.</li>
                      <li><strong>Student Rosters:</strong> Class enrollment lists, student cohort assignments, and grade-level designations.</li>
                      <li><strong>Attendance Logs:</strong> Daily session check-in timestamps, attendance status codes, and absence records.</li>
                      <li><strong>Pedagogical Notes:</strong> Formative observations, educator lesson feedback, and individualized learning milestones recorded by verified teacher-guides.</li>
                    </ul>
                  </div>

                  <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4.5 space-y-3">
                    <h3 className="font-bold text-[#0F172A] flex items-center gap-2">
                      <Server className="h-4 w-4 text-[#0E9E72]" />
                      D. Technical, Log &amp; Device Information
                    </h3>
                    <p className="text-xs leading-relaxed text-[#475569]">
                      To maintain platform stability, prevent unauthorized intrusions, and diagnose system faults, our servers automatically record standard technical telemetry:
                    </p>
                    <ul className="list-disc list-inside space-y-1 text-xs text-[#334155]">
                      <li><strong>Network Telemetry:</strong> Internet Protocol (IP) address and approximate regional geolocation.</li>
                      <li><strong>Client Environment:</strong> Web browser type and version, operating system, device form factor (desktop, tablet, mobile), and HTTP user-agent header.</li>
                      <li><strong>Operational Telemetry:</strong> Access timestamps, session durations, referring URLs, API endpoint response latencies, and system crash/diagnostic dumps.</li>
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* SECTION 3 */}
          <section
            id="section-3"
            className="rounded-[13px] border border-[#E2E8F0] bg-white p-6 sm:p-8 shadow-xs scroll-mt-24"
          >
            <div className="flex items-start gap-4">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#F1F5F9] text-[#0E9E72]">
                <EyeOff className="h-5 w-5" />
              </div>
              <div className="flex-1">
                <span className="text-xs font-bold uppercase tracking-wider text-[#94A3B8]">
                  Section 03
                </span>
                <h2 className="mt-1 text-xl font-bold text-[#0F172A]">
                  Purpose of Processing &amp; How We Use Data
                </h2>

                <div className="mt-4 space-y-3.5 text-sm leading-7 text-[#475569]">
                  <p>
                    Doodlepad Microschools uses collected information strictly to fulfill contractual and operational educational services requested by partner schools:
                  </p>
                  <ul className="list-disc list-inside space-y-2 text-sm text-[#334155]">
                    <li>
                      <strong>Primary Educational Platform Operations:</strong> Provisioning secure tenant portals for microschools, organizing student cohorts, maintaining curriculum subject slots, and facilitating teacher-supervised instructional workflows.
                    </li>
                    <li>
                      <strong>Google Calendar Synchronization:</strong> Reading and creating calendar events via Google APIs so that teacher-guides and school operators can synchronize class timetables, lesson slots, parent-teacher conferences, and educator availability directly between Doodlepad and their institutional Google Calendar.
                    </li>
                    <li>
                      <strong>Attendance Tracking &amp; Parent Notifications:</strong> Recording student session attendance, calculating daily attendance rates, and transmitting automated schedule confirmations or timetable updates to parents and guardians.
                    </li>
                    <li>
                      <strong>Platform Security, Authentication &amp; Multi-Tenant Segregation:</strong> Authenticating user identities, validating active OAuth sessions, detecting and blocking unauthorized tenant crossover, and maintaining tamper-evident audit logs.
                    </li>
                  </ul>

                  {/* Explicit Negative Covenant Box */}
                  <div className="mt-5 rounded-lg border-2 border-red-200 bg-red-50/70 p-4 text-red-900">
                    <h3 className="font-bold text-sm text-red-900 flex items-center gap-2">
                      <AlertTriangle className="h-4 w-4 text-red-600" />
                      Strict Negative Covenants &amp; Commercial Prohibition
                    </h3>
                    <p className="mt-2 text-xs leading-relaxed text-red-800">
                      We operate under strict contractual and technical negative covenants:
                    </p>
                    <ul className="mt-2 list-disc list-inside space-y-1 text-xs text-red-950 font-medium">
                      <li>Personal information and Google user data are <strong>NEVER sold, rented, leased, bartered, or traded</strong> to any third parties, advertisers, or data brokers.</li>
                      <li>Google user data and student records are <strong>NEVER used for behavioral advertising, commercial marketing, retargeting, or promotional campaigns</strong>.</li>
                      <li>Google user data is <strong>NEVER used to determine creditworthiness, insurance eligibility, or financial profiling</strong>.</li>
                      <li>Google user data is used <strong>STRICTLY AND EXCLUSIVELY</strong> to power the visible scheduling and calendar synchronization features within Doodlepad Microschools.</li>
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* SECTION 4 */}
          <section
            id="section-4"
            className="rounded-[13px] border-2 border-[#10B981]/40 bg-white p-6 sm:p-8 shadow-xs scroll-mt-24"
          >
            <div className="flex items-start gap-4">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#ECFDF5] text-[#0E9E72]">
                <Calendar className="h-5 w-5" />
              </div>
              <div className="flex-1">
                <span className="text-xs font-bold uppercase tracking-wider text-[#0E9E72]">
                  Section 04 · Mandatory Disclosure
                </span>
                <h2 className="mt-1 text-xl font-bold text-[#0F172A]">
                  Google API Scopes &amp; Limited Use Compliance
                </h2>

                <div className="mt-4 space-y-4 text-sm leading-7 text-[#475569]">
                  <p>
                    Doodlepad Microschools requests access to Google APIs exclusively to support essential classroom calendar and lesson scheduling workflows. These scopes are requested only when an educator or administrator explicitly initiates Google Calendar connection within their account settings:
                  </p>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] p-4">
                      <span className="inline-block rounded bg-[#E2E8F0] px-2 py-0.5 font-mono text-[11px] font-bold text-[#334155]">
                        https://www.googleapis.com/auth/calendar
                      </span>
                      <h3 className="mt-2 text-xs font-bold text-[#0F172A]">
                        Full Google Calendar Management
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-[#64748B]">
                        Allows Doodlepad to read, create, update, and manage school calendars, enabling operators to publish complete microschool term schedules, recurring cohort timetables, and academic calendar dates directly into their institutional Google Calendar.
                      </p>
                    </div>

                    <div className="rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] p-4">
                      <span className="inline-block rounded bg-[#E2E8F0] px-2 py-0.5 font-mono text-[11px] font-bold text-[#334155]">
                        https://www.googleapis.com/auth/calendar.events
                      </span>
                      <h3 className="mt-2 text-xs font-bold text-[#0F172A]">
                        Google Calendar Events Management
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-[#64748B]">
                        Allows Doodlepad to create, update, delete, and view individual calendar events to synchronize specific lesson slots, parent-teacher meetings, student tutoring appointments, and educator availability windows in real time.
                      </p>
                    </div>
                  </div>

                  {/* Verbatim Limited Use Requirement */}
                  <div className="rounded-xl border-2 border-[#10B981] bg-[#ECFDF5] p-5 text-[#065F46]">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#047857]">
                      Google API Services User Data Policy Verbatim Disclosure
                    </h3>
                    <p className="mt-2 text-sm font-bold leading-relaxed text-[#065F46]">
                      &ldquo;Doodlepad Microschools&apos; use and transfer of information received from Google APIs to any other app will adhere to{' '}
                      <a
                        href="https://developers.google.com/terms/api-services-user-data-policy"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline hover:text-[#047857] inline-flex items-center gap-1"
                      >
                        Google API Services User Data Policy
                        <ExternalLink className="h-3 w-3 inline" />
                      </a>
                      , including the Limited Use requirements.&rdquo;
                    </p>
                  </div>

                  <p className="text-xs leading-relaxed text-[#475569]">
                    In strict compliance with Google&apos;s Limited Use requirements:
                  </p>
                  <ul className="list-disc list-inside space-y-1.5 text-xs text-[#334155]">
                    <li><strong>Visible User-Facing Features Only:</strong> Data received from Google APIs is processed solely to deliver and improve user-facing features visible to the authorized user in the Doodlepad web application.</li>
                    <li><strong>No Secondary Third-Party Transfer:</strong> Google user data is not transferred to any external party, except as strictly necessary to operate the application infrastructure (e.g., encrypted cloud database hosting under strict confidentiality), to comply with applicable law, or in connection with a corporate restructuring with advance notice.</li>
                    <li><strong>No Human Inspection:</strong> Doodlepad employees and contractors are strictly prohibited from reading or viewing Google user data, unless the user provides explicit written consent for troubleshooting, it is required for security forensics, to comply with applicable law, or the data is aggregated and anonymized for internal system performance analysis.</li>
                  </ul>
                </div>
              </div>
            </div>
          </section>

          {/* SECTION 5 */}
          <section
            id="section-5"
            className="rounded-[13px] border border-[#E2E8F0] bg-white p-6 sm:p-8 shadow-xs scroll-mt-24"
          >
            <div className="flex items-start gap-4">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#F1F5F9] text-[#0E9E72]">
                <BotOff className="h-5 w-5" />
              </div>
              <div className="flex-1">
                <span className="text-xs font-bold uppercase tracking-wider text-[#94A3B8]">
                  Section 05
                </span>
                <h2 className="mt-1 text-xl font-bold text-[#0F172A]">
                  Prohibition on AI/ML Foundation Model Training
                </h2>

                <div className="mt-4 space-y-3.5 text-sm leading-7 text-[#475569]">
                  <p>
                    <strong>Absolute Prohibition on AI/ML Training:</strong> Doodlepad Microschools explicitly affirms that user data received from Google APIs — including Google account email addresses, Google Calendar event titles, descriptions, schedules, attendee metadata, and OAuth tokens — is <strong>NEVER used to train, develop, fine-tune, retrain, benchmark, or improve generalized or non-personalized artificial intelligence (AI) or machine learning (ML) models</strong>, including Large Language Models (LLMs) or commercial foundation algorithms.
                  </p>
                  <p>
                    <strong>Air-Gapped Educational Scaffolding:</strong> Any artificial intelligence tools deployed within Doodlepad Microschools (such as interactive whiteboard pedagogical scaffolding or math drawing assistance) operate strictly on transient, in-session user inputs provided directly within the classroom canvas. These localized tools do not ingest, vectorize, store, or process Google Calendar or Google Workspace data. All Google API data is completely air-gapped from machine learning training datasets.
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* SECTION 6 */}
          <section
            id="section-6"
            className="rounded-[13px] border border-[#E2E8F0] bg-white p-6 sm:p-8 shadow-xs scroll-mt-24"
          >
            <div className="flex items-start gap-4">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#F1F5F9] text-[#0E9E72]">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div className="flex-1">
                <span className="text-xs font-bold uppercase tracking-wider text-[#94A3B8]">
                  Section 06
                </span>
                <h2 className="mt-1 text-xl font-bold text-[#0F172A]">
                  Google APIs Terms of Service &amp; AI NCII Prohibition
                </h2>

                <div className="mt-4 space-y-3.5 text-sm leading-7 text-[#475569]">
                  <p>
                    Doodlepad Microschools operates in strict, full compliance with the{' '}
                    <a
                      href="https://developers.google.com/terms"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-medium text-[#0E9E72] underline hover:text-[#0b7e5b]"
                    >
                      Google APIs Terms of Service
                    </a>{' '}
                    and the Google API Services User Data Policy.
                  </p>
                  <p>
                    <strong>AI NCII &amp; Harmful Content Prohibition:</strong> Doodlepad Microschools explicitly affirms that Google APIs, Google user data, and platform infrastructure are <strong>NOT used, and will NEVER be used, to create, generate, process, host, distribute, or facilitate AI-generated Non-Consensual Intimate Imagery (AI NCII)</strong>, sexually explicit synthetic content, non-consensual media, CSAM, or any harmful, violent, or exploitative materials under any circumstances.
                  </p>
                  <p>
                    <strong>Child Safety Mandate:</strong> As an educational platform dedicated to children, educators, and schools, Doodlepad enforces a zero-tolerance policy against unlawful or harmful content. Any account attempting to utilize platform APIs or integrations for harmful, abusive, or non-educational purposes will be subject to immediate permanent termination, cryptographic token revocation, and mandatory reporting to law enforcement authorities and the National Center for Missing &amp; Exploited Children (NCMEC).
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* SECTION 7 */}
          <section
            id="section-7"
            className="rounded-[13px] border border-[#E2E8F0] bg-white p-6 sm:p-8 shadow-xs scroll-mt-24"
          >
            <div className="flex items-start gap-4">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#F1F5F9] text-[#0E9E72]">
                <Shield className="h-5 w-5" />
              </div>
              <div className="flex-1">
                <span className="text-xs font-bold uppercase tracking-wider text-[#94A3B8]">
                  Section 07
                </span>
                <h2 className="mt-1 text-xl font-bold text-[#0F172A]">
                  Data Sharing, Transfer &amp; Third-Party Disclosure
                </h2>

                <div className="mt-4 space-y-3.5 text-sm leading-7 text-[#475569]">
                  <p>
                    Doodlepad does not sell, rent, monetize, or trade student records, educator data, or Google user data under any circumstances. We share data only in the following strictly limited situations:
                  </p>
                  <ul className="list-disc list-inside space-y-2 text-sm text-[#334155]">
                    <li>
                      <strong>Essential Infrastructure Sub-processors:</strong> We utilize trusted, enterprise-grade cloud hosting and database providers (such as Supabase, AWS, and Vercel) strictly to provide underlying server compute, encrypted storage, and network transport. All sub-processors are bound by written Data Processing Agreements (DPAs) requiring enterprise-grade encryption (AES-256 and TLS 1.3), strict confidentiality, and adherence to FERPA, COPPA, and Google API Services User Data Policy requirements.
                    </li>
                    <li>
                      <strong>Within the Authorized School Tenant:</strong> Information is shared only among verified operators, teacher-guides, and parents enrolled within the specific school instance, according to their authorized role-based permissions.
                    </li>
                    <li>
                      <strong>Legal Compliance &amp; Protection:</strong> We will disclose data only if required to do so by a valid, legally binding court order, search warrant, or subpoena issued by a court of competent jurisdiction. We will promptly notify the subscribing school administrator prior to disclosure, unless prohibited by law or emergency safety circumstances.
                    </li>
                    <li>
                      <strong>Corporate Restructuring:</strong> In the event of a merger, acquisition, or sale of company assets, institutional school data and Google user data will remain subject to the commitments of this Privacy Policy. Schools will receive thirty (30) days prior written notice and the unilateral right to export all records and request complete data destruction prior to the transfer.
                    </li>
                  </ul>
                </div>
              </div>
            </div>
          </section>

          {/* SECTION 8 */}
          <section
            id="section-8"
            className="rounded-[13px] border border-[#E2E8F0] bg-white p-6 sm:p-8 shadow-xs scroll-mt-24"
          >
            <div className="flex items-start gap-4">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#F1F5F9] text-[#0E9E72]">
                <Lock className="h-5 w-5" />
              </div>
              <div className="flex-1">
                <span className="text-xs font-bold uppercase tracking-wider text-[#94A3B8]">
                  Section 08
                </span>
                <h2 className="mt-1 text-xl font-bold text-[#0F172A]">
                  Enterprise Security, Storage &amp; Encryption
                </h2>

                <div className="mt-4 space-y-3.5 text-sm leading-7 text-[#475569]">
                  <p>
                    Doodlepad Microschools implements defense-in-depth, enterprise-grade technical and organizational security measures to protect user records and Google user data against unauthorized access, loss, or alteration:
                  </p>
                  <ul className="list-disc list-inside space-y-2 text-sm text-[#334155]">
                    <li>
                      <strong>Transport Layer Encryption (TLS 1.3):</strong> All network communications between users, client web browsers, and Doodlepad servers are encrypted in transit using TLS 1.3 with modern cipher suites and HTTP Strict Transport Security (HSTS).
                    </li>
                    <li>
                      <strong>Advanced Encryption at Rest (AES-256):</strong> All database records, user profiles, classroom schedules, and system backups are encrypted at rest using industry-standard AES-256 encryption.
                    </li>
                    <li>
                      <strong>Secure Server-Side OAuth Token Vault:</strong> Google OAuth 2.0 access and refresh tokens are encrypted at rest using AES-256 with cryptographically separated encryption keys. Refresh tokens are stored strictly in server-side, access-controlled backend vaults and are <strong>NEVER exposed to the client browser, frontend JavaScript, local storage, or session storage</strong>.
                    </li>
                    <li>
                      <strong>Multi-Tenant Logical Isolation:</strong> Every school tenant operates within a cryptographically enforced logical boundary. Database queries enforce strict tenant identifiers, guaranteeing that data belonging to one microschool or educator is never accessible to another school or unauthorized user.
                    </li>
                    <li>
                      <strong>Granular Role-Based Access Control (RBAC):</strong> Access permissions are enforced at the API route and database levels, ensuring that operators, teacher-guides, students, and parents access only records explicitly authorized for their role.
                    </li>
                  </ul>
                </div>
              </div>
            </div>
          </section>

          {/* SECTION 9 */}
          <section
            id="section-9"
            className="rounded-[13px] border border-[#E2E8F0] bg-white p-6 sm:p-8 shadow-xs scroll-mt-24"
          >
            <div className="flex items-start gap-4">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#F1F5F9] text-[#0E9E72]">
                <Clock className="h-5 w-5" />
              </div>
              <div className="flex-1">
                <span className="text-xs font-bold uppercase tracking-wider text-[#94A3B8]">
                  Section 09
                </span>
                <h2 className="mt-1 text-xl font-bold text-[#0F172A]">
                  Data Retention &amp; Deletion Policy
                </h2>

                <div className="mt-4 space-y-3.5 text-sm leading-7 text-[#475569]">
                  <p>
                    <strong>Retention Period:</strong> Personal information, educational records, and Google user data are retained only for the duration of the subscribing school&apos;s active service contract or while the user maintains an active Google Calendar integration.
                  </p>
                  <p>
                    <strong>Immediate In-App Disconnection:</strong> Users can disconnect their Google Calendar at any time directly through the platform interface by navigating to <code>Settings &gt; Integrations &gt; Google Calendar &gt; Disconnect</code>. Upon disconnection:
                  </p>
                  <ul className="list-disc list-inside space-y-1.5 text-xs text-[#334155]">
                    <li>All Google OAuth tokens (access and refresh tokens) are immediately revoked and permanently purged from active databases.</li>
                    <li>All background calendar synchronization processes terminate instantly.</li>
                    <li>Cached Google Calendar event metadata is deleted from our active databases.</li>
                  </ul>
                  <p>
                    <strong>Revoking Access Directly via Google:</strong> Users may also unilaterally and immediately revoke Doodlepad&apos;s access at any time through their Google Account security dashboard at{' '}
                    <a
                      href="https://myaccount.google.com/permissions"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-medium text-[#0E9E72] underline hover:text-[#0b7e5b] inline-flex items-center gap-1"
                    >
                      https://myaccount.google.com/permissions
                      <ExternalLink className="h-3 w-3 inline" />
                    </a>
                    .
                  </p>
                  <p>
                    <strong>Permanent Data Deletion Protocol:</strong> School administrators, educators, or parents may submit a formal data deletion request at any time by emailing{' '}
                    <a href="mailto:support@doodlepad.ai" className="font-medium text-[#0E9E72] underline">
                      support@doodlepad.ai
                    </a>
                    . Upon receipt of a verified deletion request, or upon termination of an institutional service agreement, all associated personal records, classroom data, Google Calendar data, and credentials will be <strong>permanently and irreversibly destroyed from primary databases and backup archives within thirty (30) calendar days</strong>. A formal written Certificate of Destruction is available upon request.
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* SECTION 10 */}
          <section
            id="section-10"
            className="rounded-[13px] border border-[#E2E8F0] bg-white p-6 sm:p-8 shadow-xs scroll-mt-24"
          >
            <div className="flex items-start gap-4">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#F1F5F9] text-[#0E9E72]">
                <Users className="h-5 w-5" />
              </div>
              <div className="flex-1">
                <span className="text-xs font-bold uppercase tracking-wider text-[#94A3B8]">
                  Section 10
                </span>
                <h2 className="mt-1 text-xl font-bold text-[#0F172A]">
                  Children&apos;s Privacy (COPPA &amp; FERPA Compliance Standards)
                </h2>

                <div className="mt-4 space-y-3.5 text-sm leading-7 text-[#475569]">
                  <p>
                    Doodlepad Microschools is committed to upholding the highest statutory standards for the protection of children&apos;s privacy:
                  </p>
                  <ul className="list-disc list-inside space-y-2 text-sm text-[#334155]">
                    <li>
                      <strong>COPPA Compliance (15 U.S.C. §§ 6501–6506):</strong> Doodlepad does not knowingly collect personal information directly from children under 13 without verified school or parental consent. Subscribing educational institutions and microschool operators contract for our services and provide consent on behalf of parents and legal guardians as authorized under FTC guidance for educational software providers. Student accounts can only be provisioned by authorized school personnel or parents.
                    </li>
                    <li>
                      <strong>FERPA Compliance (34 CFR Part 99):</strong> Doodlepad operates as an authorized &ldquo;School Official&rdquo; with legitimate educational interests under 34 CFR § 99.31(a)(1)(i). Doodlepad remains under the direct control and authority of participating schools regarding the maintenance, use, and disclosure of student education records.
                    </li>
                    <li>
                      <strong>Protection of Minors in Digital Classrooms:</strong> Interactive whiteboard rooms and collaborative desks are strictly teacher-gated. Unmoderated student gathering rooms are prevented by software design; live media channels terminate automatically the moment the supervising educator leaves. Student profiles are non-public and cannot be indexed by search engines.
                    </li>
                  </ul>
                </div>
              </div>
            </div>
          </section>

          {/* SECTION 11 */}
          <section
            id="section-11"
            className="rounded-[13px] border border-[#E2E8F0] bg-white p-6 sm:p-8 shadow-xs scroll-mt-24"
          >
            <div className="flex items-start gap-4">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#F1F5F9] text-[#0E9E72]">
                <Database className="h-5 w-5" />
              </div>
              <div className="flex-1">
                <span className="text-xs font-bold uppercase tracking-wider text-[#94A3B8]">
                  Section 11
                </span>
                <h2 className="mt-1 text-xl font-bold text-[#0F172A]">
                  Institutional Ownership &amp; Data Portability
                </h2>

                <div className="mt-4 space-y-3.5 text-sm leading-7 text-[#475569]">
                  <p>
                    <strong>100% Institutional Ownership:</strong> Participating schools, microschools, and educators retain complete, exclusive ownership, title, copyright, and intellectual property rights over all curriculum materials, student drawings, roster data, and educational records uploaded to or created on Doodlepad Microschools. Doodlepad acquires no proprietary rights or commercial licenses to school or student content.
                  </p>
                  <p>
                    <strong>Full Data Portability:</strong> Schools maintain the unrestricted right to export their complete data repository at any time in open, standardized, machine-readable formats (JSON and CSV). Upon written request or contract conclusion, our engineering team provides comprehensive export assistance to ensure seamless institutional data migration.
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* SECTION 12 */}
          <section
            id="section-12"
            className="rounded-[13px] border border-[#E2E8F0] bg-white p-6 sm:p-8 shadow-xs scroll-mt-24"
          >
            <div className="flex items-start gap-4">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#F1F5F9] text-[#0E9E72]">
                <Scale className="h-5 w-5" />
              </div>
              <div className="flex-1">
                <span className="text-xs font-bold uppercase tracking-wider text-[#94A3B8]">
                  Section 12
                </span>
                <h2 className="mt-1 text-xl font-bold text-[#0F172A]">
                  User Rights, Access &amp; Choices
                </h2>

                <div className="mt-4 space-y-3.5 text-sm leading-7 text-[#475569]">
                  <p>
                    Under applicable state and federal privacy regulations (including FERPA, COPPA, and state student data privacy acts), users, educators, and parents maintain specific enforceable rights:
                  </p>
                  <ul className="list-disc list-inside space-y-2 text-sm text-[#334155]">
                    <li><strong>Right to Inspect:</strong> Parents and guardians have the right to inspect and review their child&apos;s educational records stored within Doodlepad.</li>
                    <li><strong>Right to Rectification:</strong> Users have the right to request correction of inaccurate, incomplete, or outdated personal information.</li>
                    <li><strong>Right to Erasure (&ldquo;Right to be Forgotten&rdquo;):</strong> Users or schools may request permanent deletion of their account and all associated personal records.</li>
                    <li><strong>Right to Revoke Integrations:</strong> Users may disconnect Google Calendar integration at any time without terminating their primary educational account.</li>
                    <li><strong>Right to Object &amp; Restrict:</strong> Users may restrict processing of their personal data or request that their child&apos;s digital account be deactivated.</li>
                  </ul>
                  <p>
                    To exercise any of these rights, contact your school administration or email our Data Protection Officer directly at{' '}
                    <a href="mailto:support@doodlepad.ai" className="font-medium text-[#0E9E72] underline">
                      support@doodlepad.ai
                    </a>
                    . All verified requests receive a formal substantive response within forty-eight (48) hours.
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* SECTION 13 */}
          <section
            id="section-13"
            className="rounded-[13px] border border-[#E2E8F0] bg-white p-6 sm:p-8 shadow-xs scroll-mt-24"
          >
            <div className="flex items-start gap-4">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#F1F5F9] text-[#0E9E72]">
                <Cookie className="h-5 w-5" />
              </div>
              <div className="flex-1">
                <span className="text-xs font-bold uppercase tracking-wider text-[#94A3B8]">
                  Section 13
                </span>
                <h2 className="mt-1 text-xl font-bold text-[#0F172A]">
                  Cookies &amp; Session Technologies
                </h2>

                <div className="mt-4 space-y-3.5 text-sm leading-7 text-[#475569]">
                  <p>
                    <strong>Strictly Essential Authentication Cookies Only:</strong> Doodlepad Microschools utilizes only essential, first-party HTTP-only session cookies and authentication tokens strictly required to authenticate user sessions, protect against Cross-Site Request Forgery (CSRF) attacks, and maintain session security.
                  </p>
                  <p>
                    <strong>Zero Advertising or Tracking Cookies:</strong> We <strong>DO NOT</strong> use third-party advertising cookies, marketing pixels, social media tracking tags, behavioral trackers, or cross-site analytics cookies. Users can configure browser preferences to block cookies, although disabling essential authentication cookies will prevent access to logged-in platform features.
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* SECTION 14 */}
          <section
            id="section-14"
            className="rounded-[13px] border border-[#E2E8F0] bg-white p-6 sm:p-8 shadow-xs scroll-mt-24"
          >
            <div className="flex items-start gap-4">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#F1F5F9] text-[#0E9E72]">
                <FileCheck className="h-5 w-5" />
              </div>
              <div className="flex-1">
                <span className="text-xs font-bold uppercase tracking-wider text-[#94A3B8]">
                  Section 14
                </span>
                <h2 className="mt-1 text-xl font-bold text-[#0F172A]">
                  Changes to This Privacy Policy
                </h2>

                <div className="mt-4 space-y-3.5 text-sm leading-7 text-[#475569]">
                  <p>
                    We may update this Privacy Policy periodically to reflect enhancements to our platform features, statutory privacy amendments, or modifications in Google API developer policies.
                  </p>
                  <p>
                    <strong>Advance Notification:</strong> When material changes are made that impact user rights, data collection categories, or Google API data processing, we will provide at least thirty (30) calendar days prior written notice via email to registered school administrators and post a prominent notice banner on{' '}
                    <a href="https://school.doodlepad.ai" className="font-medium text-[#0E9E72] underline">
                      https://school.doodlepad.ai
                    </a>
                    . Continued use of Doodlepad Microschools following the effective date of an updated policy constitutes institutional acceptance of the updated terms.
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* SECTION 15 */}
          <section
            id="section-15"
            className="rounded-[13px] border border-[#E2E8F0] bg-white p-6 sm:p-8 shadow-xs scroll-mt-24"
          >
            <div className="flex items-start gap-4">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#F1F5F9] text-[#0E9E72]">
                <Mail className="h-5 w-5" />
              </div>
              <div className="flex-1">
                <span className="text-xs font-bold uppercase tracking-wider text-[#94A3B8]">
                  Section 15
                </span>
                <h2 className="mt-1 text-xl font-bold text-[#0F172A]">
                  Contact Information &amp; Compliance Officer
                </h2>

                <div className="mt-4 space-y-3.5 text-sm leading-7 text-[#475569]">
                  <p>
                    Doodlepad maintains a dedicated Data Protection &amp; Security Compliance Desk to answer privacy inquiries, facilitate security audits, process FERPA/COPPA requests, and handle Google data deletion inquiries:
                  </p>

                  <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4.5 space-y-2 text-xs text-[#334155]">
                    <p><strong>Application:</strong> Doodlepad Microschools (<a href="https://school.doodlepad.ai" className="text-[#0E9E72] underline">https://school.doodlepad.ai</a>)</p>
                    <p><strong>Developer Organization:</strong> Doodlepad (Doodlepad AI Inc.)</p>
                    <p><strong>Lead Engineer &amp; Privacy Officer:</strong> Tamzid Azad (<a href="mailto:tamzid@doodlepad.ai" className="text-[#0E9E72] underline">tamzid@doodlepad.ai</a>)</p>
                    <p><strong>Dedicated Privacy &amp; Compliance Email:</strong> <a href="mailto:support@doodlepad.ai" className="text-[#0E9E72] underline">support@doodlepad.ai</a></p>
                    <p><strong>Response Commitment:</strong> All compliance inquiries, Google data audits, and deletion requests receive a formal written response within forty-eight (48) hours.</p>
                  </div>
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* Bottom CTA Card */}
        <div className="mt-12 rounded-[13px] border border-[#E2E8F0] bg-[#0F172A] p-7 text-white sm:flex sm:items-center sm:justify-between">
          <div>
            <h3 className="text-lg font-bold">Have privacy or data protection questions?</h3>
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

        {/* Footer */}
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
            &copy; {new Date().getFullYear()} Doodlepad Microschools. All rights reserved.
          </p>
        </footer>
      </div>
    </main>
  )
}
