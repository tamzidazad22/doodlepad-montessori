// Gemini model factory. Not imported by offline tests.
import { createGoogleGenerativeAI } from '@ai-sdk/google'

export const DEFAULT_COPILOT_MODEL = 'gemini-3.8-flash'

/** Returns null when no API key is configured so the route can use the offline fallback. */
export function getCopilotModel() {
  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) return null
  const google = createGoogleGenerativeAI({ apiKey })
  return google(process.env.GEMINI_MODEL || DEFAULT_COPILOT_MODEL)
}
