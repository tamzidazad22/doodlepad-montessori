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
