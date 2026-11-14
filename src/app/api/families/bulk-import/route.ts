import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireOperatorSchool } from '@/lib/auth/operator'
import { cleanEmail } from '@/lib/families'
import { parseFamilyRosterCsv, type GroupedFamilyImport } from '@/lib/family-import'
import { draftFirstInvoice } from '@/lib/recurring-billing-server'

export async function POST(req: NextRequest) {
  const access = await requireOperatorSchool()
  if ('error' in access) return NextResponse.json({ error: access.error }, { status: access.status })

  let body: { csvText?: unknown; families?: unknown }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 })
  }

  let familiesToImport: GroupedFamilyImport[] = []
  let parseErrors: string[] = []

  if (typeof body.csvText === 'string') {
    const parsed = parseFamilyRosterCsv(body.csvText)
    if (parsed.errors.length > 0 && parsed.families.length === 0) {
      return NextResponse.json({ error: parsed.errors[0] || 'Invalid CSV data', errors: parsed.errors }, { status: 400 })
    }
    familiesToImport = parsed.families
    parseErrors = parsed.errors
  } else if (Array.isArray(body.families)) {
    familiesToImport = body.families as GroupedFamilyImport[]
  } else {
    return NextResponse.json({ error: 'Please provide csvText or a list of families.' }, { status: 400 })
  }

  if (familiesToImport.length === 0) {
    return NextResponse.json({ error: 'No valid families or students found to import.' }, { status: 400 })
  }

  const admin = createAdminClient()

  // Fetch grades to map grade_level string to grade_id if available
  const { data: gradeRows } = await admin
    .from('school_grades')
    .select('id, name')
    .eq('school_id', access.schoolId)
    .eq('archived', false)

  const gradeMap = new Map<string, string>()
  for (const g of gradeRows ?? []) {
    gradeMap.set(g.name.toLowerCase().trim(), g.id)
  }

  let importedFamilies = 0
  let importedStudents = 0
  const importWarnings: string[] = [...parseErrors]

  for (const item of familiesToImport) {
    const parentEmail = cleanEmail(item.parent_email)
    if (!parentEmail || !parentEmail.includes('@')) {
      importWarnings.push(`Skipped family with invalid email: ${item.parent_email}`)
      continue
    }

    const parentName = item.parent_name?.trim() || parentEmail.split('@')[0] || 'Parent'
    const parentPhone = item.parent_phone?.trim() || null

    // Check if family already exists
    const { data: existingFamily } = await admin
      .from('families')
      .select('id, email, status')
      .eq('school_id', access.schoolId)
      .eq('email', parentEmail)
      .maybeSingle()

    let familyId: string

    if (existingFamily) {
      familyId = existingFamily.id
    } else {
      const { data: newFamily, error: famErr } = await admin
        .from('families')
        .insert({
          school_id: access.schoolId,
          name: parentName,
          email: parentEmail,
          phone: parentPhone,
          status: 'active',
        })
        .select('id')
        .single()

      if (famErr || !newFamily) {
        importWarnings.push(`Could not create family ${parentName} (${parentEmail}): ${famErr?.message || 'DB error'}`)
        continue
      }
      familyId = newFamily.id
      importedFamilies++
      // Draft initial billing invoice for new family
      await draftFirstInvoice(admin, access.schoolId, familyId).catch(() => 0)
    }

    // Insert students for this family
    for (const child of item.children) {
      const firstName = child.first_name?.trim()
      const lastName = child.last_name?.trim() || parentName.split(/\s+/).slice(-1)[0] || ''

      if (!firstName) continue

      let gradeId: string | null = null
      let gradeLevel = child.grade_level?.trim() || null

      if (gradeLevel) {
        const matched = gradeMap.get(gradeLevel.toLowerCase())
        if (matched) {
          gradeId = matched
        }
      }

      // Check if student already exists in this family to avoid duplicates
      const { data: existingStudent } = await admin
        .from('students')
        .select('id')
        .eq('school_id', access.schoolId)
        .eq('family_id', familyId)
        .ilike('first_name', firstName)
        .ilike('last_name', lastName)
        .maybeSingle()

      if (existingStudent) {
        // Already exists, skip inserting duplicate child
        continue
      }

      const { data: student, error: studentErr } = await admin
        .from('students')
        .insert({
          school_id: access.schoolId,
          family_id: familyId,
          first_name: firstName,
          last_name: lastName,
          status: 'active',
          admission_status: 'admitted',
          admitted_at: new Date().toISOString(),
          grade_id: gradeId,
          grade_level: gradeLevel,
          date_of_birth: child.date_of_birth || null,
          medical_notes: child.medical_notes || null,
        })
        .select('id')
        .single()

      if (studentErr || !student) {
        importWarnings.push(`Could not add child ${firstName} ${lastName}: ${studentErr?.message || 'DB error'}`)
      } else {
        importedStudents++
      }
    }
  }

  return NextResponse.json({
    ok: true,
    importedFamilies,
    importedStudents,
    warnings: importWarnings,
  })
}
