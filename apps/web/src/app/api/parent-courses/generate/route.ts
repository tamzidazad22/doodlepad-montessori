import { NextRequest, NextResponse } from 'next/server'
import { GoogleGenerativeAI } from '@google/generative-ai'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { getUserRole } from '@/lib/auth/roles'
import { getPrimarySchoolIdForUser } from '@/lib/school-context'

export const maxDuration = 60

const VALID_TOPICS = [
  'Philosophy & Principles',
  'Prepared Environment',
  'Three-Period Lesson',
  'Sensitive Periods',
  'Practical Life',
  'Sensorial',
  'Language & Literacy',
  'Mathematics',
  'Cultural Studies',
  'Social-Emotional Development',
  'Parent Partnership',
  'Observation',
  'Other',
]

export async function POST(req: NextRequest) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const role = getUserRole(user)
  if (role !== 'operator') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  const schoolId = await getPrimarySchoolIdForUser(user, role)
  if (!schoolId) return NextResponse.json({ error: 'School not linked' }, { status: 400 })

  let body: { prompt?: unknown; status?: unknown }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 })
  }

  const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : ''
  if (!prompt || prompt.length > 2000) {
    return NextResponse.json({ error: 'Prompt is required.' }, { status: 400 })
  }

  if (!process.env.GEMINI_API_KEY) {
    return NextResponse.json(
      { error: 'AI course generation is currently unavailable. Please configure GEMINI_API_KEY.' },
      { status: 503 },
    )
  }

  try {
    const model = new GoogleGenerativeAI(process.env.GEMINI_API_KEY).getGenerativeModel({
      model: process.env.GEMINI_MODEL || process.env.CURRICULUM_AI_MODEL || 'gemini-2.5-flash',
      generationConfig: { responseMimeType: 'application/json', maxOutputTokens: 8192 },
    })

    const result = await model.generateContent(
      `You are an expert Montessori educator creating a parent education course. Generate a complete, structured parent education course based on this operator request: "${prompt}".

Return ONLY valid JSON (no markdown, no explanation) in this exact format:
{
  "title": "Course title (max 120 chars)",
  "description": "Concise course overview, 1-3 sentences",
  "montessori_topics": ["one or more from: Philosophy & Principles, Prepared Environment, Three-Period Lesson, Sensitive Periods, Practical Life, Sensorial, Language & Literacy, Mathematics, Cultural Studies, Social-Emotional Development, Parent Partnership, Observation, Other"],
  "modules": [
    {
      "title": "Module Title",
      "description": "Module overview sentence",
      "materials": [
        {
          "type": "article",
          "title": "Article Title",
          "content": "Rich markdown text with practical Montessori guidance for parents at home. Use clear headings (##), bullet points, and actionable tips. At least 300 words."
        },
        {
          "type": "quiz",
          "title": "Checkpoint Quiz",
          "questions": [
            {
              "question": "Question text?",
              "options": ["Option A", "Option B", "Option C", "Option D"],
              "correct_index": 0
            }
          ]
        }
      ]
    }
  ]
}

Generate 3-5 modules. Each module should have 1 article and 1 quiz. The montessori_topics array must only contain values from the exact list above. All text must be parent-friendly, practical, and grounded in Montessori philosophy.`,
    )

    const generated = JSON.parse(result.response.text())
    const filteredTopics = (generated.montessori_topics || []).filter((t: string) =>
      VALID_TOPICS.includes(t),
    )

    const admin = createAdminClient()

    const { data: course, error: courseError } = await admin
      .from('parent_courses')
      .insert({
        school_id: schoolId,
        title: (generated.title as string)?.slice(0, 120) || 'Untitled Course',
        description: (generated.description as string) || null,
        montessori_topics: filteredTopics,
        status: body.status === 'draft' ? 'draft' : 'published',
        created_by: user.id,
      })
      .select()
      .single()

    if (courseError) throw courseError

    const modules: unknown[] = Array.isArray(generated.modules) ? generated.modules : []
    for (let idx = 0; idx < modules.length; idx++) {
      const mod = modules[idx] as {
        title?: string
        description?: string
        materials?: unknown[]
      }

      const { data: moduleRecord, error: moduleError } = await admin
        .from('parent_modules')
        .insert({
          course_id: course.id,
          school_id: schoolId,
          title: (mod.title as string) || `Module ${idx + 1}`,
          description: (mod.description as string) || null,
          sort_order: idx,
        })
        .select()
        .single()

      if (moduleError) throw moduleError

      const materials: unknown[] = Array.isArray(mod.materials) ? mod.materials : []
      for (let mIdx = 0; mIdx < materials.length; mIdx++) {
        const mat = materials[mIdx] as {
          type?: string
          title?: string
          content?: string
          questions?: unknown[]
        }

        const { data: materialRecord, error: materialError } = await admin
          .from('parent_materials')
          .insert({
            module_id: moduleRecord.id,
            school_id: schoolId,
            type: mat.type === 'quiz' ? 'quiz' : 'article',
            title: (mat.title as string) || 'Untitled',
            content: (mat.content as string) || null,
            video_url: null,
            sort_order: mIdx,
          })
          .select()
          .single()

        if (materialError) throw materialError

        if (mat.type === 'quiz' && Array.isArray(mat.questions) && mat.questions.length > 0) {
          for (let qIdx = 0; qIdx < mat.questions.length; qIdx++) {
            const q = mat.questions[qIdx] as {
              question?: string
              options?: string[]
              correct_index?: number
            }
            await admin.from('parent_quiz_questions').insert({
              material_id: materialRecord.id,
              question: (q.question as string) || '',
              options: Array.isArray(q.options) ? q.options : [],
              correct_index: typeof q.correct_index === 'number' ? q.correct_index : 0,
              sort_order: qIdx,
            })
          }
        }
      }
    }

    return NextResponse.json({ success: true, course })
  } catch {
    return NextResponse.json(
      { error: 'AI course generation failed. Please try again.' },
      { status: 503 },
    )
  }
}
