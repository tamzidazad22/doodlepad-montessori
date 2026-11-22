import { NextRequest, NextResponse } from 'next/server'
import { GoogleGenerativeAI } from '@google/generative-ai'
import { BAD_BODY, errorResponse, newsletterContext, readBody, serverError } from '@/lib/newsletter-route'
import { MAX_BODY_LENGTH, MAX_HEADING_LENGTH, MAX_IMAGE_CAPTION_LENGTH, MAX_SECTIONS, MAX_TITLE_LENGTH, type NewsletterSection } from '@/lib/newsletter'
import { formatRange } from '@/lib/week-calendar'

// POST /api/newsletters/ai-generate { prompt, fileDescriptions?, classId?, dateFrom?, dateTo?, schoolName? }
//   -> { title, sections: [{ id, kind: 'text', heading, body, imageUrl?, imageCaption? }], source: 'ai' | 'fallback' }
// Designs a newsletter issue from a teacher's description and the names of uploaded photos. Nothing is
// saved. Operator only. The model never sees image bytes or any child data, only the typed prompt and
// file names. Without GEMINI_API_KEY (or when the model fails) a structured template is returned.

const MAX_PROMPT = 2000
const MAX_FILES = 8
const MAX_FILE_NOTE = 200

const text = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '')
const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)
const clamp = (v: string, max: number) => (v.length > max ? `${v.slice(0, max - 1).trimEnd()}…` : v)

type FileNote = { index: number; note: string }
/** A generated section; `photoIndex` (0-based) says which uploaded photo the page should attach. */
type AiSection = NewsletterSection & { photoIndex?: number }

function sentenceCase(v: string) {
  return v ? v.charAt(0).toUpperCase() + v.slice(1) : v
}

/** Deterministic template used with no API key or when the model is unreachable. */
function fallbackNewsletter(input: { prompt: string; files: FileNote[]; schoolName: string; range: string }) {
  const topic = clamp(input.prompt.split(/[.\n!?]/)[0]?.trim() || 'This week at school', 80)
  const school = input.schoolName || 'our school'
  const title = clamp(input.schoolName ? `${input.schoolName}: ${sentenceCase(topic)}` : sentenceCase(topic), MAX_TITLE_LENGTH)
  const sections: NewsletterSection[] = [
    {
      id: 'welcome',
      kind: 'text',
      heading: 'A note from the teacher',
      body: clamp(
        `Hello families! ${input.range ? `Here is a look at ${input.range} at ${school}.` : `Here is a look at what is happening at ${school}.`} This issue highlights: ${input.prompt || topic}.`,
        MAX_BODY_LENGTH,
      ),
    },
    {
      id: 'highlight',
      kind: 'text',
      heading: clamp(`Highlight: ${sentenceCase(topic)}`, MAX_HEADING_LENGTH),
      body: clamp(
        `${sentenceCase(input.prompt || topic)}.\n\nOur learners explored this together, asked big questions and shared what they discovered. Ask your child what they remember most.`,
        MAX_BODY_LENGTH,
      ),
    },
  ]
  input.files.slice(0, MAX_SECTIONS - 4).forEach((f, i) => {
    sections.push({
      id: `photo-${i + 1}`,
      kind: 'text',
      heading: i === 0 ? 'Moments from our community' : `Photo story ${i + 1}`,
      body: f.note ? `${sentenceCase(f.note)}.` : 'Add a few words about this moment.',
      imageCaption: clamp(f.note, MAX_IMAGE_CAPTION_LENGTH) || undefined,
    })
  })
  sections.push({
    id: 'coming-up',
    kind: 'text',
    heading: 'Coming up',
    body: 'Add upcoming dates, reminders and ways families can help.',
  })
  return { title, sections }
}

function parseModel(raw: string): { title: string; sections: Record<string, unknown>[] } | null {
  const cleaned = raw.replace(/```json\n?/gi, '').replace(/```\n?/g, '').trim()
  const match = cleaned.match(/\{[\s\S]*\}/)
  if (!match) return null
  try {
    const data = JSON.parse(match[0]) as { title?: unknown; sections?: unknown }
    if (typeof data.title !== 'string' || !Array.isArray(data.sections)) return null
    return { title: data.title, sections: data.sections.filter((s): s is Record<string, unknown> => !!s && typeof s === 'object') }
  } catch {
    return null
  }
}

async function modelNewsletter(input: { prompt: string; files: FileNote[]; schoolName: string; range: string }) {
  const key = process.env.GEMINI_API_KEY
  if (!key) return null
  const model = new GoogleGenerativeAI(key).getGenerativeModel({ model: process.env.GEMINI_MODEL || 'gemini-3.8-flash' })
  const photos = input.files.length
    ? input.files.map((f) => `${f.index + 1}. ${f.note || 'photo'}`).join('\n')
    : 'None'
  const request = `You are the editor of a warm, concise family newsletter for a microschool (a small, close-knit learning community).
School: ${input.schoolName || 'the school'}
Dates covered: ${input.range || 'this period'}
The teacher wants this issue to highlight: ${input.prompt}
Uploaded photos (by number and file name): ${photos}

Design the issue as 3 to 7 sections. Write in plain, friendly language for parents. Never mention individual children by name. Do not invent dates, prices or events that the teacher did not mention.
For a section that fits an uploaded photo, set "photo" to that photo's number and write a short "imageCaption".
Return ONLY raw JSON (no markdown) shaped exactly as:
{"title":"...","sections":[{"heading":"...","body":"...","photo":1,"imageCaption":"..."}]}
Omit "photo" and "imageCaption" when no photo fits. Use each photo at most once.`
  const result = await Promise.race([
    model.generateContent(request),
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), 25_000)),
  ])
  return parseModel(result.response.text())
}

export async function POST(req: NextRequest) {
  try {
    const c = await newsletterContext()
    if (!c.ok) return errorResponse(c)
    const body = await readBody(req)
    if (body === null || typeof body !== 'object' || Array.isArray(body)) return errorResponse(BAD_BODY)
    const r = body as Record<string, unknown>

    const prompt = text(r.prompt, MAX_PROMPT)
    if (!prompt) return NextResponse.json({ error: 'Describe what this issue should highlight.' }, { status: 400 })
    const files: FileNote[] = (Array.isArray(r.fileDescriptions) ? r.fileDescriptions : [])
      .slice(0, MAX_FILES)
      .map((f, index) => ({ index, note: text(f, MAX_FILE_NOTE).replace(/\.(png|jpe?g|webp|gif|heic)$/i, '').replace(/[-_]+/g, ' ') }))
    // The school name comes from the signed-in session, never from the request.
    const schoolName = c.ctx.schoolName.trim() || text(r.schoolName, 120)
    const range = isDate(r.dateFrom) && isDate(r.dateTo) && r.dateFrom <= r.dateTo ? formatRange(r.dateFrom, r.dateTo) : ''
    const input = { prompt, files, schoolName, range }

    let title: string
    let drafted: Record<string, unknown>[]
    let source: 'ai' | 'fallback' = 'ai'
    let generated: Awaited<ReturnType<typeof modelNewsletter>> = null
    try {
      generated = await modelNewsletter(input)
    } catch {
      generated = null
    }
    if (generated && generated.sections.length) {
      title = generated.title
      drafted = generated.sections
    } else {
      source = 'fallback'
      const f = fallbackNewsletter(input)
      title = f.title
      drafted = f.sections.map((s) => ({ ...s, photo: s.id.startsWith('photo-') ? Number(s.id.slice(6)) : undefined }))
    }

    const used = new Set<number>()
    const sections: AiSection[] = drafted.slice(0, MAX_SECTIONS).map((s, i) => {
      const section: AiSection = {
        id: `ai-${i + 1}`,
        kind: 'text',
        heading: clamp(text(s.heading, MAX_HEADING_LENGTH), MAX_HEADING_LENGTH),
        body: clamp(typeof s.body === 'string' ? s.body.trim() : '', MAX_BODY_LENGTH),
      }
      const caption = text(s.imageCaption, MAX_IMAGE_CAPTION_LENGTH)
      if (caption) section.imageCaption = caption
      const photo = typeof s.photo === 'number' ? s.photo : NaN
      if (Number.isInteger(photo) && photo >= 1 && photo <= files.length && !used.has(photo)) {
        used.add(photo)
        // The page attaches the real uploaded image by number; the server never handles image bytes.
        section.photoIndex = photo - 1
      }
      return section
    })

    return NextResponse.json({ title: clamp(text(title, MAX_TITLE_LENGTH) || 'Our newsletter', MAX_TITLE_LENGTH), sections, source })
  } catch (e) {
    return serverError(e)
  }
}
