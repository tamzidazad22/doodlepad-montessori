ALTER TABLE students
ADD COLUMN IF NOT EXISTS student_email TEXT;

CREATE INDEX IF NOT EXISTS students_student_email_idx
ON students (lower(student_email))
WHERE student_email IS NOT NULL;
