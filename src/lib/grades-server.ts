import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { sortGrades, type SchoolGrade } from '@/lib/grades'

const COLUMNS = 'id,name,sort_order,admission_fee,archived'

export type GradeWithCount = SchoolGrade & { students: number }

// Postgres "undefined table" and PostgREST "table not in schema cache": the admission fees
// migration has not been applied yet.
export const MISSING_TABLE = new Set(['42P01', 'PGRST205'])

const toGrade = (row: Record<string, unknown>): SchoolGrade => ({
  id: row.id as string,
  name: row.name as string,
  sort_order: Number(row.sort_order) || 0,
  admission_fee: row.admission_fee == null ? null : Number(row.admission_fee),
  archived: row.archived === true,
})

/** The school's current grades in display order, each with how many children are in it. */
export async function loadGrades(
  admin: SupabaseClient,
  schoolId: string,
): Promise<{ grades: GradeWithCount[] } | { error: string; status: number }> {
  const { data, error } = await admin
    .from('school_grades')
    .select(COLUMNS)
    .eq('school_id', schoolId)
    .eq('archived', false)
  if (error)
    return MISSING_TABLE.has(error.code ?? '')
      ? { error: 'Grades need the latest database update before they can be used.', status: 503 }
      : { error: 'Grades could not be loaded.', status: 503 }
  const grades = sortGrades((data ?? []).map(toGrade))
  const counts = new Map<string, number>()
  if (grades.length) {
    const { data: kids } = await admin
      .from('students')
      .select('grade_id')
      .eq('school_id', schoolId)
      .in('grade_id', grades.map((g) => g.id))
    for (const k of kids ?? []) counts.set(k.grade_id as string, (counts.get(k.grade_id as string) ?? 0) + 1)
  }
  return { grades: grades.map((g) => ({ ...g, students: counts.get(g.id) ?? 0 })) }
}

export { toGrade, COLUMNS as GRADE_COLUMNS }

/** The grades a family or operator can pick when adding a child. Empty when none are set up. */
export async function loadGradeOptions(admin: SupabaseClient, schoolId: string) {
  const { data, error } = await admin
    .from('school_grades')
    .select('id,name,sort_order,admission_fee')
    .eq('school_id', schoolId)
    .eq('archived', false)
  if (error) return []
  return sortGrades(
    (data ?? []).map((row) => ({
      id: row.id as string,
      name: row.name as string,
      sort_order: Number(row.sort_order) || 0,
      admission_fee: row.admission_fee == null ? null : Number(row.admission_fee),
    })),
  ).map(({ id, name, admission_fee }) => ({ id, name, admission_fee }))
}
