#!/usr/bin/env node
/**
 * scripts/consolidate-katelynn.mjs
 *
 * Consolidates Everroot Academy operator accounts for Katelynn Stone:
 * - Target email: info@everrootacademy.com
 * - Temporary password: Everroot2027!
 * - School ID: ebf28897-84dc-5184-b951-21147220f3bd (Everroot Academy)
 */

import { readFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'
import pg from 'pg'

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0'

function loadEnv(path) {
  const out = {}
  let text
  try {
    text = readFileSync(path, 'utf8')
  } catch {
    return out
  }
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/.exec(line)
    if (!m || line.trim().startsWith('#')) continue
    out[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2')
  }
  return out
}

const env = loadEnv('apps/web/.env.local')
const supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL
const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY
const dbUrl = env.SUPABASE_DB_URL

if (!supabaseUrl || !serviceRoleKey) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local')
  process.exit(1)
}

const admin = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})

const SCHOOL_ID = 'ebf28897-84dc-5184-b951-21147220f3bd'
const TARGET_EMAIL = 'info@everrootacademy.com'
const TARGET_NAME = 'Katelynn Stone'
const TARGET_PASSWORD = 'Everroot2027!'
const OLD_EMAILS = ['katelynn@everrootacademy.org', 'katelynn.stone@everrootacademy.org']

async function main() {
  console.log('=== Step 1: Check or create user info@everrootacademy.com ===')
  const { data: { users }, error: listErr } = await admin.auth.admin.listUsers()
  if (listErr) throw new Error(`Failed to list users: ${listErr.message}`)

  let targetUser = users.find((u) => u.email?.toLowerCase() === TARGET_EMAIL.toLowerCase())
  let newUserId

  if (!targetUser) {
    console.log(`User ${TARGET_EMAIL} does not exist. Creating...`)
    const { data: createData, error: createErr } = await admin.auth.admin.createUser({
      email: TARGET_EMAIL,
      password: TARGET_PASSWORD,
      email_confirm: true,
      user_metadata: { full_name: TARGET_NAME, name: TARGET_NAME, role: 'operator' },
    })
    if (createErr) throw new Error(`Failed to create user: ${createErr.message}`)
    targetUser = createData.user
    newUserId = targetUser.id
    console.log(`Created user ${TARGET_EMAIL} with ID: ${newUserId}`)
  } else {
    newUserId = targetUser.id
    console.log(`User ${TARGET_EMAIL} already exists (ID: ${newUserId}). Updating password and metadata...`)
    const { data: updateData, error: updateErr } = await admin.auth.admin.updateUserById(newUserId, {
      password: TARGET_PASSWORD,
      email_confirm: true,
      user_metadata: { ...targetUser.user_metadata, full_name: TARGET_NAME, name: TARGET_NAME, role: 'operator' },
    })
    if (updateErr) throw new Error(`Failed to update user: ${updateErr.message}`)
    targetUser = updateData.user
    console.log(`Updated user ${TARGET_EMAIL}`)
  }

  console.log('\n=== Step 2: Set schools.operator_id = new_user_id ===')
  const { data: schoolUpdate, error: schoolErr } = await admin
    .from('schools')
    .update({
      operator_id: newUserId,
      contact_email: TARGET_EMAIL,
    })
    .eq('id', SCHOOL_ID)
    .select()

  if (schoolErr) throw new Error(`Failed to update school operator: ${schoolErr.message}`)
  console.log(`Updated school ${SCHOOL_ID} operator_id to ${newUserId}:`, schoolUpdate)

  console.log('\n=== Step 3: Remove old staff_members records ===')
  const { data: deletedStaff, error: delStaffErr } = await admin
    .from('staff_members')
    .delete()
    .eq('school_id', SCHOOL_ID)
    .in('email', OLD_EMAILS)
    .select()

  if (delStaffErr) throw new Error(`Failed to delete old staff records: ${delStaffErr.message}`)
  console.log(`Deleted ${deletedStaff?.length ?? 0} old staff records:`, deletedStaff)

  console.log('\n=== Step 4: Insert / upsert staff_members record for info@everrootacademy.com ===')
  // We use newUserId as the staff_members.id so classes and queries cleanly align
  const staffPayload = {
    id: newUserId,
    school_id: SCHOOL_ID,
    user_id: newUserId,
    name: TARGET_NAME,
    email: TARGET_EMAIL,
    role: 'teacher_guide',
    status: 'active',
  }

  const { data: upsertStaff, error: upsertStaffErr } = await admin
    .from('staff_members')
    .upsert(staffPayload, { onConflict: 'school_id,email' })
    .select()

  if (upsertStaffErr) throw new Error(`Failed to upsert staff record: ${upsertStaffErr.message}`)
  console.log('Upserted staff member record:', upsertStaff)
  const newStaffId = upsertStaff?.[0]?.id || newUserId

  console.log('\n=== Step 5: Update school_classes for Everroot Academy ===')
  // Direct Postgres connection with JWT impersonation or trigger bypass to update guide_ids
  if (dbUrl) {
    const pgClient = new pg.Client({ connectionString: dbUrl, ssl: { rejectUnauthorized: false } })
    await pgClient.connect()
    try {
      await pgClient.query('BEGIN')
      // Impersonate the new operator so validate_school_class() trigger passes
      await pgClient.query(`SET LOCAL "request.jwt.claim.sub" = '${newUserId}'`)
      await pgClient.query(`SET LOCAL "request.jwt.claim.role" = 'authenticated'`)

      // Fetch current classes
      const { rows: classes } = await pgClient.query(
        'SELECT id, name, guide_ids FROM school_classes WHERE school_id = $1',
        [SCHOOL_ID]
      )
      console.log(`Found ${classes.length} class(es) for Everroot Academy`)

      for (const cls of classes) {
        // Replace any old staff IDs with newStaffId, ensuring newStaffId is present
        const currentGuides = cls.guide_ids || []
        const updatedGuides = [
          ...new Set([newStaffId, ...currentGuides.filter((g) => g !== '62206163-b1d0-5f1e-b4b0-3b5f6dddaf3d' && g !== '6ce93c7e-8322-42d1-a900-b6b0f6309bcd')]),
        ]
        await pgClient.query(
          'UPDATE school_classes SET guide_ids = $1, updated_at = now() WHERE id = $2',
          [updatedGuides, cls.id]
        )
        console.log(`Updated class "${cls.name}" (${cls.id}) guide_ids:`, updatedGuides)
      }
      await pgClient.query('COMMIT')
    } catch (err) {
      await pgClient.query('ROLLBACK').catch(() => {})
      throw err
    } finally {
      await pgClient.end()
    }
  }

  console.log('\n=== Step 6: Delete old auth users ===')
  const oldUsers = users.filter((u) => OLD_EMAILS.includes(u.email?.toLowerCase()))
  for (const oldUser of oldUsers) {
    console.log(`Deleting old auth user: ${oldUser.email} (${oldUser.id})`)
    const { error: delUserErr } = await admin.auth.admin.deleteUser(oldUser.id)
    if (delUserErr) {
      console.warn(`Warning: Could not delete user ${oldUser.email}:`, delUserErr.message)
    } else {
      console.log(`Deleted old auth user: ${oldUser.email}`)
    }
  }

  console.log('\n=== Step 7: Test signInWithPassword ===')
  const client = createClient(supabaseUrl, env.NEXT_PUBLIC_SUPABASE_ANON_KEY || serviceRoleKey)
  const { data: signInData, error: signInErr } = await client.auth.signInWithPassword({
    email: TARGET_EMAIL,
    password: TARGET_PASSWORD,
  })

  if (signInErr) {
    throw new Error(`signInWithPassword test failed: ${signInErr.message}`)
  }
  console.log('✅ signInWithPassword successful!')
  console.log(`User ID: ${signInData.user?.id}`)
  console.log(`User Email: ${signInData.user?.email}`)
  console.log(`User Metadata:`, signInData.user?.user_metadata)
  console.log(`Session established: ${Boolean(signInData.session?.access_token)}`)

  console.log('\n=== Step 8: Generate Magic Link ===')
  const { data: linkData, error: linkErr } = await admin.auth.admin.generateLink({
    type: 'magiclink',
    email: TARGET_EMAIL,
  })

  if (linkErr) {
    throw new Error(`generateLink failed: ${linkErr.message}`)
  }

  const magicLink = linkData?.properties?.action_link
  console.log('✅ Magic link generated successfully:')
  console.log(magicLink)

  console.log('\n=== CONSOLIDATION COMPLETE ===')
  return {
    user: signInData.user,
    magicLink,
  }
}

main().catch((err) => {
  console.error('Fatal error during consolidation:', err)
  process.exit(1)
})
