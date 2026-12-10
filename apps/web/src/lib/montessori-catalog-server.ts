import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { getAmiSeedCatalog } from '@/lib/montessori-catalog-data'

export type AmiCatalogLevel = 'primary' | 'lower_elementary' | 'all'

export interface AmiCatalogSeedResult {
  added: number
  skipped: number
}

function catalogKey(area: string, subArea: string, activityName: string): string {
  return [area, subArea, activityName]
    .map((value) => value.trim().toLocaleLowerCase('en-US'))
    .join('::')
}

export async function seedAmiCatalogForSchool(
  adminClient: SupabaseClient,
  schoolId: string,
  level: AmiCatalogLevel = 'all',
): Promise<AmiCatalogSeedResult> {
  const normalizedSchoolId = schoolId.trim()
  if (!normalizedSchoolId) {
    throw new Error('A school ID is required to seed the AMI catalog.')
  }

  const { data: existingRows, error: existingError } = await adminClient
    .from('montessori_catalog')
    .select('area, sub_area, activity_name')
    .eq('school_id', normalizedSchoolId)

  if (existingError) {
    throw new Error(`Failed to check the existing Montessori catalog: ${existingError.message}`)
  }

  const existingKeys = new Set(
    (existingRows ?? []).map((row) =>
      catalogKey(String(row.area ?? ''), String(row.sub_area ?? ''), String(row.activity_name ?? '')),
    ),
  )
  const requestedItems = getAmiSeedCatalog(level)
  const itemsToInsert = requestedItems.filter((item) => {
    const key = catalogKey(item.area, item.sub_area, item.activity_name)
    if (existingKeys.has(key)) return false
    existingKeys.add(key)
    return true
  })

  if (itemsToInsert.length === 0) {
    return { added: 0, skipped: requestedItems.length }
  }

  const timestamp = new Date().toISOString()
  const rows = itemsToInsert.map((item) => ({
    school_id: normalizedSchoolId,
    area: item.area,
    sub_area: item.sub_area,
    activity_name: item.activity_name,
    description: item.description,
    age_range: item.age_range,
    created_at: timestamp,
    updated_at: timestamp,
  }))

  const { error: insertError } = await adminClient.from('montessori_catalog').insert(rows)
  if (insertError) {
    throw new Error(`Failed to seed the Montessori catalog: ${insertError.message}`)
  }

  return {
    added: rows.length,
    skipped: requestedItems.length - rows.length,
  }
}
