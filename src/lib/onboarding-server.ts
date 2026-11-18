import 'server-only'
import { createAdminClient } from '@/lib/supabase/admin'
import { setupProgress, type SetupData } from './onboarding'
export async function loadSetup(operatorId: string) {
  const db = createAdminClient()
  const { data: school, error } = await db
    .from('schools')
    .select('id,name,time_zone,setup_class_count,module_visibility')
    .eq('operator_id', operatorId)
    .maybeSingle()
  if (error) throw new Error('Setup progress could not be loaded.')
  const empty: SetupData = {
    school: null,
    families: [],
    students: [],
    teachers: [],
    plans: [],
    classes: [],
    activities: [],
    sessions: [],
  }
  if (!school) return { school: null, progress: setupProgress(empty), guidedProgress: setupProgress(empty, { guided: true }) }
  const specs = [
    ['families', 'id,status'],
    ['students', 'id,status,family_id'],
    ['staff_members', 'id,status,user_id,role'],
    ['curriculum_plans', 'id,units'],
    ['school_classes', 'id,name,archived,grouping,student_ids,guide_ids,assignments'],
    ['learning_activities', 'id,archived,plan_id,unit_index,unit_title'],
    ['learning_sessions', 'class_id,activity_id,status,student_ids,guide_ids'],
  ] as const
  const results = await Promise.all(
    specs.map(([table, fields]) => db.from(table).select(fields).eq('school_id', school.id)),
  )
  if (results.some((r) => r.error)) throw new Error('Setup progress could not be loaded.')
  const [families, students, teachers, plans, classes, activities, sessions] = results.map(
    (r) => r.data || [],
  )
  const setupData = { school, families, students, teachers, plans, classes, activities, sessions } as unknown as SetupData
  return { school, progress: setupProgress(setupData), guidedProgress: setupProgress(setupData, { guided: true }) }
}
