import { NextRequest, NextResponse } from 'next/server'
import { GoogleGenerativeAI } from '@google/generative-ai'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getUserRole } from '@/lib/auth/roles'
import { getSchoolIdForTeachingUser } from '@/lib/staff'

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!)

export async function POST(req: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const role = getUserRole(user)
  if (role !== 'operator' && role !== 'teacher_guide') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const body = await req.json()
  const { subject, gradeLevels, duration, philosophy, topic, additionalNotes } = body

  const prompt = `You are an expert curriculum designer for a microschool. Generate a detailed, ready-to-teach lesson plan.

Subject: ${subject}
Topic: ${topic}
Grade Levels: ${gradeLevels.join(', ')}
Duration: ${duration} minutes
Teaching Philosophy: ${philosophy}
${additionalNotes ? `Additional Notes: ${additionalNotes}` : ''}

Return ONLY a valid JSON object with this exact structure (no markdown, no code blocks, just raw JSON):
{
  "title": "Lesson title",
  "objectives": ["objective 1", "objective 2", "objective 3"],
  "materials": ["item 1", "item 2"],
  "introduction": "5-10 minute hook/opening activity description",
  "main_activity": "Detailed main lesson activity (15-25 minutes)",
  "differentiation": {
    ${gradeLevels.map((g: string) => `"${g}": "Specific adaptations for ${g}"`).join(',\n    ')}
  },
  "assessment": "How to assess student understanding",
  "homework": "Optional homework or extension activity",
  "discussion_prompts": ["prompt 1", "prompt 2"],
  "worksheet_ideas": ["idea 1", "idea 2"]
}

Be specific, practical, and aligned to the ${philosophy} teaching philosophy. Make it immediately usable.`

  try {
    const modelName = process.env.GEMINI_MODEL || 'gemini-3.8-flash'
    const model = genAI.getGenerativeModel({ model: modelName })
    const result = await model.generateContent(prompt)
    const text = result.response.text()

    // Strip markdown code blocks if present
    const cleaned = text.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim()
    const jsonMatch = cleaned.match(/\{[\s\S]*\}/)
    if (!jsonMatch) throw new Error('No JSON found in response')

    const lessonData = JSON.parse(jsonMatch[0])

    const schoolId = await getSchoolIdForTeachingUser(user, role)
    let savedLesson = null

    if (schoolId) {
      const admin = createAdminClient()
      const { data } = await admin.from('lesson_plans').insert({
        school_id: schoolId,
        title: lessonData.title,
        subject,
        grade_levels: gradeLevels,
        duration_minutes: parseInt(duration),
        objectives: lessonData.objectives,
        materials: lessonData.materials,
        introduction: lessonData.introduction,
        main_activity: lessonData.main_activity,
        differentiation: lessonData.differentiation,
        assessment: lessonData.assessment,
        homework: lessonData.homework,
        notes: JSON.stringify({
          discussion_prompts: lessonData.discussion_prompts,
          worksheet_ideas: lessonData.worksheet_ideas,
        }),
        ai_generated: true,
      }).select().single()
      savedLesson = data
    }

    return NextResponse.json({ lessonPlan: lessonData, savedLesson })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    console.error('Gemini lesson plan error:', message)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
