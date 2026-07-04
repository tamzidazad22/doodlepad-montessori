import Link from 'next/link'
import { BookOpen, CalendarDays, CheckCircle2, ClipboardList, GraduationCap, Library } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'

const studentActions = [
  { title: 'Class routine', description: 'See what is scheduled for the week.', icon: CalendarDays, href: '/student-routine', state: 'Available' },
  { title: 'Study', description: 'Review lesson objectives, materials, and study notes.', icon: BookOpen, href: '/student-study', state: 'Available' },
  { title: 'Homework', description: 'See assigned practice from your lessons.', icon: ClipboardList, href: '/student-homework', state: 'Available' },
  { title: 'Exams', description: 'Review assessments and posted grades.', icon: CheckCircle2, href: '/student-exams', state: 'Available' },
  { title: 'Courses', description: 'Browse your subjects and course materials.', icon: Library, href: '/student-courses', state: 'Available' },
]

export default function StudentHomePage() {
  return (
    <div className="p-8">
      <div className="mb-8">
        <p className="text-xs font-semibold uppercase tracking-[1.2px] text-[var(--role-student)]">Student portal</p>
        <h1 className="mt-2 text-3xl font-bold text-[var(--navy)]">Your learning dashboard</h1>
        <p className="mt-2 max-w-2xl text-[var(--slate)]">
          Your routine, study tasks, homework, exams, and courses live here.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {studentActions.map((item) => {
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

      <div className="mt-8 rounded-[13px] border border-[var(--role-student)] bg-white p-6 shadow-[var(--shadow-rest)]">
        <GraduationCap className="h-6 w-6 text-[var(--role-student)]" />
        <h2 className="mt-4 text-lg font-bold text-[var(--navy)]">A space for your school day</h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-[var(--slate)]">
          Start with your routine, then move through your study work, assignments, exams, and courses as your school posts them.
        </p>
      </div>
    </div>
  )
}
