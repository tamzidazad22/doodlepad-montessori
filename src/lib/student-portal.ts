import { createAdminClient } from '@/lib/supabase/admin'
import type { Assignment } from '@/lib/assignments'
import { assignmentMatchesGrade } from '@/lib/assignments'
import type { AssignmentSubmission } from '@/lib/assignments'
import type { Course, Quiz, QuizAttempt } from '@/lib/learning'
import { recordMatchesGrade } from '@/lib/learning'

export type StudentProfile = {
  id: string
  school_id: string
  first_name: string
  last_name: string
  grade_level: string | null
  student_email: string | null
  parent_email: string | null
}

export type StudentSchedule = {
  id: string
  title: string
  subject: string | null
  day_of_week: number
  start_time: string
  end_time: string
  location: string | null
  instructor: string | null
  color: string | null
}

export type StudentLesson = {
  id: string
  title: string
  subject: string
  grade_levels: string[] | null
  duration_minutes: number | null
  objectives: string[] | null
  materials: string[] | null
  introduction: string | null
  main_activity: string | null
  assessment: string | null
  homework: string | null
  created_at: string
}

export type StudentGrade = {
  id: string
  student_id: string
  assignment_id: string | null
  assignment_submission_id: string | null
  quiz_id: string | null
  quiz_attempt_id: string | null
  subject: string
  score: number | null
  max_score: number | null
  letter_grade: string | null
  notes: string | null
  graded_at: string | null
}

export type StudentPortalData = {
  student: StudentProfile | null
  schedules: StudentSchedule[]
  lessons: StudentLesson[]
  grades: StudentGrade[]
  assignments: Assignment[]
  submissions: AssignmentSubmission[]
  courses: Course[]
  quizzes: Quiz[]
  quizAttempts: QuizAttempt[]
}

function gradeMatchesStudent(lesson: StudentLesson, student: StudentProfile) {
  if (!lesson.grade_levels || lesson.grade_levels.length === 0 || !student.grade_level) return true
  return lesson.grade_levels.includes(student.grade_level)
}

export async function getStudentPortalData(email?: string | null): Promise<StudentPortalData> {
  if (!email) {
    return { student: null, schedules: [], lessons: [], grades: [], assignments: [], submissions: [], courses: [], quizzes: [], quizAttempts: [] }
  }

  const admin = createAdminClient()
  const normalizedEmail = email.trim().toLowerCase()

  const studentEmailQuery = await admin
    .from('students')
    .select('id, school_id, first_name, last_name, grade_level, student_email, parent_email')
    .or(`student_email.ilike.${normalizedEmail},parent_email.ilike.${normalizedEmail}`)
    .eq('status', 'active')
    .limit(10)

  let matches = studentEmailQuery.data as StudentProfile[] | null

  if (studentEmailQuery.error) {
    const { data: fallbackMatches } = await admin
      .from('students')
      .select('id, school_id, first_name, last_name, grade_level, parent_email')
      .ilike('parent_email', normalizedEmail)
      .eq('status', 'active')
      .limit(10)

    matches = (fallbackMatches || []).map((match) => ({ ...match, student_email: null })) as StudentProfile[]
  }

  const student = (matches || []).find((match) => match.student_email?.toLowerCase() === normalizedEmail) || matches?.[0]

  if (!student?.school_id) {
    return { student: null, schedules: [], lessons: [], grades: [], assignments: [], submissions: [], courses: [], quizzes: [], quizAttempts: [] }
  }

  const [scheduleRes, lessonRes, gradeRes, assignmentRes, submissionRes, courseRes, quizRes, quizAttemptRes] = await Promise.all([
    admin
      .from('schedules')
      .select('id, title, subject, day_of_week, start_time, end_time, location, instructor, color')
      .eq('school_id', student.school_id)
      .order('day_of_week')
      .order('start_time'),
    admin
      .from('lesson_plans')
      .select('id, title, subject, grade_levels, duration_minutes, objectives, materials, introduction, main_activity, assessment, homework, created_at')
      .eq('school_id', student.school_id)
      .order('created_at', { ascending: false }),
    admin
      .from('grades')
      .select('id, student_id, assignment_id, assignment_submission_id, quiz_id, quiz_attempt_id, subject, score, max_score, letter_grade, notes, graded_at')
      .eq('student_id', student.id)
      .order('graded_at', { ascending: false }),
    admin
      .from('assignments')
      .select('*')
      .eq('school_id', student.school_id)
      .eq('status', 'published')
      .order('due_date', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: false }),
    admin
      .from('assignment_submissions')
      .select('*')
      .eq('student_id', student.id)
      .order('submitted_at', { ascending: false }),
    admin
      .from('courses')
      .select('*')
      .eq('school_id', student.school_id)
      .eq('status', 'active')
      .order('created_at', { ascending: false }),
    admin
      .from('quizzes')
      .select('*, courses(title, subject)')
      .eq('school_id', student.school_id)
      .eq('status', 'published')
      .order('due_date', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: false }),
    admin
      .from('quiz_attempts')
      .select('*, quizzes(title,kind,max_score)')
      .eq('student_id', student.id)
      .order('submitted_at', { ascending: false }),
  ])

  const lessons = ((lessonRes.data || []) as StudentLesson[]).filter((lesson) => gradeMatchesStudent(lesson, student))
  const assignments = assignmentRes.error
    ? []
    : ((assignmentRes.data || []) as Assignment[]).filter((assignment) => assignmentMatchesGrade(assignment, student.grade_level))
  const courses = courseRes.error
    ? []
    : ((courseRes.data || []) as Course[]).filter((course) => recordMatchesGrade(course, student.grade_level))
  const quizzes = quizRes.error
    ? []
    : ((quizRes.data || []) as Quiz[]).filter((quiz) => recordMatchesGrade(quiz, student.grade_level))

  return {
    student,
    schedules: (scheduleRes.data || []) as StudentSchedule[],
    lessons,
    grades: (gradeRes.data || []) as StudentGrade[],
    assignments,
    submissions: submissionRes.error ? [] : (submissionRes.data || []) as AssignmentSubmission[],
    courses,
    quizzes,
    quizAttempts: quizAttemptRes.error ? [] : (quizAttemptRes.data || []) as QuizAttempt[],
  }
}

export function formatStudentTime(time: string) {
  if (!time) return ''
  const [rawHour, minute] = time.split(':')
  const hour = Number(rawHour)
  return `${hour % 12 || 12}:${minute} ${hour >= 12 ? 'PM' : 'AM'}`
}

export function groupLessonsBySubject(lessons: StudentLesson[]) {
  return lessons.reduce<Record<string, StudentLesson[]>>((groups, lesson) => {
    const subject = lesson.subject || 'General'
    groups[subject] = groups[subject] || []
    groups[subject].push(lesson)
    return groups
  }, {})
}
