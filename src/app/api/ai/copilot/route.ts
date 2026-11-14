import { NextRequest, NextResponse } from 'next/server'
import { GoogleGenerativeAI } from '@google/generative-ai'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getUserRole } from '@/lib/auth/roles'
import { getPrimarySchoolContextForUser } from '@/lib/school-context'
import {
  buildDraftInvoicesCard,
  buildScheduleSessionCard,
  buildEnrollStudentCard,
  buildSetupCurriculumCard,
  buildDraftFormTemplateCard,
  buildMissingFormsResponse,
  buildPayrollSummaryCard,
  buildQueryResponse,
  cleanConversationalText,
  buildConversationalResponse,
  type CopilotSchoolContext,
  type StaffWeeklyHours,
  type ActionCard,
} from '@/lib/copilot/tools'
import { STARTER_FORM_TEMPLATES } from '@/lib/form-templates'

const genAI = process.env.GEMINI_API_KEY ? new GoogleGenerativeAI(process.env.GEMINI_API_KEY) : null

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
    const userMessage: string = (body.message || body.prompt || '').trim()
    const history = Array.isArray(body.history)
      ? body.history
      : Array.isArray(body.messages)
      ? body.messages
      : []
    const lastActionCard: ActionCard | undefined = body.lastActionCard || undefined

    if (!userMessage) {
      return NextResponse.json({ error: 'Please enter a message or command.' }, { status: 400 })
    }

    // 1. Load active school context for the user
    const admin = createAdminClient()
    const { schoolId } = await getPrimarySchoolContextForUser(user, role)

    if (!schoolId) {
      return NextResponse.json(
        {
          reply: 'No active school was found. Please set up your school in Settings first.',
        },
        { status: 200 },
      )
    }

    const [schoolRes, familiesRes, classesRes, plansRes, invoicesRes] = await Promise.all([
      admin.from('schools').select('id, name, currency, time_zone').eq('id', schoolId).maybeSingle(),
      admin.from('families').select('id, name, email, status, payment_split_notes').eq('school_id', schoolId).eq('status', 'active'),
      admin.from('school_classes').select('id, name, student_ids, guide_ids, archived').eq('school_id', schoolId).eq('archived', false),
      admin.from('curriculum_plans').select('id, title, subject_id, units').eq('school_id', schoolId),
      admin.from('invoices').select('id, amount, status').eq('school_id', schoolId),
    ])

    const school = schoolRes.data
    const families = (familiesRes.data || []).map((f: any) => ({
      id: f.id,
      name: f.name || f.email,
      email: f.email,
      notes: f.notes || f.payment_split_notes || null,
    }))
    const activeClasses = (classesRes.data || []).map((c) => ({
      id: c.id,
      name: c.name,
      studentIds: c.student_ids || [],
      guideIds: c.guide_ids || [],
    }))
    const curriculumPlans = (plansRes.data || []).map((p) => ({
      id: p.id,
      title: p.title,
      subjectId: p.subject_id,
      units: p.units || [],
    }))

    const invoices = invoicesRes.data || []
    const unpaidInvoices = invoices.filter((i) => i.status === 'sent')
    const unpaidTotal = unpaidInvoices.reduce((sum, i) => sum + Number(i.amount || 0), 0)

    const context: CopilotSchoolContext = {
      schoolId,
      schoolName: school?.name || 'Microschool',
      currency: school?.currency || 'USD',
      timeZone: school?.time_zone || 'America/New_York',
      families,
      activeClasses,
      curriculumPlans,
      invoicesCount: invoices.length,
      unpaidInvoicesCount: unpaidInvoices.length,
      unpaidTotal: Math.round(unpaidTotal * 100) / 100,
    }

    // 2. Intent Detection & Gemini Reasoning
    let replyText = ''
    let actionCard: ActionCard | undefined

    const lower = userMessage.toLowerCase()

    // Fast-path / high-confidence pattern matching for common operator commands
    if (lower.includes('test student login') || lower.includes('how to test student') || lower.includes('student portal')) {
      const q = buildQueryResponse('student_testing', context)
      return NextResponse.json({ reply: q.message, actionCard: q.actionCard, schoolContext: context })
    }

    if (lower.includes('readiness') || lower.includes('waiver') || lower.includes('check school')) {
      const q = buildQueryResponse('readiness', context)
      return NextResponse.json({ reply: q.message, actionCard: q.actionCard, schoolContext: context })
    }

    if (lower.includes('starter curriculum') || lower.includes('setup curriculum') || (lower.includes('curriculum') && lower.includes('new school'))) {
      actionCard = buildSetupCurriculumCard({}, context)
      replyText = `I have prepared a starter curriculum plan with core thematic inquiry units so you can immediately begin scheduling sessions and adding student activities.`
      return NextResponse.json({ reply: replyText, actionCard, schoolContext: context })
    }

    if (lower.includes('tuition') || lower.includes('invoice') || lower.includes('sliding') || lower.includes('voucher') || lower.includes('billing')) {
      // Determine sliding scale and voucher parameters from text
      let voucherProgram: 'none' | 'ma_eec' | 'fl_step_up_pep' | 'fl_fes_ua' | 'custom' = 'none'
      let voucherAmount = 0
      let voucherName = ''

      if (lower.includes('massachusetts') || lower.includes('eec')) {
        voucherProgram = 'ma_eec'
        voucherAmount = 650
        voucherName = 'Massachusetts EEC State Childcare Voucher'
      } else if (lower.includes('step up') || lower.includes('pep')) {
        voucherProgram = 'fl_step_up_pep'
        voucherAmount = 750
        voucherName = 'Florida Step Up / PEP Scholarship'
      } else if (lower.includes('voucher') || lower.includes('scholarship')) {
        voucherProgram = 'custom'
        voucherAmount = 500
        voucherName = 'State Voucher Remittance Credit'
      }

      let discountPercent = 0
      let discountType: 'none' | 'military' | 'sliding_scale' = 'none'
      if (lower.includes('military')) {
        discountType = 'military'
        discountPercent = 10
      } else if (lower.includes('sliding') || lower.includes('tier')) {
        discountType = 'sliding_scale'
        discountPercent = 20
      }

      actionCard = buildDraftInvoicesCard(
        {
          baseTuition: 1000,
          period: 'monthly',
          discountType,
          discountPercent,
          voucherProgram,
          voucherAmount,
          voucherName,
          title: `Monthly Tuition & Care (${new Date().toLocaleString('en-US', { month: 'long', year: 'numeric' })})`,
        },
        context,
      )

      replyText = `I calculated the monthly tuition draft with ${discountPercent > 0 ? `${discountPercent}% sliding-scale discount` : 'standard rates'}${voucherAmount > 0 ? ` and -$${voucherAmount} state voucher deduction` : ''}. Review the action card below and click Confirm to issue.`
      return NextResponse.json({ reply: replyText, actionCard, schoolContext: context })
    }

    if (lower.includes('schedule') && (lower.includes('session') || lower.includes('tutoring') || lower.includes('class'))) {
      actionCard = buildScheduleSessionCard(
        {
          title: lower.includes('math') ? 'Math & Logic Studio' : 'Interdisciplinary Inquiry Session',
          durationMinutes: 60,
          meetingUrl: 'https://meet.google.com/new',
        },
        context,
      )
      replyText = `I prepared a new session schedule for your active cohort with an attached Google Meet room. Confirm below to add it to the school calendar.`
      return NextResponse.json({ reply: replyText, actionCard, schoolContext: context })
    }

    if (lower.includes('enroll') && (lower.includes('student') || lower.includes('child'))) {
      actionCard = buildEnrollStudentCard(
        {
          firstName: 'Maya',
          lastName: 'Lin',
          parentEmail: 'parent.lin@example.com',
          gradeLevel: 'Grade 4 (Elementary Studio)',
          slidingScaleTier: 'Tier 2 Indexed (20% reduction)',
          voucherProgram: 'Florida Step Up / PEP Scholarship',
          voucherAmount: 750,
        },
        context,
      )
      replyText = `I prepared the quick enrollment record for Maya Lin with active scholarship voucher tracking and parent portal credentials.`
      return NextResponse.json({ reply: replyText, actionCard, schoolContext: context })
    }

    // Draft a specific starter parent form template on request.
    if ((lower.includes('draft') || lower.includes('create') || lower.includes('set up')) && lower.includes('form')) {
      let templateId = 'medical-emergency'
      if (lower.includes('field trip') || lower.includes('waiver')) templateId = 'field-trip-waiver'
      else if (lower.includes('media') || lower.includes('photo') || lower.includes('portfolio')) templateId = 'media-release'
      else if (lower.includes('voucher') || lower.includes('esa') || lower.includes('split')) templateId = 'state-voucher-consent'
      else if (lower.includes('medical') || lower.includes('allergy') || lower.includes('emergency')) templateId = 'medical-emergency'

      actionCard = buildDraftFormTemplateCard({ templateId }, context)
      replyText = `I pre-filled a starter parent form from the template. Review the fields below and confirm to publish it to families.`
      return NextResponse.json({ reply: replyText, actionCard, schoolContext: context })
    }

    // Summarize pending / unsubmitted parent forms across the roster.
    if (lower.includes('form') && (lower.includes('missing') || lower.includes('pending') || lower.includes('unsubmitted') || lower.includes('outstanding') || lower.includes('who') || lower.includes('check'))) {
      const [studentsRes, formsRes] = await Promise.all([
        admin.from('students').select('id, first_name, last_name, parent_email, status').eq('school_id', schoolId).eq('status', 'active'),
        admin.from('forms').select('id, title, status, form_responses(student_id, parent_email)').eq('school_id', schoolId),
      ])

      const rawStudents = studentsRes.data || []
      const students = rawStudents.map((s) => ({
        id: s.id,
        name: `${s.first_name || ''} ${s.last_name || ''}`.trim(),
      }))

      const titleToKey = new Map(STARTER_FORM_TEMPLATES.map((t) => [t.title.toLowerCase(), t.id]))
      const formSubmissions: Array<{ studentId: string; templateKey: string }> = []
      for (const form of formsRes.data || []) {
        const key = titleToKey.get(String(form.title || '').toLowerCase())
        if (!key) continue
        for (const response of (form.form_responses || []) as Array<{ student_id: string | null; parent_email?: string | null }>) {
          if (response.student_id) {
            formSubmissions.push({ studentId: response.student_id, templateKey: key })
          } else if (response.parent_email) {
            const emailLower = response.parent_email.toLowerCase()
            for (const s of rawStudents) {
              if (s.parent_email && s.parent_email.toLowerCase() === emailLower) {
                formSubmissions.push({ studentId: s.id, templateKey: key })
              }
            }
          }
        }
      }

      const q = buildMissingFormsResponse({ ...context, students, formSubmissions })
      return NextResponse.json({ reply: q.message, actionCard: q.actionCard, schoolContext: context })
    }

    // Summarize weekly staff teaching hours and estimated gross pay for payroll.
    if ((lower.includes('payroll') || lower.includes('staff hour') || lower.includes('teaching hour') || (lower.includes('hours') && lower.includes('staff')))) {
      const now = new Date()
      const dayOfWeek = (now.getUTCDay() + 6) % 7 // days since Monday
      const weekStart = new Date(now)
      weekStart.setUTCDate(now.getUTCDate() - dayOfWeek)
      weekStart.setUTCHours(0, 0, 0, 0)
      const weekEnd = new Date(weekStart)
      weekEnd.setUTCDate(weekStart.getUTCDate() + 7)

      const [sessionsRes, staffRes] = await Promise.all([
        admin
          .from('learning_sessions')
          .select('starts_at, ends_at, guide_ids, status')
          .eq('school_id', schoolId)
          .gte('starts_at', weekStart.toISOString())
          .lt('starts_at', weekEnd.toISOString()),
        admin.from('staff_members').select('user_id, name, email').eq('school_id', schoolId),
      ])

      const staffByUserId = new Map(
        (staffRes.data || []).map((m) => [m.user_id, m.name || m.email || 'Staff member']),
      )
      const hoursByGuide = new Map<string, number>()
      for (const session of sessionsRes.data || []) {
        if (session.status === 'cancelled') continue
        const start = Date.parse(session.starts_at)
        const end = Date.parse(session.ends_at)
        if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) continue
        const hours = (end - start) / 3600000
        for (const guideId of (session.guide_ids || []) as string[]) {
          hoursByGuide.set(guideId, (hoursByGuide.get(guideId) || 0) + hours)
        }
      }

      const staffWeeklyHours: StaffWeeklyHours[] = [...hoursByGuide.entries()]
        .map(([guideId, hours]) => ({
          staffId: guideId,
          name: staffByUserId.get(guideId) || 'Staff member',
          role: 'Teacher-Guide',
          hours: Math.round(hours * 100) / 100,
        }))
        .sort((a, b) => b.hours - a.hours)

      const weekLabel = `the week of ${weekStart.toISOString().slice(0, 10)}`
      actionCard = buildPayrollSummaryCard({ weekLabel, staff: staffWeeklyHours }, context)
      replyText = `Here is the staff teaching-hours summary for ${weekLabel}. Open Staff to export it to Gusto, ADP, or Wave.`
      return NextResponse.json({ reply: replyText, actionCard, schoolContext: context })
    }

    // 3. Natural language queries & conversational fallback
    if (genAI) {
      try {
        const model = genAI.getGenerativeModel({ model: 'gemini-2.0-flash' })
        const historyText = history
          .slice(-4)
          .map((m: any) => `${m.role === 'user' ? 'Operator' : 'Copilot'}: ${m.content || m.text || ''}`)
          .join('\n')

        const prompt = `You are the Doodlepad Microschool Operator Copilot, a calm, helpful AI colleague assisting school admins and lead guides.
The operator says: "${userMessage}".
${historyText ? `Recent conversation:\n${historyText}\n` : ''}
${lastActionCard ? `Current action card on screen: ${lastActionCard.title} (${lastActionCard.summary})\n` : ''}
School context:
- School: ${context.schoolName}
- Families: ${context.families.length}
- Classes: ${context.activeClasses.map((c) => c.name).join(', ') || 'None'}
- Unpaid invoices: ${context.unpaidInvoicesCount} ($${context.unpaidTotal})

Rules for your response:
1. Speak naturally like a human colleague in 1 to 3 plain conversational sentences.
2. DO NOT use markdown headers (###), bold asterisks (**), bulleted lists, or emojis/sparkles.
3. If they ask about the current action card or follow up on a previous action, explain it directly and simply.
4. Keep it concise, direct, and conversational.`

        const result = await model.generateContent(prompt)
        replyText = cleanConversationalText(result.response.text())
      } catch (geminiError) {
        console.warn('Gemini copilot query error (using smart conversational fallback):', geminiError)
        replyText = buildConversationalResponse(userMessage, context, lastActionCard, history)
      }
    } else {
      replyText = buildConversationalResponse(userMessage, context, lastActionCard, history)
    }

    replyText = cleanConversationalText(replyText)

    return NextResponse.json({
      reply: replyText,
      actionCard,
      schoolContext: context,
    })
  } catch (error) {
    console.error('Copilot API error:', error)
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : 'The copilot encountered an error. Please try again.',
      },
      { status: 500 },
    )
  }
}
