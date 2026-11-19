import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import type {
  ParentCourse,
  ParentModule,
  ParentMaterial,
  ParentQuizQuestion,
  ParentProgress,
} from './parent-courses'

export async function loadParentCourses(
  admin: SupabaseClient,
  schoolId: string,
): Promise<ParentCourse[]> {
  const { data, error } = await admin
    .from('parent_courses')
    .select('*')
    .eq('school_id', schoolId)
    .order('created_at', { ascending: false })
  if (error) return []
  return (data || []) as ParentCourse[]
}

export async function loadParentModules(
  admin: SupabaseClient,
  courseId: string,
): Promise<ParentModule[]> {
  const { data, error } = await admin
    .from('parent_modules')
    .select('*')
    .eq('course_id', courseId)
    .order('sort_order', { ascending: true })
  if (error) return []
  return (data || []) as ParentModule[]
}

export async function loadParentMaterials(
  admin: SupabaseClient,
  moduleId: string,
): Promise<ParentMaterial[]> {
  const { data, error } = await admin
    .from('parent_materials')
    .select('*')
    .eq('module_id', moduleId)
    .order('sort_order', { ascending: true })
  if (error) return []
  return (data || []) as ParentMaterial[]
}

export async function loadQuizQuestions(
  admin: SupabaseClient,
  materialId: string,
): Promise<ParentQuizQuestion[]> {
  const { data, error } = await admin
    .from('parent_quiz_questions')
    .select('*')
    .eq('material_id', materialId)
    .order('sort_order', { ascending: true })
  if (error) return []
  return (data || []) as ParentQuizQuestion[]
}

export async function loadParentProgress(
  admin: SupabaseClient,
  parentEmail: string,
  schoolId: string,
): Promise<ParentProgress[]> {
  const { data, error } = await admin
    .from('parent_progress')
    .select('*')
    .eq('parent_email', parentEmail)
    .eq('school_id', schoolId)
  if (error) return []
  return (data || []) as ParentProgress[]
}

export async function loadPublishedCoursesFull(
  admin: SupabaseClient,
  schoolId: string,
): Promise<Array<ParentCourse & { modules: Array<ParentModule & { materials: ParentMaterial[] }> }>> {
  const { data: courses, error } = await admin
    .from('parent_courses')
    .select('*')
    .eq('school_id', schoolId)
    .eq('status', 'published')
    .order('created_at', { ascending: false })

  if (error || !courses?.length) return []

  const result = await Promise.all(
    (courses as ParentCourse[]).map(async (course) => {
      const modules = await loadParentModules(admin, course.id)
      const modulesWithMaterials = await Promise.all(
        modules.map(async (mod) => ({
          ...mod,
          materials: await loadParentMaterials(admin, mod.id),
        })),
      )
      return { ...course, modules: modulesWithMaterials }
    }),
  )
  return result
}
