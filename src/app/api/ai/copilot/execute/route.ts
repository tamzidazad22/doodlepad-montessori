import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getUserRole } from '@/lib/auth/roles'
import { getPrimarySchoolContextForUser } from '@/lib/school-context'
import { getSchoolTimeZone } from '@/lib/school-week'
import { validateSession } from '@/lib/learning-workflow'
import { isUuid } from '@/lib/curriculum'
import { getTeacherWorkspace } from '@/lib/portal-server'
import { findAuthUserByEmail } from '@/lib/staff'
import { parseInvoiceCoverage } from '@/lib/invoice-coverage'
import { validateCopilotEnrollment } from '@/lib/copilot/enrollment'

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

        if (!isUuid(payload.familyId)) {
          return NextResponse.json({ error: 'Choose a family before issuing the invoice.' }, { status: 400 })
        }
        const { data: family, error: familyError } = await admin
          .from('families')
          .select('email')
          .eq('school_id', schoolId)
          .eq('id', payload.familyId)
          .eq('status', 'active')
          .maybeSingle()

        if (familyError) return NextResponse.json({ error: 'Could not verify the selected family.' }, { status: 500 })
        if (!family?.email) {
          return NextResponse.json({ error: 'Choose an active family in this school.' }, { status: 403 })
        }
        const familyEmail = family.email
        const coverage = parseInvoiceCoverage(payload.period_start, payload.period_end)
        if (!coverage) {
          return NextResponse.json({ error: 'Enter a valid coverage start and end date.' }, { status: 400 })
        }

        const invoiceRow = {
          school_id: schoolId,
          family_id: payload.familyId,
          parent_email: String(familyEmail).toLowerCase(),
          title: String(payload.title || 'Monthly Tuition'),
          description: payload.description ? String(payload.description) : null,
          amount: Number(payload.amount || 0),
          currency: String(payload.currency || 'USD').toUpperCase(),
          due_date: payload.dueDate ? String(payload.dueDate) : null,
          ...coverage,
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

      case 'setup_school_suite': {
        if (role !== 'operator') {
          return NextResponse.json({ error: 'Only school operators can configure school setup.' }, { status: 403 })
        }

        const schoolName = typeof payload.schoolName === 'string' && payload.schoolName.trim() ? payload.schoolName.trim() : ''
        const philosophy = typeof payload.philosophy === 'string' && payload.philosophy.trim() ? payload.philosophy.trim() : 'Inquiry & Discovery'
        const monthlyTuition = typeof payload.monthlyTuition === 'number' && payload.monthlyTuition > 0 ? payload.monthlyTuition : undefined
        const leadTeacherName = typeof payload.leadTeacherName === 'string' ? payload.leadTeacherName.trim() : ''
        const leadTeacherEmail = typeof payload.leadTeacherEmail === 'string' ? payload.leadTeacherEmail.trim().toLowerCase() : ''
        const curriculumTrack = typeof payload.curriculumTrack === 'string' && payload.curriculumTrack.trim() ? payload.curriculumTrack.trim() : `${philosophy} Core Framework`

        // 1. Update school name and tuition if provided
        const schoolUpdates: Record<string, unknown> = {}
        if (schoolName) schoolUpdates.name = schoolName
        if (monthlyTuition) schoolUpdates.monthly_fee = monthlyTuition
        if (Object.keys(schoolUpdates).length > 0) {
          await admin.from('schools').update(schoolUpdates).eq('id', schoolId)
        }

        // 2. Ensure lead teacher / staff member exists
        let leadGuideId = ''
        if (leadTeacherEmail) {
          const { data: matchedStaff } = await admin
            .from('staff_members')
            .select('id')
            .eq('school_id', schoolId)
            .eq('email', leadTeacherEmail)
            .maybeSingle()
          if (matchedStaff) {
            leadGuideId = matchedStaff.id
          } else {
            const authUser = await findAuthUserByEmail(leadTeacherEmail)
            const { data: newStaff } = await admin
              .from('staff_members')
              .insert({
                school_id: schoolId,
                user_id: authUser?.id || null,
                name: leadTeacherName || 'Lead Guide',
                email: leadTeacherEmail,
                role: 'teacher_guide',
                status: authUser ? 'active' : 'invited',
              })
              .select('id')
              .maybeSingle()
            if (newStaff) leadGuideId = newStaff.id
          }
        }

        if (!leadGuideId) {
          const { data: existingStaff } = await admin
            .from('staff_members')
            .select('id')
            .eq('school_id', schoolId)
            .eq('role', 'teacher_guide')
            .limit(1)
            .maybeSingle()
          if (existingStaff) {
            leadGuideId = existingStaff.id
          } else {
            const { data: founderStaff } = await admin
              .from('staff_members')
              .insert({
                school_id: schoolId,
                user_id: user.id,
                name: (user.user_metadata?.full_name as string) || (user.email ? user.email.split('@')[0] : 'Lead Guide'),
                email: user.email || 'guide@microschool.org',
                role: 'teacher_guide',
                status: 'active',
              })
              .select('id')
              .maybeSingle()
            if (founderStaff) leadGuideId = founderStaff.id
          }
        }

        // 3. Initialize starter curriculum plan
        let subjectId = ''
        const { data: existingSubject } = await admin
          .from('curriculum_subjects')
          .select('id')
          .eq('school_id', schoolId)
          .eq('name', philosophy)
          .maybeSingle()

        if (existingSubject) {
          subjectId = existingSubject.id
        } else {
          const { data: newSubject } = await admin
            .from('curriculum_subjects')
            .insert({ school_id: schoolId, name: philosophy })
            .select('id')
            .maybeSingle()
          if (newSubject) subjectId = newSubject.id
        }

        let planId = ''
        const { data: existingPlan } = await admin
          .from('curriculum_plans')
          .select('id')
          .eq('school_id', schoolId)
          .eq('title', curriculumTrack)
          .maybeSingle()

        if (existingPlan) {
          planId = existingPlan.id
        } else {
          const units = [
            {
              title: 'Unit 1: Thematic Foundations & Inquiry',
              goals: ['Develop foundational inquiry methods', 'Collaborate and reflect on findings'],
              resources: [{ title: 'Overview & Rubric', url: 'https://docs.doodlepad.ai' }],
            },
            {
              title: 'Unit 2: Hands-On Studio Projects & Discovery',
              goals: ['Apply inquiry principles to real-world challenges', 'Peer critique and iterative design'],
              resources: [{ title: 'Studio Project Framework', url: 'https://docs.doodlepad.ai' }],
            },
            {
              title: 'Unit 3: Community Exhibition & Mastery Review',
              goals: ['Demonstrate mastery on 0-4 rubric', 'Document and present portfolio achievements'],
              resources: [{ title: 'Exhibition Guide', url: 'https://docs.doodlepad.ai' }],
            },
          ]

          const { data: newPlan } = await admin
            .from('curriculum_plans')
            .insert({
              school_id: schoolId,
              subject_id: subjectId,
              title: curriculumTrack,
              source_type: 'school_created',
              source_name: `${philosophy} Framework`,
              source_url: '',
              overview: `Interdisciplinary ${philosophy} curriculum designed for multi-age microschool studios.`,
              goals: ['Empower curiosity', 'Mastery learning on 0-4 rubric', 'Community-based inquiry'],
              units,
              version: 1,
            })
            .select('id')
            .maybeSingle()

          if (newPlan) planId = newPlan.id

          if (planId) {
            await admin.from('learning_activities').insert({
              school_id: schoolId,
              plan_id: planId,
              unit_index: 0,
              unit_title: units[0].title,
              title: 'Studio Launch: Inquiry Exploration',
              instructions: 'Learners investigate real-world phenomena through observational sketching and guided experimentation.',
              goal_refs: ['Develop foundational inquiry methods'],
              resources: [{ title: 'Inquiry Guide', url: 'https://docs.doodlepad.ai' }],
              materials: 'Notebooks, sketch paper, inquiry tools',
              created_by: user.id,
              archived: false,
              version: 1,
            })
          }
        }

        // 4. Create classes/cohorts in school_classes
        const rawCohorts = Array.isArray(payload.cohorts) ? payload.cohorts : []
        const cohortList: Array<{ name: string; ageRange?: string }> =
          rawCohorts.length > 0
            ? rawCohorts.map((c) =>
                typeof c === 'string'
                  ? { name: c.trim() }
                  : {
                      name: (c as { name?: string }).name?.trim() || 'Studio Cohort',
                      ageRange: (c as { ageRange?: string }).ageRange?.trim(),
                    },
              )
            : [
                { name: 'Primary Studio', ageRange: 'Ages 3–6' },
                { name: 'Elementary Studio', ageRange: 'Ages 6–12' },
              ]

        const guideIds = leadGuideId ? [leadGuideId] : []
        const assignments = planId
          ? [{ plan_id: planId, approach: 'together' as const, overrides: [] }]
          : []

        for (const cohort of cohortList) {
          const className = cohort.name
          const { data: existingClass } = await admin
            .from('school_classes')
            .select('id')
            .eq('school_id', schoolId)
            .eq('name', className)
            .maybeSingle()

          if (!existingClass) {
            const classRow = {
              school_id: schoolId,
              name: className,
              grouping: 'mixed_age',
              grade_notes: cohort.ageRange || 'Multi-age learning studio',
              archived: false,
              student_ids: [],
              guide_ids: guideIds,
              assignments,
              version: 1,
            }

            const { error: insErr } = await supabase.from('school_classes').insert(classRow)
            if (insErr) {
              await admin.from('school_classes').insert(classRow)
            }
          }
        }

        // Update setup_class_count on schools
        await admin
          .from('schools')
          .update({ setup_class_count: Math.max(cohortList.length, 2) })
          .eq('id', schoolId)

        return NextResponse.json({
          ok: true,
          message: `School "${schoolName || 'Microschool'}" successfully configured with ${cohortList.length} studio cohorts, ${philosophy} curriculum, and lead guide!`,
          href: '/getting-started',
          label: 'View Setup Progress →',
        })
      }

      case 'schedule_session': {
        const { classId, activityId } = payload
        if (!isUuid(classId) || !isUuid(activityId)) {
          return NextResponse.json({ error: 'Choose a class and an assigned activity before scheduling.' }, { status: 400 })
        }
        const startsAt = typeof payload.startsAt === 'string' ? payload.startsAt : ''
        const startTime = Date.parse(startsAt)
        const durationMinutes = payload.durationMinutes ?? 60
        if (!Number.isFinite(startTime) ||
          (payload.endsAt === undefined &&
            (typeof durationMinutes !== 'number' || !Number.isInteger(durationMinutes) || durationMinutes < 1 || durationMinutes > 1440))) {
          return NextResponse.json({ error: 'Choose a valid session time and duration.' }, { status: 400 })
        }
        const endsAt = payload.endsAt ?? new Date(startTime + Number(durationMinutes) * 60_000).toISOString()

        let schoolClass
        if (role === 'teacher_guide') {
          const workspace = await getTeacherWorkspace(user).catch(() => null)
          if (workspace && workspace.schoolId === schoolId) {
            schoolClass = workspace.classes.find((entry) => entry.id === classId && !entry.archived)
          }
        } else {
          const { data, error } = await admin
            .from('school_classes')
            .select('id,student_ids,guide_ids')
            .eq('school_id', schoolId)
            .eq('id', classId)
            .eq('archived', false)
            .maybeSingle()
          if (error) return NextResponse.json({ error: 'Could not verify the selected class.' }, { status: 500 })
          schoolClass = data
        }
        if (!schoolClass) {
          return NextResponse.json({ error: 'Choose an active class you manage.' }, { status: 403 })
        }

        let session
        try {
          session = validateSession({
            class_id: classId,
            activity_id: activityId,
            student_ids: payload.studentIds === undefined ? schoolClass.student_ids : payload.studentIds,
            guide_ids: payload.guideIds === undefined ? schoolClass.guide_ids : payload.guideIds,
            starts_at: startsAt,
            ends_at: endsAt,
            timezone: await getSchoolTimeZone(admin, schoolId),
            status: 'planned',
            private_notes: payload.notes ?? '',
            adaptations: {},
          })
        } catch {
          return NextResponse.json({ error: 'Choose a valid time and participants for this session.' }, { status: 400 })
        }

        const { data, error } = await admin.rpc('save_learning_session', {
          p_actor: user.id,
          p_school: schoolId,
          p_id: null,
          p_version: 1,
          p_data: session,
        })
        if (error || !data) {
          if (error?.code === '42501') return NextResponse.json({ error: 'Choose an active class you manage.' }, { status: 403 })
          if (error?.code === '23P01') return NextResponse.json({ error: 'A participant already has a session at this time.' }, { status: 409 })
          if (error?.code === '23514') {
            return NextResponse.json({ error: 'Choose an assigned activity and active participants from this class.' }, { status: 400 })
          }
          return NextResponse.json({ error: 'Could not schedule the session.' }, { status: 500 })
        }

        return NextResponse.json({
          ok: true,
          message: 'Session added to the school calendar.',
          href: '/sessions',
          label: 'View in Calendar →',
          session: data,
        })
      }

      case 'quick_enroll': {
        if (role !== 'operator') {
          return NextResponse.json({ error: 'Only school operators can enroll students.' }, { status: 403 })
        }

        const { details, error } = validateCopilotEnrollment(payload)
        if (!details) {
          return NextResponse.json({ error }, { status: 400 })
        }
        const { firstName, lastName, parentEmail, familyName, gradeLevel } = details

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
