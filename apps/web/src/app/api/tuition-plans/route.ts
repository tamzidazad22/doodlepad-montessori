import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getUserRole } from '@/lib/auth/roles'
import { isMissingColumn } from '@/lib/admission-access'
import {
  STARTER_TUITION_PLANS,
  getInMemoryTuitionPlans,
  saveInMemoryTuitionPlan,
  deleteInMemoryTuitionPlan,
  getInMemoryStudentTuitionProfiles,
  updateInMemoryStudentTuition,
  calculateFamilyTuitionBatch,
  buildVoucherReconciliationRow,
  type TuitionPlan,
  type ChildTuitionProfile,
} from '@/lib/tuition-plans'

const fail = (error: string, status: number) => NextResponse.json({ error }, { status })

/**
 * GET /api/tuition-plans
 * Lists active tuition plans, student plan/voucher assignments, and reconciliation totals.
 */
export async function GET(req: NextRequest) {
  let schoolId: string | null = null
  let schoolDefaultFee: number | null = null
  let schoolCurrency = 'USD'

  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (user) {
      const role = getUserRole(user)
      if (role === 'operator') {
        const admin = createAdminClient()
        const { data: school } = await admin
          .from('schools')
          .select('id,currency,monthly_fee')
          .eq('operator_id', user.id)
          .maybeSingle()
        if (school) {
          schoolId = school.id as string
          schoolDefaultFee = school.monthly_fee != null ? Number(school.monthly_fee) : null
          schoolCurrency = school.currency || 'USD'
        }
      }
    }
  } catch {
    // Auth or client error: proceed with fallback
  }

  // Allow query parameter override for demo or admin contexts
  const querySchoolId = req.nextUrl.searchParams.get('school_id')
  if (querySchoolId) {
    schoolId = querySchoolId
    try {
      const admin = createAdminClient()
      const { data: school } = await admin
        .from('schools')
        .select('id,currency,monthly_fee')
        .eq('id', querySchoolId)
        .maybeSingle()
      if (school) {
        schoolDefaultFee = school.monthly_fee != null ? Number(school.monthly_fee) : null
        schoolCurrency = school.currency || 'USD'
      }
    } catch {
      // Fallback
    }
  }

  // Load plans from Supabase if possible, otherwise use fallback store
  let plans: TuitionPlan[] = []
  let studentProfiles: ChildTuitionProfile[] = []

  if (schoolId) {
    try {
      const admin = createAdminClient()
      const { data: dbPlans, error: plansErr } = await admin
        .from('tuition_plans')
        .select('*')
        .eq('school_id', schoolId)
        .order('schedule_days', { ascending: false })

      if (!plansErr && dbPlans && dbPlans.length > 0) {
        plans = dbPlans.map((p) => ({
          id: p.id,
          school_id: p.school_id,
          name: p.name,
          description: p.description,
          amount: Number(p.amount),
          currency: p.currency || 'USD',
          billing_frequency: p.billing_frequency || 'monthly',
          schedule_days: Number(p.schedule_days ?? 5),
          is_active: p.is_active ?? true,
          created_at: p.created_at,
          updated_at: p.updated_at,
        }))
      } else {
        // Fallback to in-memory plans
        plans = getInMemoryTuitionPlans(schoolId)
      }

      // Load students and their assignments
      const studentColsWithTuition =
        'id,first_name,last_name,family_id,status,date_of_birth,tuition_plan_id,state_voucher_program,state_voucher_id,state_voucher_amount,sibling_discount_pct'
      const baseStudentCols = 'id,first_name,last_name,family_id,status,date_of_birth'

      let studentRes: any = await admin
        .from('students')
        .select(studentColsWithTuition)
        .eq('school_id', schoolId)
        .order('last_name')

      if (isMissingColumn(studentRes.error)) {
        studentRes = await admin
          .from('students')
          .select(baseStudentCols)
          .eq('school_id', schoolId)
          .order('last_name')
      }

      if (!studentRes.error && studentRes.data) {
        // Fetch family names for reconciliation display
        const familyIds = Array.from(
          new Set(
            studentRes.data
              .map((s: any) => s.family_id)
              .filter((id: any): id is string => typeof id === 'string' && Boolean(id)),
          ),
        )
        let familyNameMap = new Map<string, string>()
        if (familyIds.length > 0) {
          const { data: families } = await admin
            .from('families')
            .select('id,name')
            .in('id', familyIds)
          if (families) {
            for (const f of families) {
              familyNameMap.set(f.id, f.name)
            }
          }
        }

        const planMap = new Map(plans.map((p) => [p.id, p]))
        const inMemProfiles = getInMemoryStudentTuitionProfiles(schoolId)
        const inMemMap = new Map(inMemProfiles.map((p) => [p.student_id, p]))

        studentProfiles = studentRes.data.map((s: any) => {
          const mem = inMemMap.get(s.id)
          const planId = (s as Record<string, unknown>).tuition_plan_id as string | undefined ?? mem?.tuition_plan_id ?? null
          const assignedPlan = planId ? planMap.get(planId) || null : null

          return {
            student_id: s.id,
            student_name: `${s.first_name || ''} ${s.last_name || ''}`.trim() || 'Student',
            family_id: s.family_id || undefined,
            family_name: s.family_id ? familyNameMap.get(s.family_id) || '' : '',
            tuition_plan_id: planId,
            plan: assignedPlan,
            state_voucher_program:
              ((s as Record<string, unknown>).state_voucher_program as string | undefined) ??
              mem?.state_voucher_program ??
              'none',
            state_voucher_id:
              ((s as Record<string, unknown>).state_voucher_id as string | undefined) ??
              mem?.state_voucher_id ??
              null,
            state_voucher_amount: Number(
              ((s as Record<string, unknown>).state_voucher_amount as number | undefined) ??
                mem?.state_voucher_amount ??
                0,
            ),
            sibling_discount_pct: Number(
              ((s as Record<string, unknown>).sibling_discount_pct as number | undefined) ??
                mem?.sibling_discount_pct ??
                0,
            ),
            date_of_birth: s.date_of_birth || null,
            status: s.status || 'active',
          }
        })
      }
    } catch {
      plans = getInMemoryTuitionPlans(schoolId)
      studentProfiles = getInMemoryStudentTuitionProfiles(schoolId)
    }
  } else {
    plans = getInMemoryTuitionPlans()
    studentProfiles = getInMemoryStudentTuitionProfiles()
  }

  // If no plans found, ensure starter templates are available
  if (plans.length === 0) {
    plans = [...STARTER_TUITION_PLANS]
  }

  // Calculate reconciliation batch summary
  const batch = calculateFamilyTuitionBatch(studentProfiles)
  const reconciliationRows = studentProfiles.map((sp) => buildVoucherReconciliationRow(sp))

  return NextResponse.json({
    plans,
    students: studentProfiles,
    reconciliation_rows: reconciliationRows,
    school_default_fee: schoolDefaultFee,
    currency: schoolCurrency,
    summary: {
      total_students: studentProfiles.length,
      total_gross: batch.totalGross,
      total_discounts: batch.totalDiscounts,
      total_vouchers: batch.totalVouchers,
      total_copay: batch.totalParentCopay,
    },
  })
}

/**
 * POST /api/tuition-plans
 * Create or update a tuition plan, or set the school default tuition fee.
 */
export async function POST(req: NextRequest) {
  let schoolId: string | null = null

  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (user) {
      const role = getUserRole(user)
      if (role === 'operator') {
        const admin = createAdminClient()
        const { data: school } = await admin
          .from('schools')
          .select('id')
          .eq('operator_id', user.id)
          .maybeSingle()
        if (school) schoolId = school.id as string
      }
    }
  } catch {
    // Auth fallback
  }

  const body = await req.json().catch(() => ({}))

  if (body.action === 'set_default_fee') {
    const rawFee = body.monthly_fee
    const fee = rawFee === null || rawFee === '' || rawFee === undefined ? null : Number(rawFee)
    if (fee !== null && (Number.isNaN(fee) || fee < 0)) {
      return fail('Valid monthly fee is required.', 400)
    }
    if (schoolId) {
      try {
        const admin = createAdminClient()
        await admin.from('schools').update({ monthly_fee: fee }).eq('id', schoolId)
      } catch {
        // Fallback
      }
    }
    return NextResponse.json({ success: true, school_default_fee: fee })
  }

  const name = typeof body.name === 'string' ? body.name.trim() : ''
  if (!name) return fail('Plan name is required.', 400)

  const amount = Number(body.amount)
  if (Number.isNaN(amount) || amount < 0) return fail('Valid tuition amount is required.', 400)

  const scheduleDays = Number(body.schedule_days ?? 5)
  if (Number.isNaN(scheduleDays) || scheduleDays < 1 || scheduleDays > 7) {
    return fail('Schedule days must be between 1 and 7.', 400)
  }

  const allowedFrequencies = ['monthly', 'quarterly', 'annual', 'term', 'weekly']
  const billingFrequency = typeof body.billing_frequency === 'string' && allowedFrequencies.includes(body.billing_frequency.toLowerCase())
    ? body.billing_frequency.toLowerCase()
    : 'monthly'

  const planPayload = {
    school_id: schoolId || body.school_id || undefined,
    name,
    description: typeof body.description === 'string' ? body.description.trim() : null,
    amount,
    currency: typeof body.currency === 'string' && body.currency.trim() ? body.currency.trim().toUpperCase() : 'USD',
    billing_frequency: billingFrequency,
    schedule_days: scheduleDays,
    is_active: body.is_active !== undefined ? Boolean(body.is_active) : true,
  }

  // Attempt Supabase insert / update
  if (schoolId) {
    try {
      const admin = createAdminClient()
      if (body.id) {
        const { data, error } = await admin
          .from('tuition_plans')
          .update(planPayload)
          .eq('id', body.id)
          .select()
          .maybeSingle()
        if (!error && data) {
          return NextResponse.json({ plan: data })
        }
      } else {
        const { data, error } = await admin
          .from('tuition_plans')
          .insert(planPayload)
          .select()
          .maybeSingle()
        if (!error && data) {
          return NextResponse.json({ plan: data }, { status: 201 })
        }
      }
    } catch {
      // Fall through to in-memory store
    }
  }

  // In-memory fallback
  const plan = saveInMemoryTuitionPlan({
    id: body.id,
    ...planPayload,
  })

  return NextResponse.json({ plan }, { status: body.id ? 200 : 201 })
}

/**
 * PATCH /api/tuition-plans
 * Assign a tuition plan & state voucher allocation to a student.
 */
export async function PATCH(req: NextRequest) {
  let schoolId: string | null = null

  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (user) {
      const role = getUserRole(user)
      if (role === 'operator') {
        const admin = createAdminClient()
        const { data: school } = await admin
          .from('schools')
          .select('id')
          .eq('operator_id', user.id)
          .maybeSingle()
        if (school) schoolId = school.id as string
      }
    }
  } catch {
    // Auth fallback
  }

  const body = await req.json().catch(() => ({}))
  const studentId = typeof body.student_id === 'string' ? body.student_id.trim() : ''
  if (!studentId) return fail('Student ID is required.', 400)

  const voucherProgram = typeof body.state_voucher_program === 'string' ? body.state_voucher_program : 'none'
  const voucherId = typeof body.state_voucher_id === 'string' && body.state_voucher_id.trim() ? body.state_voucher_id.trim() : null
  const voucherAmount = Number(body.state_voucher_amount || 0)
  const siblingDiscountPct = Number(body.sibling_discount_pct || 0)
  const tuitionPlanId = typeof body.tuition_plan_id === 'string' && body.tuition_plan_id ? body.tuition_plan_id : null

  const updates = {
    tuition_plan_id: tuitionPlanId,
    state_voucher_program: voucherProgram,
    state_voucher_id: voucherId,
    state_voucher_amount: Number.isNaN(voucherAmount) ? 0 : Math.max(0, voucherAmount),
    sibling_discount_pct: Number.isNaN(siblingDiscountPct) ? 0 : Math.max(0, Math.min(100, siblingDiscountPct)),
  }

  // Update in database if possible
  let updatedInDb = false
  if (schoolId) {
    try {
      const admin = createAdminClient()
      const { data, error } = await admin
        .from('students')
        .update(updates)
        .eq('id', studentId)
        .select()
        .maybeSingle()

      if (!error && data) {
        updatedInDb = true
      }
    } catch {
      // Fallback
    }
  }

  // Also update in-memory cache
  const profile = updateInMemoryStudentTuition(studentId, updates)

  return NextResponse.json({
    success: true,
    updated_in_db: updatedInDb,
    student: profile,
  })
}

/**
 * DELETE /api/tuition-plans
 * Delete a tuition plan if no students are assigned to it.
 */
export async function DELETE(req: NextRequest) {
  let schoolId: string | null = null

  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (user) {
      const role = getUserRole(user)
      if (role === 'operator') {
        const admin = createAdminClient()
        const { data: school } = await admin
          .from('schools')
          .select('id')
          .eq('operator_id', user.id)
          .maybeSingle()
        if (school) schoolId = school.id as string
      }
    }
  } catch {
    // Auth fallback
  }

  // Extract 'id' from searchParams or json body
  let id = req.nextUrl.searchParams.get('id')
  if (!id) {
    try {
      const body = await req.json()
      if (body && typeof body.id === 'string') {
        id = body.id
      }
    } catch {
      // Body parsing error / empty body
    }
  }

  id = id?.trim() || null
  if (!id) {
    return fail('Plan ID is required.', 400)
  }

  const querySchoolId = req.nextUrl.searchParams.get('school_id')
  if (!schoolId && querySchoolId) {
    schoolId = querySchoolId
  }

  // Check if any students in 'student_profiles' (or 'students') have tuition_plan_id == id
  if (schoolId) {
    try {
      const admin = createAdminClient()
      const studentQuery = admin
        .from('students')
        .select('id', { count: 'exact', head: true })
        .eq('tuition_plan_id', id)
        .eq('school_id', schoolId)

      const { count, error } = await studentQuery
      if (!error && typeof count === 'number' && count > 0) {
        return fail('Cannot delete plan: active students are enrolled. Reassign them first.', 409)
      }
    } catch {
      // Fallback
    }
  } else {
    try {
      const admin = createAdminClient()
      const { count, error } = await admin
        .from('students')
        .select('id', { count: 'exact', head: true })
        .eq('tuition_plan_id', id)

      if (!error && typeof count === 'number' && count > 0) {
        return fail('Cannot delete plan: active students are enrolled. Reassign them first.', 409)
      }
    } catch {
      // Fallback
    }
  }

  // Check in-memory profiles as well (fallback / demo store)
  const memProfiles = getInMemoryStudentTuitionProfiles(schoolId || undefined)
  const memEnrolled = memProfiles.filter((p) => p.tuition_plan_id === id)
  if (memEnrolled.length > 0) {
    return fail('Cannot delete plan: active students are enrolled. Reassign them first.', 409)
  }

  // Delete the record from 'tuition_plans' where 'id = id' (and 'school_id = schoolId' if schoolId exists)
  if (schoolId) {
    try {
      const admin = createAdminClient()
      await admin
        .from('tuition_plans')
        .delete()
        .eq('id', id)
        .eq('school_id', schoolId)
    } catch {
      // Fallback
    }
  } else {
    try {
      const admin = createAdminClient()
      await admin
        .from('tuition_plans')
        .delete()
        .eq('id', id)
    } catch {
      // Fallback
    }
  }

  deleteInMemoryTuitionPlan(id)

  return NextResponse.json({ success: true, deleted_id: id })
}
