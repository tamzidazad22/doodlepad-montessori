-- Doodlepad Database Schema
-- Run this in your Supabase SQL editor

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Schools table
CREATE TABLE IF NOT EXISTS schools (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  name TEXT NOT NULL,
  operator_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  philosophy TEXT DEFAULT 'classical',
  grade_levels TEXT[] DEFAULT '{}',
  module_visibility JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Students table
CREATE TABLE IF NOT EXISTS students (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  school_id UUID REFERENCES schools(id) ON DELETE CASCADE,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  date_of_birth DATE,
  grade_level TEXT,
  student_email TEXT,
  parent_name TEXT,
  parent_email TEXT,
  parent_phone TEXT,
  enrollment_date DATE DEFAULT CURRENT_DATE,
  status TEXT DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Attendance table
CREATE TABLE IF NOT EXISTS attendance (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  student_id UUID REFERENCES students(id) ON DELETE CASCADE,
  school_id UUID REFERENCES schools(id) ON DELETE CASCADE,
  date DATE NOT NULL DEFAULT CURRENT_DATE,
  status TEXT CHECK (status IS NULL OR status IN ('present', 'absent', 'late', 'excused')),
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(student_id, date)
);

-- Lesson plans table
CREATE TABLE IF NOT EXISTS lesson_plans (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  school_id UUID REFERENCES schools(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  subject TEXT NOT NULL,
  grade_levels TEXT[],
  duration_minutes INTEGER DEFAULT 45,
  objectives TEXT[],
  materials TEXT[],
  introduction TEXT,
  main_activity TEXT,
  differentiation JSONB DEFAULT '{}',
  assessment TEXT,
  homework TEXT,
  notes TEXT,
  ai_generated BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Schedules table
CREATE TABLE IF NOT EXISTS schedules (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  school_id UUID REFERENCES schools(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  subject TEXT,
  day_of_week INTEGER CHECK (day_of_week BETWEEN 0 AND 6),
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  location TEXT,
  instructor TEXT,
  color TEXT DEFAULT '#10B981',
  recurrence TEXT DEFAULT 'weekly' CHECK (recurrence IN ('once', 'daily', 'weekly')),
  start_date DATE DEFAULT CURRENT_DATE,
  end_date DATE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Announcements table
CREATE TABLE IF NOT EXISTS announcements (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  school_id UUID REFERENCES schools(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  audience TEXT DEFAULT 'all' CHECK (audience IN ('all', 'parents', 'students')),
  is_pinned BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Invoices table
CREATE TABLE IF NOT EXISTS invoices (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  school_id UUID REFERENCES schools(id) ON DELETE CASCADE,
  student_id UUID REFERENCES students(id) ON DELETE SET NULL,
  parent_email TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  amount NUMERIC(10,2) NOT NULL DEFAULT 0,
  currency TEXT DEFAULT 'USD',
  due_date DATE,
  status TEXT DEFAULT 'sent' CHECK (status IN ('draft', 'sent', 'paid', 'void')),
  sent_at TIMESTAMPTZ DEFAULT NOW(),
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Assignments table
CREATE TABLE IF NOT EXISTS assignments (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  school_id UUID REFERENCES schools(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  subject TEXT NOT NULL,
  instructions TEXT NOT NULL,
  grade_levels TEXT[] DEFAULT '{}',
  due_date DATE,
  status TEXT DEFAULT 'published' CHECK (status IN ('draft', 'published', 'archived')),
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Courses table
CREATE TABLE IF NOT EXISTS courses (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  school_id UUID REFERENCES schools(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  subject TEXT NOT NULL,
  description TEXT,
  grade_levels TEXT[] DEFAULT '{}',
  instructor TEXT,
  status TEXT DEFAULT 'active' CHECK (status IN ('active', 'draft', 'archived')),
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Exams and quizzes table
CREATE TABLE IF NOT EXISTS quizzes (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  school_id UUID REFERENCES schools(id) ON DELETE CASCADE,
  course_id UUID REFERENCES courses(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  kind TEXT DEFAULT 'quiz' CHECK (kind IN ('quiz', 'exam')),
  description TEXT,
  instructions TEXT,
  questions JSONB DEFAULT '[]',
  grade_levels TEXT[] DEFAULT '{}',
  due_date DATE,
  max_score NUMERIC(5,2) DEFAULT 100,
  status TEXT DEFAULT 'published' CHECK (status IN ('draft', 'published', 'archived')),
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Assignment submissions table
CREATE TABLE IF NOT EXISTS assignment_submissions (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  assignment_id UUID REFERENCES assignments(id) ON DELETE CASCADE,
  student_id UUID REFERENCES students(id) ON DELETE CASCADE,
  school_id UUID REFERENCES schools(id) ON DELETE CASCADE,
  response TEXT NOT NULL,
  status TEXT DEFAULT 'submitted' CHECK (status IN ('submitted', 'reviewed', 'returned')),
  feedback TEXT,
  submitted_at TIMESTAMPTZ DEFAULT NOW(),
  reviewed_at TIMESTAMPTZ,
  reviewed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  UNIQUE(assignment_id, student_id)
);

-- Staff members table
CREATE TABLE IF NOT EXISTS staff_members (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  school_id UUID REFERENCES schools(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  name TEXT,
  email TEXT NOT NULL,
  role TEXT DEFAULT 'teacher_guide' CHECK (role IN ('teacher_guide')),
  status TEXT DEFAULT 'invited' CHECK (status IN ('invited', 'active', 'inactive')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(school_id, email)
);

-- Forms table
CREATE TABLE IF NOT EXISTS forms (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  school_id UUID REFERENCES schools(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  fields JSONB DEFAULT '[]',
  audience TEXT DEFAULT 'parents' CHECK (audience IN ('parents', 'all')),
  status TEXT DEFAULT 'published' CHECK (status IN ('draft', 'published', 'archived')),
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Form responses table
CREATE TABLE IF NOT EXISTS form_responses (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  form_id UUID REFERENCES forms(id) ON DELETE CASCADE,
  school_id UUID REFERENCES schools(id) ON DELETE CASCADE,
  student_id UUID REFERENCES students(id) ON DELETE SET NULL,
  parent_email TEXT NOT NULL,
  answers JSONB DEFAULT '{}',
  submitted_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(form_id, parent_email)
);

-- Grades table
CREATE TABLE IF NOT EXISTS grades (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  student_id UUID REFERENCES students(id) ON DELETE CASCADE,
  lesson_plan_id UUID REFERENCES lesson_plans(id) ON DELETE SET NULL,
  assignment_id UUID REFERENCES assignments(id) ON DELETE SET NULL,
  assignment_submission_id UUID REFERENCES assignment_submissions(id) ON DELETE SET NULL UNIQUE,
  quiz_id UUID REFERENCES quizzes(id) ON DELETE SET NULL,
  quiz_attempt_id UUID UNIQUE,
  subject TEXT NOT NULL,
  score NUMERIC(5,2),
  max_score NUMERIC(5,2) DEFAULT 100,
  letter_grade TEXT,
  notes TEXT,
  graded_at DATE DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Quiz attempts table
CREATE TABLE IF NOT EXISTS quiz_attempts (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  quiz_id UUID REFERENCES quizzes(id) ON DELETE CASCADE,
  student_id UUID REFERENCES students(id) ON DELETE CASCADE,
  school_id UUID REFERENCES schools(id) ON DELETE CASCADE,
  answers JSONB DEFAULT '{}',
  status TEXT DEFAULT 'submitted' CHECK (status IN ('submitted', 'reviewed', 'returned')),
  score NUMERIC(5,2),
  max_score NUMERIC(5,2) DEFAULT 100,
  feedback TEXT,
  submitted_at TIMESTAMPTZ DEFAULT NOW(),
  reviewed_at TIMESTAMPTZ,
  reviewed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  UNIQUE(quiz_id, student_id)
);

-- Row Level Security policies
ALTER TABLE schools ENABLE ROW LEVEL SECURITY;
ALTER TABLE students ENABLE ROW LEVEL SECURITY;
ALTER TABLE attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE lesson_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE quizzes ENABLE ROW LEVEL SECURITY;
ALTER TABLE assignment_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE quiz_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE staff_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE grades ENABLE ROW LEVEL SECURITY;
ALTER TABLE forms ENABLE ROW LEVEL SECURITY;
ALTER TABLE form_responses ENABLE ROW LEVEL SECURITY;

-- Schools policies
CREATE POLICY "Operators manage own schools" ON schools
  FOR ALL USING (operator_id = auth.uid());

-- Students policies
CREATE POLICY "Operators manage students" ON students
  FOR ALL USING (
    school_id IN (SELECT id FROM schools WHERE operator_id = auth.uid())
  );

-- Attendance policies
CREATE POLICY "Operators manage attendance" ON attendance
  FOR ALL USING (
    school_id IN (SELECT id FROM schools WHERE operator_id = auth.uid())
  );

-- Lesson plans policies
CREATE POLICY "Operators manage lesson plans" ON lesson_plans
  FOR ALL USING (
    school_id IN (SELECT id FROM schools WHERE operator_id = auth.uid())
  );

-- Schedules policies
CREATE POLICY "Operators manage schedules" ON schedules
  FOR ALL USING (
    school_id IN (SELECT id FROM schools WHERE operator_id = auth.uid())
  );

-- Announcements policies
CREATE POLICY "Operators manage announcements" ON announcements
  FOR ALL USING (
    school_id IN (SELECT id FROM schools WHERE operator_id = auth.uid())
  );

-- Invoice policies
CREATE POLICY "Operators manage invoices" ON invoices
  FOR ALL USING (
    school_id IN (SELECT id FROM schools WHERE operator_id = auth.uid())
  );

-- Assignments policies
CREATE POLICY "Operators manage assignments" ON assignments
  FOR ALL USING (
    school_id IN (SELECT id FROM schools WHERE operator_id = auth.uid())
  );

-- Course policies
CREATE POLICY "Operators manage courses" ON courses
  FOR ALL USING (
    school_id IN (SELECT id FROM schools WHERE operator_id = auth.uid())
  );

-- Quiz policies
CREATE POLICY "Operators manage quizzes" ON quizzes
  FOR ALL USING (
    school_id IN (SELECT id FROM schools WHERE operator_id = auth.uid())
  );

-- Assignment submission policies
CREATE POLICY "Operators manage assignment submissions" ON assignment_submissions
  FOR ALL USING (
    school_id IN (SELECT id FROM schools WHERE operator_id = auth.uid())
  );

-- Quiz attempt policies
CREATE POLICY "Operators manage quiz attempts" ON quiz_attempts
  FOR ALL USING (
    school_id IN (SELECT id FROM schools WHERE operator_id = auth.uid())
  );

-- Staff policies
CREATE POLICY "Operators manage staff" ON staff_members
  FOR ALL USING (
    school_id IN (SELECT id FROM schools WHERE operator_id = auth.uid())
  );

-- Forms policies
CREATE POLICY "Operators manage forms" ON forms
  FOR ALL USING (
    school_id IN (SELECT id FROM schools WHERE operator_id = auth.uid())
  );

-- Form response policies
CREATE POLICY "Operators manage form responses" ON form_responses
  FOR ALL USING (
    school_id IN (SELECT id FROM schools WHERE operator_id = auth.uid())
  );

-- Grades policies
CREATE POLICY "Operators manage grades" ON grades
  FOR ALL USING (
    student_id IN (
      SELECT s.id FROM students s
      JOIN schools sc ON s.school_id = sc.id
      WHERE sc.operator_id = auth.uid()
    )
  );

-- Performance indexes
CREATE INDEX IF NOT EXISTS schools_operator_id_idx ON schools (operator_id);
CREATE INDEX IF NOT EXISTS students_school_status_created_idx ON students (school_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS students_school_last_name_idx ON students (school_id, last_name, first_name);
CREATE INDEX IF NOT EXISTS students_parent_email_lower_idx ON students (lower(parent_email)) WHERE parent_email IS NOT NULL;
CREATE INDEX IF NOT EXISTS students_student_email_lower_idx ON students (lower(student_email)) WHERE student_email IS NOT NULL;
CREATE INDEX IF NOT EXISTS attendance_school_date_idx ON attendance (school_id, date DESC);
CREATE INDEX IF NOT EXISTS attendance_student_date_idx ON attendance (student_id, date DESC);
CREATE INDEX IF NOT EXISTS lesson_plans_school_created_idx ON lesson_plans (school_id, created_at DESC);
CREATE INDEX IF NOT EXISTS schedules_school_day_time_idx ON schedules (school_id, day_of_week, start_time);
CREATE INDEX IF NOT EXISTS announcements_school_pinned_created_idx ON announcements (school_id, is_pinned DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS announcements_school_audience_created_idx ON announcements (school_id, audience, created_at DESC);
CREATE INDEX IF NOT EXISTS invoices_school_status_due_idx ON invoices (school_id, status, due_date ASC NULLS LAST, created_at DESC);
CREATE INDEX IF NOT EXISTS invoices_student_status_due_idx ON invoices (student_id, status, due_date ASC NULLS LAST) WHERE student_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS invoices_parent_email_lower_idx ON invoices (lower(parent_email), status, due_date ASC NULLS LAST);
CREATE INDEX IF NOT EXISTS assignments_school_status_due_idx ON assignments (school_id, status, due_date ASC NULLS LAST, created_at DESC);
CREATE INDEX IF NOT EXISTS assignment_submissions_school_status_idx ON assignment_submissions (school_id, status, submitted_at DESC);
CREATE INDEX IF NOT EXISTS assignment_submissions_student_submitted_idx ON assignment_submissions (student_id, submitted_at DESC);
CREATE INDEX IF NOT EXISTS staff_members_school_status_idx ON staff_members (school_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS staff_members_email_lower_idx ON staff_members (lower(email));
CREATE INDEX IF NOT EXISTS courses_school_status_created_idx ON courses (school_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS quizzes_school_status_due_idx ON quizzes (school_id, status, due_date ASC NULLS LAST, created_at DESC);
CREATE INDEX IF NOT EXISTS quiz_attempts_school_status_idx ON quiz_attempts (school_id, status, submitted_at DESC);
CREATE INDEX IF NOT EXISTS quiz_attempts_student_submitted_idx ON quiz_attempts (student_id, submitted_at DESC);
CREATE INDEX IF NOT EXISTS forms_school_status_created_idx ON forms (school_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS form_responses_school_parent_idx ON form_responses (school_id, lower(parent_email), submitted_at DESC);
