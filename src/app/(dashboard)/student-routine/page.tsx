import { CalendarDays, Clock } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'

const routine = [
  { day: 'Monday', blocks: ['Morning Circle', 'Project Math', 'Reading Lab'] },
  { day: 'Tuesday', blocks: ['Language Arts', 'Science Studio', 'Reflection'] },
  { day: 'Wednesday', blocks: ['Quran / Arabic', 'Hands-on Project', 'Independent Study'] },
  { day: 'Thursday', blocks: ['Math Workshop', 'History Seminar', 'Reading Circle'] },
  { day: 'Friday', blocks: ['Review', 'Presentations', 'Community Time'] },
]

export default function StudentRoutinePage() {
  return (
    <div className="p-8">
      <div className="mb-8">
        <p className="text-xs font-semibold uppercase tracking-[1.2px] text-[var(--role-student)]">Student portal</p>
        <h1 className="mt-2 text-3xl font-bold text-[var(--navy)]">Class routine</h1>
        <p className="mt-2 max-w-2xl text-[var(--slate)]">A student-friendly view of the weekly rhythm.</p>
      </div>

      <div className="grid gap-4 xl:grid-cols-5">
        {routine.map((day) => (
          <Card key={day.day}>
            <CardContent className="p-5">
              <div className="mb-4 flex items-center gap-2">
                <CalendarDays className="h-4 w-4 text-[var(--emerald-dark)]" />
                <h2 className="font-bold text-[var(--navy)]">{day.day}</h2>
              </div>
              <div className="space-y-3">
                {day.blocks.map((block) => (
                  <div key={block} className="rounded-[10px] border border-[var(--line)] bg-white p-3">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[var(--slate-light)]">
                      <Clock className="h-3.5 w-3.5" />
                      Routine block
                    </div>
                    <p className="mt-1 text-sm font-bold text-[var(--navy)]">{block}</p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}
