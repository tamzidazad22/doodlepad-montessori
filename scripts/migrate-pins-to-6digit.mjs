import { readFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'

function loadEnv(path) {
  const out = {}
  let text
  try {
    text = readFileSync(path, 'utf8')
  } catch {
    return out
  }
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const idx = trimmed.indexOf('=')
    if (idx === -1) continue
    const k = trimmed.slice(0, idx).trim()
    let v = trimmed.slice(idx + 1).trim()
    if (v.startsWith('"') && v.endsWith('"')) v = v.slice(1, -1)
    else if (v.startsWith("'") && v.endsWith("'")) v = v.slice(1, -1)
    out[k] = v
  }
  return out
}

const env = { ...loadEnv('apps/web/.env.local'), ...process.env }
const supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL
const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY

if (!supabaseUrl || !serviceKey) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY')
  process.exit(1)
}

const admin = createClient(supabaseUrl, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})

export const KNOWN_SCHOOL_PREFIXES = {
  'ebf28897-84dc-5184-b951-21147220f3bd': '21', // Everroot Academy
  'dbe2b722-28d9-4591-b948-93badc967287': '10', // Sage Montessori Test
  'd8457f50-a9c3-5e6c-ac1d-dbb0ae68b838': '12', // Giving Gardens
  '654815ad-1788-5370-8bfd-51bec5214b83': '14', // Sunflower Microschool
  '7128131a-5a4a-422a-b07f-0aca6b7b92fe': '16', // Test Childcare
}

export function hashString(input) {
  let hash = 0x811c9dc5
  const str = String(input ?? '')
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  return hash >>> 0
}

export function getSchoolNumericCode(schoolId) {
  if (schoolId && KNOWN_SCHOOL_PREFIXES[schoolId]) {
    return KNOWN_SCHOOL_PREFIXES[schoolId]
  }
  if (schoolId) {
    return String(10 + (hashString(schoolId) % 90))
  }
  return '21'
}

export function studentSecretToPassword(secret) {
  const trimmed = secret.trim()
  return /^\d{4,6}$/.test(trimmed) ? `pin:${trimmed}` : trimmed
}

async function run() {
  console.log('=== Migrating Student PINs to 6-Digit School Prefix ===\n')

  const { data: accounts, error: accErr } = await admin
    .from('student_accounts')
    .select('student_id, user_id, school_id, username, pin')

  if (accErr) {
    console.error('Error fetching student_accounts:', accErr)
    process.exit(1)
  }

  const { data: students } = await admin
    .from('students')
    .select('id, first_name, last_name, school_id')

  const studentMap = new Map((students || []).map((s) => [s.id, s]))

  console.log(`Found ${accounts.length} student account records.`)

  let updatedCount = 0
  let skippedCount = 0

  for (const acc of accounts) {
    const s = studentMap.get(acc.student_id)
    const studentName = s ? `${s.first_name ?? ''} ${s.last_name ?? ''}`.trim() : acc.username
    const currentPin = (acc.pin || '').trim()

    // If pin is already 6 digits, skip or log
    if (/^\d{6}$/.test(currentPin)) {
      console.log(`[ALREADY 6-DIGIT] ${studentName} (${acc.username}): pin=${currentPin}, school=${acc.school_id}`)
      skippedCount++
      continue
    }

    if (!/^\d{4}$/.test(currentPin)) {
      console.log(`[NON-4-DIGIT PIN] ${studentName} (${acc.username}): pin=${currentPin}, skipping`)
      skippedCount++
      continue
    }

    const schoolPrefix = getSchoolNumericCode(acc.school_id)
    const new6DigitPin = `${schoolPrefix}${currentPin}`
    const newPassword = studentSecretToPassword(new6DigitPin)

    console.log(`[MIGRATING] ${studentName} (${acc.username}): ${currentPin} -> ${new6DigitPin} (schoolPrefix=${schoolPrefix}, schoolId=${acc.school_id})`)

    // 1. Update student_accounts.pin
    const { error: updateDbErr } = await admin
      .from('student_accounts')
      .update({ pin: new6DigitPin })
      .eq('student_id', acc.student_id)

    if (updateDbErr) {
      console.error(`  ERROR updating student_accounts for ${acc.student_id}:`, updateDbErr)
      continue
    }

    // 2. Update Supabase Auth user password
    if (acc.user_id) {
      const { error: authErr } = await admin.auth.admin.updateUserById(acc.user_id, {
        password: newPassword,
      })
      if (authErr) {
        console.error(`  ERROR updating auth password for user_id ${acc.user_id}:`, authErr)
        continue
      }
    }

    updatedCount++
  }

  console.log(`\nMigration completed: ${updatedCount} updated, ${skippedCount} skipped.`)

  // Verification step
  console.log('\n=== Verification Summary ===')
  const { data: verifyAccounts } = await admin
    .from('student_accounts')
    .select('student_id, username, pin, school_id')

  for (const acc of verifyAccounts || []) {
    const s = studentMap.get(acc.student_id)
    const studentName = s ? `${s.first_name ?? ''} ${s.last_name ?? ''}`.trim() : acc.username
    console.log(`- ${studentName.padEnd(20)} | username: ${acc.username.padEnd(15)} | pin: ${acc.pin} | school: ${acc.school_id}`)
  }
}

run().catch((err) => {
  console.error('Fatal migration error:', err)
  process.exit(1)
})
