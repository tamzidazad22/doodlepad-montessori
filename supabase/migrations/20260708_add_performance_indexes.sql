CREATE INDEX IF NOT EXISTS schools_operator_id_idx
ON schools (operator_id);

CREATE INDEX IF NOT EXISTS students_school_status_created_idx
ON students (school_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS students_school_last_name_idx
ON students (school_id, last_name, first_name);

CREATE INDEX IF NOT EXISTS students_parent_email_lower_idx
ON students (lower(parent_email))
WHERE parent_email IS NOT NULL;

CREATE INDEX IF NOT EXISTS students_student_email_lower_idx
ON students (lower(student_email))
WHERE student_email IS NOT NULL;

CREATE INDEX IF NOT EXISTS attendance_school_date_idx
ON attendance (school_id, date DESC);

CREATE INDEX IF NOT EXISTS attendance_student_date_idx
ON attendance (student_id, date DESC);

CREATE INDEX IF NOT EXISTS lesson_plans_school_created_idx
ON lesson_plans (school_id, created_at DESC);

CREATE INDEX IF NOT EXISTS schedules_school_day_time_idx
ON schedules (school_id, day_of_week, start_time);

CREATE INDEX IF NOT EXISTS announcements_school_pinned_created_idx
ON announcements (school_id, is_pinned DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS announcements_school_audience_created_idx
ON announcements (school_id, audience, created_at DESC);

CREATE INDEX IF NOT EXISTS invoices_school_status_due_idx
ON invoices (school_id, status, due_date ASC NULLS LAST, created_at DESC);

CREATE INDEX IF NOT EXISTS invoices_student_status_due_idx
ON invoices (student_id, status, due_date ASC NULLS LAST)
WHERE student_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS invoices_parent_email_lower_idx
ON invoices (lower(parent_email), status, due_date ASC NULLS LAST);

CREATE INDEX IF NOT EXISTS assignments_school_status_due_idx
ON assignments (school_id, status, due_date ASC NULLS LAST, created_at DESC);

CREATE INDEX IF NOT EXISTS assignment_submissions_school_status_idx
ON assignment_submissions (school_id, status, submitted_at DESC);

CREATE INDEX IF NOT EXISTS assignment_submissions_student_submitted_idx
ON assignment_submissions (student_id, submitted_at DESC);

CREATE INDEX IF NOT EXISTS staff_members_school_status_idx
ON staff_members (school_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS staff_members_email_lower_idx
ON staff_members (lower(email));

CREATE INDEX IF NOT EXISTS courses_school_status_created_idx
ON courses (school_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS quizzes_school_status_due_idx
ON quizzes (school_id, status, due_date ASC NULLS LAST, created_at DESC);

CREATE INDEX IF NOT EXISTS quiz_attempts_school_status_idx
ON quiz_attempts (school_id, status, submitted_at DESC);

CREATE INDEX IF NOT EXISTS quiz_attempts_student_submitted_idx
ON quiz_attempts (student_id, submitted_at DESC);

CREATE INDEX IF NOT EXISTS forms_school_status_created_idx
ON forms (school_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS form_responses_school_parent_idx
ON form_responses (school_id, lower(parent_email), submitted_at DESC);
