import { createClient } from '@supabase/supabase-js'
import pg from 'pg'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
const dbUrl = process.env.SUPABASE_DB_URL

if (!supabaseUrl || !serviceKey) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY')
  process.exit(1)
}

const supabase = createClient(supabaseUrl, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})

async function run() {
  console.log('--- Fetching schools prior to backfill ---')
  const { data: initialSchools, error: fetchErr } = await supabase
    .from('schools')
    .select('id, name, module_visibility')

  if (fetchErr) {
    console.error('Fetch error:', fetchErr)
    process.exit(1)
  }

  console.log(`Found ${initialSchools.length} schools:`)
  for (const s of initialSchools) {
    console.log(`  - [${s.id}] ${s.name}: school_model=${s.module_visibility?.school_model ?? 'null'}`)
  }

  // Execute update using @supabase/supabase-js
  console.log('\n--- Executing update via @supabase/supabase-js ---')
  const targetModels = ['microschool', 'childcare', 'elementary']
  for (const s of initialSchools) {
    if (!s.module_visibility) continue
    const model = s.module_visibility.school_model
    if (model !== undefined && model !== null && !targetModels.includes(model)) {
      console.log(`Skipping school [${s.name}] with model: ${model}`)
      continue
    }

    const updatedVisibility = {
      portfolios: true,
      curriculum: true,
      gradebook: true,
      daily_care: true,
      health_safety: true,
      attendance: true,
      scheduling: true,
      billing: true,
      vouchers_esa: true,
      feed: true,
      communication: true,
      forms: true,
      school_model: model || 'microschool',
      onboarding_completed_at: s.module_visibility.onboarding_completed_at ?? null,
    }

    const { error: updateErr } = await supabase
      .from('schools')
      .update({ module_visibility: updatedVisibility })
      .eq('id', s.id)

    if (updateErr) {
      console.error(`Error updating school [${s.name}]:`, updateErr)
    } else {
      console.log(`Updated [${s.name}] via supabase-js`)
    }
  }

  // Also execute SQL migration directly on the database to ensure migration SQL consistency
  if (dbUrl) {
    console.log('\n--- Executing SQL migration on database via pg ---')
    const { Client } = pg
    const client = new Client({ connectionString: dbUrl, ssl: { rejectUnauthorized: false } })
    await client.connect()
    const sql = `
      UPDATE schools
      SET module_visibility = jsonb_build_object(
        'portfolios', true,
        'curriculum', true,
        'gradebook', true,
        'daily_care', true,
        'health_safety', true,
        'attendance', true,
        'scheduling', true,
        'billing', true,
        'vouchers_esa', true,
        'feed', true,
        'communication', true,
        'forms', true,
        'school_model', COALESCE(module_visibility->>'school_model', 'microschool'),
        'onboarding_completed_at', module_visibility->>'onboarding_completed_at'
      )
      WHERE module_visibility IS NOT NULL
        AND (module_visibility->>'school_model' IS NULL OR module_visibility->>'school_model' IN ('microschool', 'childcare', 'elementary'));
    `
    const res = await client.query(sql)
    console.log(`SQL migration executed successfully, rows affected: ${res.rowCount}`)
    await client.end()
  }

  // Verification step
  console.log('\n--- Verifying updated state for all schools ---')
  const { data: updatedSchools, error: verifyErr } = await supabase
    .from('schools')
    .select('id, name, module_visibility')

  if (verifyErr) {
    console.error('Verification error:', verifyErr)
    process.exit(1)
  }

  for (const s of updatedSchools) {
    console.log(`\nSchool: ${s.name} (${s.id})`)
    console.log('module_visibility:', JSON.stringify(s.module_visibility, null, 2))
  }
}

run().catch((err) => {
  console.error('Fatal error:', err)
  process.exit(1)
})
