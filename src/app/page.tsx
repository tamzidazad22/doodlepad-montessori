import Image from 'next/image'
import Link from 'next/link'
import {
  ArrowRight,
  Bell,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  GraduationCap,
  LayoutDashboard,
  Library,
  MessageSquare,
  Sparkles,
  Users,
} from 'lucide-react'
import { createClient } from '@/lib/supabase/server'

const roleTracks = [
  {
    title: 'Operator',
    description: 'Run the microschool from one command center.',
    icon: LayoutDashboard,
    actions: ['Dashboard', 'Organization settings', 'Student roster', 'Announcements'],
  },
  {
    title: 'Parents',
    description: 'Stay connected to progress, payments, and messages.',
    icon: Users,
    actions: ['See progress', 'Pay bills', 'Read messages', 'School updates'],
  },
  {
    title: 'Students',
    description: 'Know what to study, what is due, and what comes next.',
    icon: GraduationCap,
    actions: ['Class routine', 'Study', 'Homework', 'Exams', 'Courses'],
  },
  {
    title: 'Teacher / Guide',
    description: 'Prepare learning materials and guide daily instruction.',
    icon: BookOpen,
    actions: ['Subjects', 'Lesson plans', 'Quiz/exams', 'Reading materials'],
  },
]

const platformPillars = [
  { label: 'Planning', icon: Sparkles, copy: 'Generate and organize lesson plans with AI support.' },
  { label: 'Operations', icon: ClipboardList, copy: 'Track attendance, schedules, students, and school routines.' },
  { label: 'Communication', icon: MessageSquare, copy: 'Keep families aligned with messages and announcements.' },
]

export default async function LandingPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const primaryHref = user ? '/dashboard' : '/signup'
  const secondaryHref = user ? '/dashboard' : '/login'
  const primaryLabel = user ? 'Open dashboard' : 'Start your pilot'
  const secondaryLabel = user ? 'Go to portal' : 'Sign in'

  return (
    <main className="min-h-screen bg-[#fbfaf7] text-[#172033]">
      <header className="sticky top-0 z-30 border-b border-[#172033]/10 bg-[#fbfaf7]/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4 sm:px-8">
          <Link href="/" className="flex items-center" aria-label="Doodlepad home">
            <Image src="/logo.png" alt="Doodlepad" width={168} height={48} priority />
          </Link>
          <nav className="hidden items-center gap-7 text-sm font-semibold text-[#172033]/70 md:flex">
            <a href="#platform" className="hover:text-[#0f7b72]">Platform</a>
            <a href="#roles" className="hover:text-[#0f7b72]">Roles</a>
            <a href="#pilot" className="hover:text-[#0f7b72]">Pilot</a>
          </nav>
          <Link
            href={secondaryHref}
            className="rounded-full border border-[#172033]/15 bg-white px-4 py-2 text-sm font-bold text-[#172033] shadow-sm transition hover:border-[#0f7b72]/40 hover:text-[#0f7b72]"
          >
            {secondaryLabel}
          </Link>
        </div>
      </header>

      <section className="relative overflow-hidden border-b border-[#172033]/10 bg-[#fbfaf7]">
        <div className="absolute inset-x-0 bottom-0 h-36 bg-[#0f7b72]" />
        <div className="mx-auto grid min-h-[calc(100vh-81px)] max-w-7xl content-between px-5 py-14 sm:px-8 lg:py-18">
          <div className="max-w-4xl">
            <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-[#0f7b72]/25 bg-white px-4 py-2 text-sm font-bold text-[#0f7b72] shadow-sm">
              <CheckCircle2 className="h-4 w-4" />
              Microschool operating system
            </div>
            <h1 className="max-w-4xl text-5xl font-black leading-[1.02] tracking-normal text-[#172033] sm:text-6xl lg:text-7xl">
              Run learning, families, and operations from one calm workspace.
            </h1>
            <p className="mt-6 max-w-2xl text-lg font-medium leading-8 text-[#172033]/68 sm:text-xl">
              Doodlepad gives microschool operators, parents, students, and guides a shared place for schedules, lesson plans, progress, messages, and daily school routines.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link
                href={primaryHref}
                className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-[#172033] px-6 text-sm font-black text-white shadow-lg shadow-[#172033]/20 transition hover:bg-[#243044]"
              >
                {primaryLabel}
                <ArrowRight className="h-4 w-4" />
              </Link>
              <a
                href="#roles"
                className="inline-flex h-12 items-center justify-center rounded-full border border-[#172033]/15 bg-white px-6 text-sm font-black text-[#172033] shadow-sm transition hover:border-[#0f7b72]/40 hover:text-[#0f7b72]"
              >
                View user roles
              </a>
            </div>
          </div>

          <div className="relative mt-12 rounded-[2rem] border border-white/35 bg-white shadow-2xl shadow-[#172033]/18 lg:mt-16">
            <div className="grid gap-0 overflow-hidden rounded-[2rem] lg:grid-cols-[260px_1fr]">
              <aside className="hidden bg-[#172033] p-6 text-white lg:block">
                <Image src="/logo.png" alt="Doodlepad" width={150} height={42} className="brightness-0 invert" />
                <div className="mt-8 space-y-2 text-sm font-bold text-white/70">
                  {['Dashboard', 'Guide Planning', 'Student Management', 'Scheduling', 'Family Portal'].map((item, index) => (
                    <div key={item} className={`rounded-xl px-3 py-3 ${index === 0 ? 'bg-[#089e8f] text-white' : 'bg-white/5'}`}>
                      {item}
                    </div>
                  ))}
                </div>
              </aside>
              <div className="bg-white p-5 sm:p-7">
                <div className="flex flex-col gap-4 border-b border-[#172033]/10 pb-5 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-sm font-black uppercase text-[#0f7b72]">Today at school</p>
                    <h2 className="mt-1 text-2xl font-black text-[#172033]">A clear day for everyone</h2>
                  </div>
                  <div className="rounded-full bg-[#fbfaf7] px-4 py-2 text-sm font-bold text-[#172033]/70">
                    4 roles aligned
                  </div>
                </div>
                <div className="grid gap-4 py-5 sm:grid-cols-2 lg:grid-cols-4">
                  {[
                    { label: 'Present', value: '18/20', icon: CheckCircle2, color: 'text-emerald-600', bg: 'bg-emerald-50' },
                    { label: 'Classes', value: '7', icon: CalendarDays, color: 'text-blue-600', bg: 'bg-blue-50' },
                    { label: 'Messages', value: '12', icon: Bell, color: 'text-amber-600', bg: 'bg-amber-50' },
                    { label: 'Lessons', value: '24', icon: Library, color: 'text-[#0f7b72]', bg: 'bg-[#0f7b72]/10' },
                  ].map((stat) => {
                    const Icon = stat.icon
                    return (
                      <div key={stat.label} className="rounded-2xl border border-[#172033]/10 bg-white p-4 shadow-sm">
                        <div className={`mb-4 flex h-10 w-10 items-center justify-center rounded-xl ${stat.bg}`}>
                          <Icon className={`h-5 w-5 ${stat.color}`} />
                        </div>
                        <p className="text-2xl font-black text-[#172033]">{stat.value}</p>
                        <p className="text-sm font-bold text-[#172033]/50">{stat.label}</p>
                      </div>
                    )
                  })}
                </div>
                <div className="grid gap-4 border-t border-[#172033]/10 pt-5 lg:grid-cols-3">
                  {platformPillars.map((pillar) => {
                    const Icon = pillar.icon
                    return (
                      <div key={pillar.label} className="rounded-2xl bg-[#fbfaf7] p-5">
                        <Icon className="h-5 w-5 text-[#0f7b72]" />
                        <h3 className="mt-4 text-base font-black text-[#172033]">{pillar.label}</h3>
                        <p className="mt-2 text-sm font-medium leading-6 text-[#172033]/60">{pillar.copy}</p>
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="roles" className="bg-white px-5 py-20 sm:px-8">
        <div className="mx-auto max-w-7xl">
          <div className="max-w-3xl">
            <p className="text-sm font-black uppercase text-[#0f7b72]">Built around the real people in a microschool</p>
            <h2 className="mt-3 text-4xl font-black text-[#172033] sm:text-5xl">Four workspaces, one shared school picture.</h2>
          </div>
          <div className="mt-10 grid gap-5 md:grid-cols-2 xl:grid-cols-4">
            {roleTracks.map((role) => {
              const Icon = role.icon
              return (
                <article key={role.title} className="rounded-3xl border border-[#172033]/10 bg-[#fbfaf7] p-6 shadow-sm">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#089e8f] text-white">
                    <Icon className="h-6 w-6" />
                  </div>
                  <h3 className="mt-5 text-xl font-black text-[#172033]">{role.title}</h3>
                  <p className="mt-2 min-h-14 text-sm font-medium leading-6 text-[#172033]/62">{role.description}</p>
                  <div className="mt-5 space-y-2">
                    {role.actions.map((action) => (
                      <div key={action} className="flex items-center gap-2 text-sm font-bold text-[#172033]/75">
                        <CheckCircle2 className="h-4 w-4 text-[#0f7b72]" />
                        {action}
                      </div>
                    ))}
                  </div>
                </article>
              )
            })}
          </div>
        </div>
      </section>

      <section id="platform" className="bg-[#fbfaf7] px-5 py-20 sm:px-8">
        <div className="mx-auto grid max-w-7xl gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:items-start">
          <div>
            <p className="text-sm font-black uppercase text-[#0f7b72]">Operating rhythm</p>
            <h2 className="mt-3 text-4xl font-black text-[#172033]">Less admin drift. More school clarity.</h2>
            <p className="mt-5 text-base font-medium leading-8 text-[#172033]/62">
              Doodlepad connects daily operations with learning delivery, so a small team can run a serious school without stitching together five separate tools.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {[
              { title: 'AI lesson planning', copy: 'Create full lesson plans and materials faster.', icon: Sparkles },
              { title: 'Weekly scheduling', copy: 'Keep the class routine visible and predictable.', icon: CalendarDays },
              { title: 'Student records', copy: 'Manage roster, attendance, and parent details.', icon: Users },
              { title: 'Family updates', copy: 'Send announcements and keep messages in one place.', icon: MessageSquare },
              { title: 'Parent actions', copy: 'Progress, billing, and messages have a clear destination.', icon: CreditCard },
              { title: 'Student learning', copy: 'Courses, study tasks, homework, and exams are organized by role.', icon: GraduationCap },
            ].map((item) => {
              const Icon = item.icon
              return (
                <div key={item.title} className="rounded-3xl bg-white p-6 shadow-sm ring-1 ring-[#172033]/10">
                  <Icon className="h-6 w-6 text-[#0f7b72]" />
                  <h3 className="mt-5 text-lg font-black text-[#172033]">{item.title}</h3>
                  <p className="mt-2 text-sm font-medium leading-6 text-[#172033]/60">{item.copy}</p>
                </div>
              )
            })}
          </div>
        </div>
      </section>

      <section id="pilot" className="bg-[#172033] px-5 py-16 text-white sm:px-8">
        <div className="mx-auto flex max-w-7xl flex-col gap-7 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-sm font-black uppercase text-[#65d0c2]">Founding operator pilot</p>
            <h2 className="mt-3 max-w-2xl text-3xl font-black sm:text-4xl">Start with the operator workspace, then expand roles as your microschool grows.</h2>
          </div>
          <Link
            href={primaryHref}
            className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-white px-6 text-sm font-black text-[#172033] transition hover:bg-[#f4f0e8]"
          >
            {primaryLabel}
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>
    </main>
  )
}
