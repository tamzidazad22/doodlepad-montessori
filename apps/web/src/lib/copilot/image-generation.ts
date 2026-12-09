/**
 * Educational image generation via the Gemini image model.
 * Moved from the copilot route; behaviour unchanged. `fetch` is injectable for tests.
 */
export type FetchLike = (
  url: string,
  init?: { method?: string; headers?: Record<string, string>; body?: string },
) => Promise<{ ok: boolean; status: number; text(): Promise<string>; json(): Promise<any> }> // eslint-disable-line @typescript-eslint/no-explicit-any

export async function generateEducationalImage(
  prompt: string,
  deps: { fetch?: FetchLike } = {},
): Promise<{ imageUrl: string; text?: string }> {
  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured')
  }
  const doFetch: FetchLike = deps.fetch ?? ((url, init) => fetch(url, init))

  const enhancedPrompt = `Educational, clear, vibrant Montessori/studio learning illustration for students: ${prompt.trim()}`

  const response = await doFetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-image:generateContent?key=${apiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts: [{ text: enhancedPrompt }] }] }),
    },
  )

  if (!response.ok) {
    const errorText = await response.text().catch(() => '')
    throw new Error(`Image generation failed (${response.status}): ${errorText}`)
  }

  const data = await response.json()
  const parts = data?.candidates?.[0]?.content?.parts || []

  let text: string | undefined
  let inlineData: { mimeType?: string; data?: string } | undefined
  for (const part of parts) {
    if (part.text && !text) text = part.text
    if (part.inlineData?.data) inlineData = part.inlineData
  }

  if (!inlineData?.data) {
    throw new Error('No image was returned by the generation model.')
  }

  const mimeType = inlineData.mimeType || 'image/png'
  return { imageUrl: `data:${mimeType};base64,${inlineData.data}`, text }
}

/**
 * Image-request intent helpers. These live here (next to the image generator) so both the
 * agent's generate_image tool path and the deterministic offline fallback share one copy,
 * and so the copilot route no longer has to own them.
 */

/** Pulls the subject out of an image request, e.g. "Create an image of a mango" -> "a mango". */
export function extractImageSubject(message: string): string {
  const m = (message || '').trim().replace(/[.!?]+$/, '')
  if (!m) return ''

  const match1 = m.match(
    /^\s*(?:please\s+)?(?:can you\s+)?(?:create|generate|draw|illustrate|make)\s+(?:an?\s+)?(?:image|picture|drawing|illustration|photo|diagram)\s*(?:of|for|:)?\s*(.+)$/i,
  )
  if (match1 && match1[1]) return match1[1].trim()

  const match2 = m.match(/^\s*(?:please\s+)?(?:can you\s+)?(?:draw|illustrate)\s+(.+)$/i)
  if (match2 && match2[1]) return match2[1].trim()

  const match3 = m.match(
    /(?:create|generate|draw|illustrate|make)\s+(?:an?\s+)?(?:image|picture|drawing|illustration|photo|diagram)\s*(?:of|for|:)?\s*(.+)$/i,
  )
  if (match3 && match3[1]) return match3[1].trim()

  const match4 = m.match(/(?:generate|create|draw)\s+(?:an?\s+)?image(?:\s+of|\s+for|\s*:)?\s*(.+)$/i)
  if (match4 && match4[1]) return match4[1].trim()

  return ''
}

/** True when the message is clearly asking for an image/drawing to be generated. */
export function isExplicitImageRequest(message: string): boolean {
  if (!message || typeof message !== 'string') return false
  const clean = message.trim()
  return (
    /^\s*(?:please\s+)?(?:can you\s+)?(create|generate|draw|illustrate|make)\s+(an?\s+)?(image|picture|drawing|illustration|photo|diagram)\s*(of\s+)?/i.test(clean) ||
    /(generate|create|draw)\s+(an?\s+)?image/i.test(clean) ||
    /^\s*(?:please\s+)?(?:can you\s+)?(draw|illustrate)\s+/i.test(clean)
  )
}

/** Intent plus the extracted prompt for the deterministic (offline) image path. */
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

/** True when model text is an "I can't make images" style refusal we should not surface to the user. */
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
