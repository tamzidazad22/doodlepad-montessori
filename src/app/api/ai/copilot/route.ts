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
  buildQueryResponse,
  type CopilotSchoolContext,
  type ActionCard,
} from '@/lib/copilot/tools'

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
      admin.from('families').select('id, family_name, email, status').eq('school_id', schoolId).eq('status', 'active'),
      admin.from('school_classes').select('id, name, student_ids, guide_ids, archived').eq('school_id', schoolId).eq('archived', false),
      admin.from('curriculum_plans').select('id, title, subject_id, units').eq('school_id', schoolId),
      admin.from('invoices').select('id, amount, status').eq('school_id', schoolId),
    ])

    const school = schoolRes.data
    const families = (familiesRes.data || []).map((f) => ({
      id: f.id,
      name: f.family_name || f.email,
      email: f.email,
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

    // 3. Fallback to Gemini 2.0 Flash for complex natural language queries
    if (genAI) {
      try {
        const model = genAI.getGenerativeModel({ model: 'gemini-2.0-flash' })
        const prompt = `You are the Doodlepad Microschool Operator Copilot, an agentic AI assistant embedded in the school portal for School Admins and Lead Guides.
The operator's question is: "${userMessage}".
Current school status:
- School: ${context.schoolName}
- Families enrolled: ${context.families.length}
- Active classes: ${context.activeClasses.map((c) => c.name).join(', ') || 'None yet'}
- Curriculum plans: ${context.curriculumPlans.map((p) => p.title).join(', ') || 'None yet'}
- Unpaid invoices: ${context.unpaidInvoicesCount} ($${context.unpaidTotal})

Answer directly, professionally, and concisely in 2-4 sentences. If they want to perform an administrative action, advise them to use one of the action buttons.`

        const result = await model.generateContent(prompt)
        replyText = result.response.text()
      } catch (geminiError) {
        console.error('Gemini copilot query error:', geminiError)
        replyText = buildQueryResponse('overview', context).message
      }
    } else {
      replyText = buildQueryResponse('overview', context).message
    }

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
