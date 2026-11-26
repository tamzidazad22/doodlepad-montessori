-- Parent courses & education tables
CREATE TABLE IF NOT EXISTS parent_courses (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  school_id UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  montessori_topics TEXT[] DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published', 'archived')),
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS parent_modules (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  course_id UUID NOT NULL REFERENCES parent_courses(id) ON DELETE CASCADE,
  school_id UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS parent_materials (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  module_id UUID NOT NULL REFERENCES parent_modules(id) ON DELETE CASCADE,
  school_id UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('article', 'video', 'quiz')),
  title TEXT NOT NULL,
  content TEXT,
  video_url TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS parent_quiz_questions (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  material_id UUID NOT NULL REFERENCES parent_materials(id) ON DELETE CASCADE,
  question TEXT NOT NULL,
  options TEXT[] NOT NULL DEFAULT '{}',
  correct_index INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS parent_progress (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  parent_email TEXT NOT NULL,
  module_id UUID NOT NULL REFERENCES parent_modules(id) ON DELETE CASCADE,
  school_id UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  completed_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT parent_progress_email_module_unique UNIQUE (parent_email, module_id)
);

-- Enable RLS
ALTER TABLE parent_courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE parent_modules ENABLE ROW LEVEL SECURITY;
ALTER TABLE parent_materials ENABLE ROW LEVEL SECURITY;
ALTER TABLE parent_quiz_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE parent_progress ENABLE ROW LEVEL SECURITY;

-- Indexes
CREATE INDEX IF NOT EXISTS idx_parent_courses_school ON parent_courses(school_id, status);
CREATE INDEX IF NOT EXISTS idx_parent_modules_course ON parent_modules(course_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_parent_materials_module ON parent_materials(module_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_parent_quiz_questions_material ON parent_quiz_questions(material_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_parent_progress_parent ON parent_progress(parent_email, school_id);
