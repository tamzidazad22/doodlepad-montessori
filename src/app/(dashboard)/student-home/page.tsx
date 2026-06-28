import Link from 'next/link'
import { BookOpen, CalendarDays, CheckCircle2, ClipboardList, GraduationCap, Library } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'

const studentActions = [
  { title: 'Class routine', description: 'See what is scheduled for the week.', icon: CalendarDays, href: '/student-routine', state: 'Available' },
  { title: 'Study', description: 'A focused study workspace will live here.', icon: BookOpen, href: null, state: 'Planned' },
  { title: 'Homework', description: 'Assignments and due dates will live here.', icon: ClipboardList, href: null, state: 'Planned' },
  { title: 'Exams', description: 'Upcoming quizzes and exam prep will live here.', icon: CheckCircle2, href: null, state: 'Planned' },
  { title: 'Courses', description: 'Course modules and progress will live here.', icon: Library, href: null, state: 'Planned' },
]

export default function StudentHomePage() {
  return (
    <div className="p-8">
      <div className="mb-8">
        <p className="text-sm font-bold uppercase tracking-wide text-[#0f7b72]">Student Portal</p>
        <h1 className="mt-2 text-3xl font-black text-gray-900">Your learning dashboard</h1>
        <p className="mt-2 max-w-2xl text-gray-500">
          This view is for students: routine, study tasks, homework, exams, and courses.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {studentActions.map((item) => {
          const Icon = item.icon
          const card = (
            <Card className={`h-full transition ${item.href ? 'hover:shadow-md' : 'opacity-80'}`}>
              <CardContent className="p-5">
                <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-xl bg-[#0f7b72]/10 text-[#0f7b72]">
                  <Icon className="h-5 w-5" />
                </div>
                <div className="flex items-center justify-between gap-3">
                  <h2 className="font-black text-gray-900">{item.title}</h2>
                  <span className="rounded-full bg-gray-100 px-2.5 py-1 text-xs font-bold text-gray-600">{item.state}</span>
                </div>
                <p className="mt-2 text-sm leading-6 text-gray-500">{item.description}</p>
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

      <div className="mt-8 rounded-2xl border border-[#0f7b72]/15 bg-[#0f7b72]/5 p-6">
        <GraduationCap className="h-6 w-6 text-[#0f7b72]" />
        <h2 className="mt-4 text-lg font-black text-gray-900">Student access is separate now</h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-gray-600">
          Student accounts no longer see guide planning, student management, scheduling admin, or operator dashboard modules.
        </p>
      </div>
    </div>
  )
}
