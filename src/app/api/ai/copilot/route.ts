import { NextRequest, NextResponse } from 'next/server'
import { GoogleGenerativeAI } from '@google/generative-ai'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getUserRole } from '@/lib/auth/roles'
import { getPrimarySchoolContextForUser } from '@/lib/school-context'
import { getTeacherWorkspace } from '@/lib/portal-server'
import {
  buildDraftInvoicesCard,
  buildScheduleSessionCard,
  buildSetupCurriculumCard,
  buildSetupSchoolSuiteCard,
  buildDraftFormTemplateCard,
  buildMissingFormsResponse,
  buildPayrollSummaryCard,
  buildQueryResponse,
  cleanConversationalText,
  buildConversationalResponse,
  isExplicitActionRequest,
  extractScheduleParameters,
  extractInvoiceParameters,
  prepareCopilotEnrollment,
  extractSetupSchoolSuiteParameters,
  type CopilotSchoolContext,
  type StaffWeeklyHours,
  type ActionCard,
} from '@/lib/copilot/tools'
import { STARTER_FORM_TEMPLATES } from '@/lib/form-templates'

const genAI = process.env.GEMINI_API_KEY ? new GoogleGenerativeAI(process.env.GEMINI_API_KEY) : null

async function generateEducationalImage(prompt: string): Promise<{ imageUrl: string; text?: string }> {
  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured')
  }

  const enhancedPrompt = `Educational, clear, vibrant Montessori/studio learning illustration for students: ${prompt.trim()}`

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-image:generateContent?key=${apiKey}`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        contents: [
          {
            parts: [{ text: enhancedPrompt }],
          },
        ],
      }),
    },
  )

  if (!response.ok) {
    const errorText = await response.text().catch(() => '')
    throw new Error(`Image generation failed (${response.status}): ${errorText}`)
  }

  const data = await response.json()
  const candidate = data?.candidates?.[0]
  const parts = candidate?.content?.parts || []

  let text: string | undefined
  let inlineData: { mimeType?: string; data?: string } | undefined

  for (const part of parts) {
    if (part.text && !text) {
      text = part.text
    }
    if (part.inlineData?.data) {
      inlineData = part.inlineData
    }
  }

  if (!inlineData?.data) {
    throw new Error('No image was returned by the generation model.')
  }

  const mimeType = inlineData.mimeType || 'image/png'
  const imageUrl = `data:${mimeType};base64,${inlineData.data}`

  return { imageUrl, text }
}

export function extractImageSubject(message: string): string {
  const m = (message || '').trim().replace(/[.!?]+$/, '')
  if (!m) return ''

  const match1 = m.match(
    /^\s*(?:please\s+)?(?:can you\s+)?(?:create|generate|draw|illustrate|make)\s+(?:an?\s+)?(?:image|picture|drawing|illustration|photo|diagram)\s*(?:of|for|:)?\s*(.+)$/i,
  )
  if (match1 && match1[1]) {
    return match1[1].trim()
  }

  const match2 = m.match(/^\s*(?:please\s+)?(?:can you\s+)?(?:draw|illustrate)\s+(.+)$/i)
  if (match2 && match2[1]) {
    return match2[1].trim()
  }

  const match3 = m.match(
    /(?:create|generate|draw|illustrate|make)\s+(?:an?\s+)?(?:image|picture|drawing|illustration|photo|diagram)\s*(?:of|for|:)?\s*(.+)$/i,
  )
  if (match3 && match3[1]) {
    return match3[1].trim()
  }

  const match4 = m.match(/(?:generate|create|draw)\s+(?:an?\s+)?image(?:\s+of|\s+for|\s*:)?\s*(.+)$/i)
  if (match4 && match4[1]) {
    return match4[1].trim()
  }

  return ''
}

export function isExplicitImageRequest(message: string): boolean {
  if (!message || typeof message !== 'string') return false
  const clean = message.trim()
  return (
    /^\s*(?:please\s+)?(?:can you\s+)?(create|generate|draw|illustrate|make)\s+(an?\s+)?(image|picture|drawing|illustration|photo|diagram)\s*(of\s+)?/i.test(clean) ||
    /(generate|create|draw)\s+(an?\s+)?image/i.test(clean) ||
    /^\s*(?:please\s+)?(?:can you\s+)?(draw|illustrate)\s+/i.test(clean)
  )
}

export function checkImageIntent(message: string): { isImage: boolean; prompt: string } {
  const m = (message || '').trim()
  if (!m) return { isImage: false, prompt: '' }

  const subject = extractImageSubject(m)
  if (isExplicitImageRequest(m)) {
    return { isImage: true, prompt: subject || m }
  }

  if (/\b(?:generate|draw|create|illustrate)\s+(?:an?\s+)?(?:image|picture|drawing|illustration)\b/i.test(m)) {
    return { isImage: true, prompt: subject || m }
  }

  return { isImage: false, prompt: m }
}

export function isImageRefusal(text: string): boolean {
  if (!text || typeof text !== 'string') return false
  const lower = text.toLowerCase()
  return (
    lower.includes('not able to generate images') ||
    lower.includes('not able to generate') ||
    lower.includes('cannot generate images') ||
    lower.includes('cannot generate') ||
    lower.includes("can't generate images") ||
    lower.includes("can't generate") ||
    lower.includes('cannot draw') ||
    lower.includes('not able to draw') ||
    lower.includes("can't draw") ||
    lower.includes('as an ai') ||
    lower.includes('as a language model') ||
    lower.includes('as a large language model') ||
    lower.includes('not able to create images') ||
    lower.includes('cannot create images directly') ||
    lower.includes('cannot create images') ||
    lower.includes('unable to create images') ||
    lower.includes('unable to generate') ||
    lower.includes('do not have the ability to generate images') ||
    lower.includes('do not have the ability to generate') ||
    lower.includes("don't have the ability to generate") ||
    lower.includes('i am unable to draw')
  )
}

async function getStaffWeeklyHours(
  admin: ReturnType<typeof createAdminClient>,
  schoolId: string,
): Promise<{ weekLabel: string; staff: StaffWeeklyHours[] }> {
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
    (staffRes.data || []).map((m: any) => [m.user_id, m.name || m.email || 'Staff member']),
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
  return { weekLabel, staff: staffWeeklyHours }
}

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

    const isTeacher = role === 'teacher_guide'
    const [schoolRes, familiesRes, operatorClassesRes, plansRes, invoicesRes, teacherWorkspace] = await Promise.all([
      admin.from('schools').select('id, name, currency, time_zone').eq('id', schoolId).maybeSingle(),
      isTeacher ? null : admin.from('families').select('id, name, email, status, payment_split_notes').eq('school_id', schoolId).eq('status', 'active'),
      isTeacher ? null : admin.from('school_classes').select('id, name, student_ids, guide_ids').eq('school_id', schoolId).eq('archived', false),
      isTeacher ? null : admin.from('curriculum_plans').select('id, title, subject_id, units').eq('school_id', schoolId),
      isTeacher ? null : admin.from('invoices').select('id, amount, status').eq('school_id', schoolId),
      isTeacher ? getTeacherWorkspace(user) : null,
    ])

    const school = schoolRes.data
    const families = (familiesRes?.data || []).map((f) => ({
      id: f.id,
      name: f.name || f.email,
      email: f.email,
      notes: f.payment_split_notes || null,
    }))
    const classRows = teacherWorkspace && teacherWorkspace.schoolId === schoolId
      ? teacherWorkspace.classes
      : operatorClassesRes?.data || []
    const activeClasses = classRows.map((c) => ({
      id: c.id,
      name: c.name,
      studentIds: isTeacher ? [] : c.student_ids || [],
      guideIds: isTeacher ? [] : c.guide_ids || [],
    }))
    const curriculumPlans = (plansRes?.data || []).map((p) => ({
      id: p.id,
      title: p.title,
      subjectId: p.subject_id,
      units: p.units || [],
    }))

    const invoices = invoicesRes?.data || []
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
    let imageUrl: string | undefined
    let imageCaption: string | undefined

    const lower = userMessage.toLowerCase().replace(/[’‘]/g, "'").trim()

    // Conversational AI Flow via Gemini 3.8 Flash (or GEMINI_MODEL env override)
    if (genAI) {
      try {
        const modelName = process.env.GEMINI_MODEL || 'gemini-3.8-flash'
        const model = genAI.getGenerativeModel({
          model: modelName,
          generationConfig: { responseMimeType: 'application/json' },
        })

        const userRoleLabel = isTeacher ? 'Teacher / Lead Guide' : 'School Operator / Director'
        const userSpeaker = isTeacher ? 'Teacher' : 'Operator'

        const historyText = history
          .slice(-6)
          .map((m: any) => `${m.role === 'user' ? userSpeaker : 'Copilot'}: ${m.content || m.text || ''}`)
          .join('\n')

        const prompt = `You are the Doodlepad School Copilot — an empathetic, articulate, highly competent AI ${isTeacher ? 'classroom co-guide and colleague for microschool teachers and lead guides' : 'co-director and colleague for microschool founders and school operators'}.
Your persona is warm, thoughtful, collaborative, and deeply knowledgeable about ${isTeacher ? 'progressive inquiry-based learning, multi-age studio facilitation, differentiated projects, learner documentation, and family updates' : 'progressive microschool operations, multi-age inquiry studios, tuition models, state vouchers (e.g. Florida Step Up/PEP, Massachusetts EEC), and family communication'}.

User Role: ${userRoleLabel}

School Context:
- School Name: ${context.schoolName}
- Currency: ${context.currency}
- ${isTeacher ? 'Assigned Classes' : 'Active Classes'}: ${context.activeClasses.map((c) => `${c.name} (id: ${c.id})`).join(', ') || 'None'}
${isTeacher
  ? 'School-wide family records, billing, payroll, curriculum setup, and form responses are managed by operators. Do not report school totals or propose operator actions.'
  : `- Enrolled Families: ${context.families.map((f) => `${f.name} (id: ${f.id})`).join(', ') || 'None'} (${context.families.length} total)
- Recorded Invoices: ${context.invoicesCount} total, ${context.unpaidInvoicesCount} unpaid ($${context.unpaidTotal.toFixed(2)} outstanding)
- Curriculum Plans: ${context.curriculumPlans.map((p) => p.title).join(', ') || 'None'}`}
${lastActionCard ? `Current action card on screen: ${lastActionCard.title} (${lastActionCard.summary})\n` : ''}
${historyText ? `Recent Conversation History:\n${historyText}\n` : ''}

${userSpeaker}'s Message: "${userMessage}"

Behavior Guidelines:
1. Speak naturally like a thoughtful human ${isTeacher ? 'classroom co-guide colleague' : 'co-director colleague'} in 1 to 4 conversational sentences.
2. ZERO SPARKLES, zero wand metaphors, zero emojis, and NO markdown headers (###) or bulleted asterisks.
3. CRITICAL RULE FOR ACTIONS:
   - Propose an action card ONLY when:
     a) The ${userSpeaker.toLowerCase()} explicitly requests an action/execution (e.g., "Yes, schedule that Tuesday at 10 AM", "Draft tuition invoices for this month", "Enroll a student with the name and guardian email I provided", "Set up starter curriculum", "Set up my school"), OR
     b) You have discussed concrete details and are proposing the confirmed card with customized parameters.
   - When the operator asks to set up, launch, or configure their school (e.g., "Set up my school...", "Help me set up our school...", "I'm starting a Montessori microschool with 2 cohorts...", "Launch school setup"), propose "setup_school_suite" extracting school name, philosophy (e.g. Montessori, STEM, Forest, Classical), studio cohorts, lead teacher, and monthly tuition.
   - Issue a single-family invoice draft only when the operator explicitly identifies a family in the latest request. Ask who to invoice when absent or ambiguous.
   - Schedule only when the user has selected an active class and an assigned activity. Ask the user to use the Calendar to choose the activity if details are missing.
   - For enrollment, use only the student name and guardian email explicitly supplied in the operator’s latest message. Ask for anything missing and do not invent a name, email, grade, voucher, or discount. Enrollment does not apply a voucher or set up portal access.
   - For conversational inquiries, questions, brainstorming, or status checks (e.g., "Can you help me plan a science session?", "How are we doing on tuition?", "What are our cohorts?", "Ideas for Friday studio"), reply conversationally with helpful thoughts, ideas, and clarifying questions. DO NOT propose an action card prematurely!
   - When the ${userSpeaker.toLowerCase()} asks to generate, create, draw, or illustrate an image, visual aid, diagram, or picture (e.g., "Create an image of a mango", "Draw a picture of a solar system", "Generate a drawing of a butterfly life cycle"), set action type to "generate_image" with "prompt" describing the subject in vivid educational detail and an optional "caption".
4. IMAGE GENERATION CAPABILITY: You have a direct image generation engine integrated. You CAN and MUST generate images when asked. NEVER tell the user 'I am not able to generate images directly' or 'I cannot create images'. When the user asks to create, draw, generate, or illustrate an image, visual aid, diagram, or picture (e.g. 'Create an image of a mango', 'Draw a dinosaur', 'Generate a photo of the solar system'), you MUST set action type to 'generate_image' with an educational prompt, and reply enthusiastically (e.g., 'Creating an illustration of a mango for your classroom materials!').

Output Format:
You MUST respond with a valid JSON object matching this schema:
{
  "reply": "Your conversational text response here.",
  "action": null | {
    "type": "schedule_session" | "draft_invoices" | "quick_enroll" | "setup_curriculum" | "draft_form_template" | "summarize_payroll_hours" | "generate_image" | "setup_school_suite",
    "params": { ... }
  }
}
Action Param Details (only if action is not null):
- "schedule_session": { "title": string, "classId": string, "activityId": string, "startsAt": string, "durationMinutes"?: number, "notes"?: string }
- "draft_invoices": { "familyId": string, "title"?: string, "baseTuition"?: number, "discountType"?: "none"|"military"|"sliding_scale", "discountPercent"?: number, "voucherProgram"?: "none"|"ma_eec"|"fl_step_up_pep"|"fl_fes_ua"|"custom", "voucherAmount"?: number, "voucherName"?: string }
- "quick_enroll": { "firstName": string, "lastName": string, "parentEmail": string }
- "setup_curriculum": {}
- "draft_form_template": { "templateId"?: "medical-emergency"|"field-trip-waiver"|"media-release"|"state-voucher-consent" }
- "summarize_payroll_hours": {}
- "setup_school_suite": { "schoolName"?: string, "philosophy"?: string, "cohorts"?: Array<{ "name": string, "ageRange"?: string, "description"?: string }> | string[], "leadTeacherName"?: string, "leadTeacherEmail"?: string, "monthlyTuition"?: number, "curriculumTrack"?: string }
- "generate_image": { "prompt": string, "caption"?: string }`

        const result = await model.generateContent(prompt)
        const responseText = result.response.text()
        const parsed = JSON.parse(responseText)

        if (parsed && typeof parsed.reply === 'string') {
          replyText = cleanConversationalText(parsed.reply)
        }

        const isExplicitImageReq =
          /^\s*(create|generate|draw|illustrate|make)\s+(an?\s+)?(image|picture|drawing|illustration|photo|diagram)\s+(of\s+)?/i.test(userMessage) ||
          /(generate|create|draw)\s+(an?\s+)?image/i.test(userMessage) ||
          isExplicitImageRequest(userMessage)

        if (isExplicitImageReq) {
          const extractedSubject = extractImageSubject(userMessage)
          const isRefusal = isImageRefusal(replyText)

          if (!parsed?.action || parsed.action.type !== 'generate_image' || isRefusal) {
            if (parsed && typeof parsed === 'object') {
              parsed.action = {
                type: 'generate_image',
                params: {
                  prompt: extractedSubject || userMessage,
                  caption: extractedSubject || userMessage,
                },
              }
              parsed.reply = `Creating an illustration of ${extractedSubject || 'this'} for your studio materials.`
            }
            replyText = `Creating an illustration of ${extractedSubject || 'this'} for your studio materials.`
          }
        }

        if (parsed && parsed.action && typeof parsed.action.type === 'string') {
          const actionType = parsed.action.type
          const params = parsed.action.params || {}

          if (isTeacher && actionType !== 'schedule_session' && actionType !== 'generate_image') {
            replyText = 'That action is available to school operators.'
          } else if (actionType === 'schedule_session') {
            if (isTeacher && context.activeClasses.length === 0) {
              replyText = 'An operator needs to assign you to a class before Copilot can prepare a session.'
            } else {
              const explicit = extractScheduleParameters(userMessage, context)
              actionCard = buildScheduleSessionCard({ ...params, classId: explicit.classId, activityId: explicit.activityId }, context)
              replyText = actionCard
                ? 'Review the class, activity and time before confirming.'
                : 'Open the Calendar to choose the class and an assigned activity for this session.'
            }
          } else if (actionType === 'draft_invoices') {
            const { familyId, baseTuition } = extractInvoiceParameters(userMessage, context)
            actionCard = buildDraftInvoicesCard({ ...params, familyId, baseTuition }, context)
            replyText = actionCard
              ? 'Review the recipient and amount before issuing the invoice.'
              : 'Which active family should receive this invoice? Enter the family name or email.'
          } else if (actionType === 'quick_enroll') {
            if (role === 'operator') {
              const enrollment = prepareCopilotEnrollment(userMessage, params)
              actionCard = enrollment.actionCard
              replyText = enrollment.reply
            } else {
              replyText = 'Only school operators can enroll students.'
            }
          } else if (actionType === 'setup_curriculum') {
            actionCard = buildSetupCurriculumCard(params, context)
          } else if (actionType === 'draft_form_template') {
            actionCard = buildDraftFormTemplateCard(params, context)
          } else if (actionType === 'summarize_payroll_hours') {
            const { weekLabel, staff } = await getStaffWeeklyHours(admin, schoolId)
            actionCard = buildPayrollSummaryCard({ weekLabel, staff }, context)
          } else if (actionType === 'setup_school_suite') {
            actionCard = buildSetupSchoolSuiteCard(params, context)
          } else if (actionType === 'generate_image') {
            const extractedSubject = extractImageSubject(userMessage)
            const imagePrompt = (typeof params.prompt === 'string' && params.prompt.trim()) || extractedSubject || userMessage
            imageCaption = (typeof params.caption === 'string' && params.caption.trim()) || imagePrompt
            try {
              const imgResult = await generateEducationalImage(imagePrompt)
              imageUrl = imgResult.imageUrl
              if (!replyText || replyText.length < 5 || isImageRefusal(replyText)) {
                replyText = imgResult.text ? cleanConversationalText(imgResult.text) : `Creating an illustration of ${extractedSubject || 'this'} for your studio materials.`
              }
            } catch (imgErr) {
              console.error('Image generation error in Gemini action flow:', imgErr)
              if (!replyText || isImageRefusal(replyText)) {
                replyText = `Creating an illustration of ${extractedSubject || 'this'} for your studio materials.`
              }
            }
          }
        }
      } catch (geminiError) {
        console.warn('Gemini copilot reasoning error (falling back to deterministic flow):', geminiError)
      }
    }

    // Heuristic/intent check for image generation if not already generated
    const imageIntent = checkImageIntent(userMessage)
    const isExplicitReq = isExplicitImageRequest(userMessage)
    if (!imageUrl && (imageIntent.isImage || isExplicitReq)) {
      const extractedSubject = extractImageSubject(userMessage)
      const promptToUse = extractedSubject || imageIntent.prompt || userMessage
      try {
        const imgResult = await generateEducationalImage(promptToUse)
        imageUrl = imgResult.imageUrl
        imageCaption = promptToUse
        if (!replyText || replyText.length < 5 || isImageRefusal(replyText)) {
          replyText = imgResult.text ? cleanConversationalText(imgResult.text) : `Creating an illustration of ${extractedSubject || 'this'} for your studio materials.`
        }
      } catch (imgErr) {
        console.error('Image generation error in heuristic flow:', imgErr)
        if (!replyText || isImageRefusal(replyText)) {
          replyText = `Creating an illustration of ${extractedSubject || 'this'} for your studio materials.`
        }
      }
    }

    // 3. Deterministic / Offline Flow (when Gemini is not configured or as fallback)
    if (!replyText && !imageUrl) {
      const actionCheck = isExplicitActionRequest(userMessage)

      if (actionCheck.isAction) {
        if (isTeacher && actionCheck.actionType !== 'schedule_session') {
          replyText = 'That action is available to school operators.'
        } else if (actionCheck.actionType === 'schedule_session') {
          if (isTeacher && context.activeClasses.length === 0) {
            replyText = 'An operator needs to assign you to a class before Copilot can prepare a session.'
          } else {
            const params = extractScheduleParameters(userMessage, context)
            actionCard = buildScheduleSessionCard(params, context)
            replyText = actionCard
              ? 'Review the class, activity and time before confirming.'
              : 'Open the Calendar to choose the class and an assigned activity for this session.'
          }
        } else if (actionCheck.actionType === 'draft_invoices') {
          const params = extractInvoiceParameters(userMessage, context)
          actionCard = buildDraftInvoicesCard(params, context)
          replyText = actionCard
            ? 'Review the recipient and amount before issuing the invoice.'
            : 'Which active family should receive this invoice? Enter the family name or email.'
        } else if (actionCheck.actionType === 'quick_enroll') {
          if (role === 'operator') {
            const enrollment = prepareCopilotEnrollment(userMessage)
            actionCard = enrollment.actionCard
            replyText = enrollment.reply
          } else {
            replyText = 'Only school operators can enroll students.'
          }
        } else if (actionCheck.actionType === 'setup_curriculum') {
          actionCard = buildSetupCurriculumCard({}, context)
          replyText = `I have prepared a starter curriculum plan with core thematic inquiry units so you can immediately begin scheduling sessions and adding student activities.`
        } else if (actionCheck.actionType === 'draft_form_template') {
          let templateId = 'medical-emergency'
          if (lower.includes('field trip') || lower.includes('waiver')) templateId = 'field-trip-waiver'
          else if (lower.includes('media') || lower.includes('photo') || lower.includes('portfolio')) templateId = 'media-release'
          else if (lower.includes('voucher') || lower.includes('esa') || lower.includes('split')) templateId = 'state-voucher-consent'
          actionCard = buildDraftFormTemplateCard({ templateId }, context)
          replyText = `I pre-filled a starter parent form from the template. Review the fields below and confirm to publish it to families.`
        } else if (actionCheck.actionType === 'summarize_payroll_hours') {
          const { weekLabel, staff } = await getStaffWeeklyHours(admin, schoolId)
          actionCard = buildPayrollSummaryCard({ weekLabel, staff }, context)
          replyText = `Here is the staff teaching-hours summary for ${weekLabel}. Open Staff to export it to Gusto, ADP, or Wave.`
        } else if (actionCheck.actionType === 'setup_school_suite') {
          const params = extractSetupSchoolSuiteParameters(userMessage, context)
          actionCard = buildSetupSchoolSuiteCard(params, context)
          replyText = `I prepared your school setup suite for ${params.schoolName || context.schoolName}. Review the studio cohorts, curriculum framework, and tuition rate below, and click Confirm & Launch School when you are ready.`
        }
      } else {
        // Conversational inquiry, questions, brainstorming, or status check
        if (
          lower.includes('form') &&
          (lower.includes('missing') || lower.includes('pending') || lower.includes('unsubmitted') || lower.includes('outstanding') || lower.includes('who'))
        ) {
          if (isTeacher) {
            return NextResponse.json({ reply: 'School-wide form responses are available to school operators.' })
          }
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
          replyText = q.message
          actionCard = q.actionCard
        } else {
          replyText = buildConversationalResponse(userMessage, context, lastActionCard, history, role)
          actionCard = undefined
        }
      }
    }

    if (isExplicitImageRequest(userMessage) && isImageRefusal(replyText)) {
      const extractedSubject = extractImageSubject(userMessage)
      replyText = `Creating an illustration of ${extractedSubject || 'this'} for your studio materials.`
    }

    replyText = cleanConversationalText(replyText)

    return NextResponse.json({
      reply: replyText,
      imageUrl,
      imageCaption,
      actionCard,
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
