import { redirect } from 'next/navigation'
import { CalendarDays, Clock, MapPin, UserRound } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { createClient } from '@/lib/supabase/server'
import { getRoleHomePath, getUserRole } from '@/lib/auth/roles'
import { formatStudentTime, getStudentRoutineData } from '@/lib/student-portal'

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const SCHOOL_DAYS = [1, 2, 3, 4, 5]

export default async function StudentRoutinePage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const role = getUserRole(user)

  if (role !== 'student') {
    redirect(getRoleHomePath(role))
  }

  const { student, schedules } = await getStudentRoutineData(user?.email)

  return (
    <div className="p-8">
      <div className="mb-8">
        <p className="text-xs font-semibold uppercase tracking-[1.2px] text-[var(--role-student)]">Student portal</p>
        <h1 className="mt-2 text-3xl font-bold text-[var(--navy)]">Class routine</h1>
        <p className="mt-2 max-w-2xl text-[var(--slate)]">
          {student ? `Weekly schedule for ${student.first_name}.` : 'Your school schedule appears here once your student record is connected.'}
        </p>
      </div>

      {!student ? (
        <Card>
          <CardContent className="p-8 text-center">
            <CalendarDays className="mx-auto h-10 w-10 text-[var(--slate-light)]" />
            <h2 className="mt-4 text-lg font-bold text-[var(--navy)]">Student record not connected yet</h2>
            <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-[var(--slate)]">
              Ask the school operator to connect this login email to your student record. After that, your routine, courses, homework, and exam notes will appear here.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 xl:grid-cols-5">
          {SCHOOL_DAYS.map((day) => {
            const daySchedules = schedules.filter((item) => item.day_of_week === day)

            return (
              <Card key={day}>
                <CardContent className="p-5">
                  <div className="mb-4 flex items-center gap-2">
                    <CalendarDays className="h-4 w-4 text-[var(--role-student)]" />
                    <h2 className="font-bold text-[var(--navy)]">{DAYS[day]}</h2>
                  </div>

                  {daySchedules.length === 0 ? (
                    <div className="rounded-[10px] border border-dashed border-[var(--line)] bg-[var(--bg-soft)] p-4 text-sm text-[var(--slate)]">
                      No classes scheduled.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {daySchedules.map((block) => (
                        <div key={block.id} className="rounded-[10px] border border-[var(--line)] bg-white p-3" style={{ borderLeft: `4px solid ${block.color || 'var(--role-student)'}` }}>
                          <p className="text-sm font-bold text-[var(--navy)]">{block.title}</p>
                          {block.subject && <p className="mt-0.5 text-xs font-medium text-[var(--slate)]">{block.subject}</p>}
                          <div className="mt-3 space-y-1.5 text-xs font-medium text-[var(--slate-light)]">
                            <p className="flex items-center gap-2"><Clock className="h-3.5 w-3.5" />{formatStudentTime(block.start_time)} - {formatStudentTime(block.end_time)}</p>
                            {block.location && <p className="flex items-center gap-2"><MapPin className="h-3.5 w-3.5" />{block.location}</p>}
                            {block.instructor && <p className="flex items-center gap-2"><UserRound className="h-3.5 w-3.5" />{block.instructor}</p>}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}
