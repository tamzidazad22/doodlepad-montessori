import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getUserRole } from '@/lib/auth/roles'
import { getPrimarySchoolContextForUser } from '@/lib/school-context'
import { DEFAULT_TIME_ZONE } from '@/lib/school-settings'

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const role = getUserRole(user)
    if (role !== 'operator' && role !== 'teacher_guide') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const body = await req.json().catch(() => ({}))
    const actionId = String(body.actionId || body.type || body.id || '')
    const payload = (body.payload || {}) as Record<string, unknown>

    const admin = createAdminClient()
    const { schoolId } = await getPrimarySchoolContextForUser(user, role)

    if (!schoolId) {
      return NextResponse.json({ error: 'No active school found.' }, { status: 404 })
    }

    switch (actionId) {
      case 'draft_invoices': {
        if (role !== 'operator') {
          return NextResponse.json({ error: 'Only school operators can issue invoices.' }, { status: 403 })
        }

        let familyEmail = ''
        if (payload.familyId) {
          const { data: family } = await admin
            .from('families')
            .select('email')
            .eq('id', payload.familyId)
            .eq('school_id', schoolId)
            .maybeSingle()
          if (family) familyEmail = family.email
        }

        if (!familyEmail) {
          // If no specific family, use the first active family or school operator email as fallback
          const { data: firstFamily } = await admin
            .from('families')
            .select('email')
            .eq('school_id', schoolId)
            .eq('status', 'active')
            .limit(1)
            .maybeSingle()
          familyEmail = firstFamily?.email || user.email || 'billing@microschool.org'
        }

        const invoiceRow = {
          school_id: schoolId,
          parent_email: String(familyEmail).toLowerCase(),
          title: String(payload.title || 'Monthly Tuition'),
          description: payload.description ? String(payload.description) : null,
          amount: Number(payload.amount || 0),
          currency: String(payload.currency || 'USD').toUpperCase(),
          due_date: payload.dueDate ? String(payload.dueDate) : null,
          status: 'sent',
          sent_at: new Date().toISOString(),
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        }

        const { data: createdInvoice, error: invError } = await admin
          .from('invoices')
          .insert(invoiceRow)
          .select()
          .maybeSingle()

        if (invError) {
          throw new Error(`Failed to issue invoice: ${invError.message}`)
        }

        return NextResponse.json({
          ok: true,
          message: `Invoice for $${invoiceRow.amount.toFixed(2)} sent to ${invoiceRow.parent_email}.`,
          href: '/billing',
          label: 'View in Billing →',
          invoice: createdInvoice,
        })
      }

      case 'setup_curriculum': {
        if (role !== 'operator') {
          return NextResponse.json({ error: 'Only school operators can set up curriculum.' }, { status: 403 })
        }

        const subjectName = String(payload.subjectName || 'Inquiry & Discovery')
        const planTitle = String(payload.planTitle || 'Microschool Core Curriculum')
        const unitTitles: string[] = Array.isArray(payload.unitTitles) && payload.unitTitles.length > 0
          ? payload.unitTitles.map(String)
          : [
              'Unit 1: How Energy Shapes Power',
              'Unit 2: Ecosystems & Living Communities',
              'Unit 3: Scientific Investigation & Hands-on Mathematics',
            ]

        // 1. Create or retrieve subject
        let subjectId = ''
        const { data: existingSubject } = await admin
          .from('curriculum_subjects')
          .select('id')
          .eq('school_id', schoolId)
          .eq('name', subjectName)
          .maybeSingle()

        if (existingSubject) {
          subjectId = existingSubject.id
        } else {
          const { data: newSubject, error: subError } = await admin
            .from('curriculum_subjects')
            .insert({ school_id: schoolId, name: subjectName })
            .select('id')
            .maybeSingle()
          if (subError) throw new Error(`Failed to create subject: ${subError.message}`)
          subjectId = newSubject!.id
        }

        // 2. Create curriculum plan with structured units
        const units = unitTitles.map((title) => ({
          title,
          goals: ['Develop foundational inquiry methods', 'Collaborate and reflect on findings'],
          resources: [{ title: 'Overview & Rubric', url: 'https://docs.doodlepad.ai' }],
        }))

        const { data: newPlan, error: planError } = await admin
          .from('curriculum_plans')
          .insert({
            school_id: schoolId,
            subject_id: subjectId,
            title: planTitle,
            source_type: 'school_created',
            source_name: 'Microschool Core Curriculum',
            source_url: '',
            overview: 'Interdisciplinary project-based curriculum designed for multi-age microschool groups.',
            goals: ['Empower curiosity', 'Mastery learning on 0-4 rubric', 'Community-based inquiry'],
            units,
            version: 1,
          })
          .select('id, title, units')
          .maybeSingle()

        if (planError) throw new Error(`Failed to create plan: ${planError.message}`)

        // 3. Create initial learning activity so teachers can schedule sessions immediately
        const { error: actError } = await admin.from('learning_activities').insert({
          school_id: schoolId,
          plan_id: newPlan!.id,
          unit_index: 0,
          unit_title: unitTitles[0],
          title: 'Opening Inquiry: The Shape of Systems',
          instructions: 'Students explore how energy and resources flow through local environments, documenting findings.',
          goal_refs: ['Develop foundational inquiry methods'],
          resources: [{ title: 'Inquiry Guide', url: 'https://docs.doodlepad.ai' }],
          materials: 'Notebooks, sketch paper, magnifying glasses',
          created_by: user.id,
          archived: false,
          version: 1,
        })

        if (actError) {
          console.warn('Initial activity warning:', actError.message)
        }

        return NextResponse.json({
          ok: true,
          message: `Starter curriculum "${planTitle}" created with ${units.length} units and initial inquiry activities.`,
          href: '/sessions',
          label: 'Go to Sessions →',
          planId: newPlan?.id,
        })
      }

      case 'schedule_session': {
        const title = String(payload.title || 'Inquiry Project Session')
        const startsAt = String(payload.startsAt || new Date().toISOString())
        const endsAt = String(
          payload.endsAt ||
            new Date(new Date(startsAt).getTime() + Number(payload.durationMinutes || 60) * 60000).toISOString(),
        )

        // Find or fallback class
        let classId = typeof payload.classId === 'string' ? payload.classId : ''
        if (!classId) {
          const { data: firstClass } = await admin
            .from('school_classes')
            .select('id, student_ids, guide_ids')
            .eq('school_id', schoolId)
            .eq('archived', false)
            .limit(1)
            .maybeSingle()
          classId = firstClass?.id || ''
        }

        // Find or create activity
        let activityId = ''
        const { data: act } = await admin
          .from('learning_activities')
          .select('id')
          .eq('school_id', schoolId)
          .eq('archived', false)
          .limit(1)
          .maybeSingle()

        if (act) {
          activityId = act.id
        }

        const sessionPayload = {
          school_id: schoolId,
          class_id: classId || null,
          activity_id: activityId || null,
          title,
          starts_at: startsAt,
          ends_at: endsAt,
          timezone: DEFAULT_TIME_ZONE,
          status: 'planned',
          guide_ids: [user.id],
          student_ids: [],
          adaptations: {},
          private_notes: payload.notes ? String(payload.notes) : null,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        }

        const { data: createdSession, error: sessError } = await admin
          .from('learning_sessions')
          .insert(sessionPayload)
          .select()
          .maybeSingle()

        if (sessError) {
          throw new Error(`Failed to schedule session: ${sessError.message}`)
        }

        return NextResponse.json({
          ok: true,
          message: `Session "${title}" scheduled for ${new Date(startsAt).toLocaleDateString()}.`,
          href: '/sessions',
          label: 'View in Calendar →',
          session: createdSession,
        })
      }

      case 'quick_enroll': {
        if (role !== 'operator') {
          return NextResponse.json({ error: 'Only school operators can enroll students.' }, { status: 403 })
        }

        const firstName = String(payload.firstName || 'New').trim()
        const lastName = String(payload.lastName || 'Student').trim()
        const parentEmail = String(payload.parentEmail || '').trim().toLowerCase()
        const familyName = String(payload.familyName || `${lastName} Family`).trim()
        const gradeLevel = payload.gradeLevel ? String(payload.gradeLevel).trim() : null

        if (!parentEmail) {
          return NextResponse.json({ error: 'Parent email is required for enrollment.' }, { status: 400 })
        }

        // 1. Find or create family
        let familyId = ''
        const { data: existingFamily } = await admin
          .from('families')
          .select('id')
          .eq('school_id', schoolId)
          .eq('email', parentEmail)
          .maybeSingle()

        if (existingFamily) {
          familyId = existingFamily.id
        } else {
          const { data: newFamily, error: famError } = await admin
            .from('families')
            .insert({
              school_id: schoolId,
              name: familyName,
              email: parentEmail,
              status: 'active',
            })
            .select('id')
            .maybeSingle()

          if (famError) throw new Error(`Failed to create family: ${famError.message}`)
          familyId = newFamily!.id
        }

        // 2. Insert student
        const { data: newStudent, error: studError } = await admin
          .from('students')
          .insert({
            school_id: schoolId,
            family_id: familyId,
            first_name: firstName,
            last_name: lastName,
            grade_level: gradeLevel,
            parent_name: familyName,
            parent_email: parentEmail,
            status: 'active',
            admission_status: 'admitted',
            enrollment_date: new Date().toISOString().split('T')[0],
          })
          .select('id, first_name, last_name')
          .maybeSingle()

        if (studError) throw new Error(`Failed to enroll student: ${studError.message}`)

        return NextResponse.json({
          ok: true,
          message: `Student ${firstName} ${lastName} enrolled into ${familyName}.`,
          href: '/families',
          label: 'View in Families →',
          student: newStudent,
        })
      }

      case 'draft_form_template': {
        if (role !== 'operator') {
          return NextResponse.json({ error: 'Only school operators can publish parent forms.' }, { status: 403 })
        }

        const title = String(payload.title || '').trim()
        if (!title) {
          return NextResponse.json({ error: 'A form title is required.' }, { status: 400 })
        }

        const fields = (Array.isArray(payload.fields) ? payload.fields : [])
          .map((f) => String(f).trim())
          .filter(Boolean)

        const { data: createdForm, error: formError } = await admin
          .from('forms')
          .insert({
            school_id: schoolId,
            title,
            description: payload.description ? String(payload.description) : null,
            fields,
            audience: payload.audience === 'all' ? 'all' : 'parents',
            status: payload.status === 'draft' ? 'draft' : 'published',
            created_by: user.id,
          })
          .select('id, title')
          .maybeSingle()

        if (formError) {
          throw new Error(`Failed to create form: ${formError.message}`)
        }

        return NextResponse.json({
          ok: true,
          message: `Parent form "${title}" created and published with ${fields.length} fields.`,
          href: '/forms',
          label: 'View in Forms →',
          form: createdForm,
        })
      }

      case 'summarize_payroll_hours': {
        // Read-only summary: nothing to persist, just route the operator to the export.
        return NextResponse.json({
          ok: true,
          message: 'Opening the staff payroll export.',
          href: '/staff',
          label: 'Open Payroll Export →',
        })
      }

      default:
        return NextResponse.json({ error: `Unknown action: ${actionId}` }, { status: 400 })
    }
  } catch (error) {
    console.error('Copilot execute error:', error)
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : 'Action execution failed. Please try again.',
      },
      { status: 500 },
    )
  }
}
