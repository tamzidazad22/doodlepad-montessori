import Link from 'next/link'
import { BookOpen, CheckCircle2, ClipboardList, Library, Sparkles } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'

const guideActions = [
  { title: 'Subjects / Lesson plans', description: 'Plan instruction and create teaching materials.', icon: BookOpen, href: '/lesson-planning', state: 'Available' },
  { title: 'Courses', description: 'Organize subjects and grade-level learning paths.', icon: Library, href: '/courses', state: 'Available' },
  { title: 'Homework', description: 'Publish assignments and practice work.', icon: CheckCircle2, href: '/assignments', state: 'Available' },
  { title: 'Exams & quizzes', description: 'Post assessments and review student attempts.', icon: ClipboardList, href: '/quizzes', state: 'Available' },
]

export default function GuideHomePage() {
  return (
    <div className="p-8">
      <div className="mb-8">
        <p className="text-xs font-semibold uppercase tracking-[1.2px] text-[var(--role-guide)]">Teacher / guide portal</p>
        <h1 className="mt-2 text-3xl font-bold text-[var(--navy)]">Instruction workspace</h1>
        <p className="mt-2 max-w-2xl text-[var(--slate)]">A focused guide view for lessons, assessments, and materials.</p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {guideActions.map((item) => {
          const Icon = item.icon
          const card = (
            <Card className={`h-full transition ${item.href ? 'hover:shadow-[var(--shadow-hover)]' : 'opacity-85'}`}>
              <CardContent className="p-5">
                <div className={`mb-5 flex h-11 w-11 items-center justify-center rounded-xl ${item.href ? 'bg-[var(--emerald-tint)] text-[var(--emerald-dark)]' : 'bg-[var(--bg-soft)] text-[var(--slate)]'}`}>
                  <Icon className="h-5 w-5" />
                </div>
                <div className="flex items-center justify-between gap-3">
                  <h2 className="font-bold text-[var(--navy)]">{item.title}</h2>
                  <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${item.href ? 'bg-[var(--emerald-tint)] text-[var(--emerald-dark)]' : 'bg-[var(--bg-soft)] text-[var(--slate)]'}`}>{item.state}</span>
                </div>
                <p className="mt-2 text-sm leading-6 text-[var(--slate)]">{item.description}</p>
              </CardContent>
            </Card>
          )

          if (!item.href) {
            return <div key={item.title}>{card}</div>
          }

          return (
            <Link key={item.title} href={item.href}>
              {card}
            </Link>
          )
        })}
      </div>

      <div className="mt-8 rounded-[13px] border border-[var(--role-guide)] bg-white p-6 shadow-[var(--shadow-rest)]">
        <Sparkles className="h-6 w-6 text-[var(--role-guide)]" />
        <h2 className="mt-4 text-lg font-bold text-[var(--navy)]">Tools for teaching</h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-[var(--slate)]">
          Plan lessons, prepare assessments, and collect reading materials for the week ahead.
        </p>
      </div>
    </div>
  )
}
