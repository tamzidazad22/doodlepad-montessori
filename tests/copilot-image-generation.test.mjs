import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const file = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url))

test('extractImageSubject extracts subject correctly', () => {
  const { extractImageSubject } = loadTypescript(file('src/app/api/ai/copilot/route.ts'), {
    'next/server': { NextResponse: {} },
    '@google/generative-ai': {},
    '@/lib/supabase/server': {},
    '@/lib/supabase/admin': {},
    '@/lib/auth/roles': {},
    '@/lib/school-context': {},
    '@/lib/portal-server': {},
    '@/lib/copilot/tools': {},
    '@/lib/form-templates': {},
  })

  assert.equal(extractImageSubject('Create an image of a mango'), 'a mango')
  assert.equal(extractImageSubject('create an image of the solar system'), 'the solar system')
  assert.equal(extractImageSubject('Draw a dinosaur'), 'a dinosaur')
  assert.equal(extractImageSubject('Please generate a picture of a butterfly.'), 'a butterfly')
  assert.equal(extractImageSubject('Illustrate a cell division diagram'), 'a cell division diagram')
})

test('isExplicitImageRequest detects explicit image generation intent', () => {
  const { isExplicitImageRequest } = loadTypescript(file('src/app/api/ai/copilot/route.ts'), {
    'next/server': { NextResponse: {} },
    '@google/generative-ai': {},
    '@/lib/supabase/server': {},
    '@/lib/supabase/admin': {},
    '@/lib/auth/roles': {},
    '@/lib/school-context': {},
    '@/lib/portal-server': {},
    '@/lib/copilot/tools': {},
    '@/lib/form-templates': {},
  })

  assert.equal(isExplicitImageRequest('Create an image of a mango'), true)
  assert.equal(isExplicitImageRequest('Draw an illustration of the solar system'), true)
  assert.equal(isExplicitImageRequest('Generate image of a tree'), true)
  assert.equal(isExplicitImageRequest('Draw a dinosaur'), true)
  assert.equal(isExplicitImageRequest('Please create an image of a leaf'), true)
  assert.equal(isExplicitImageRequest('How do I set up a curriculum?'), false)
  assert.equal(isExplicitImageRequest('What are our active cohorts?'), false)
})

test('isImageRefusal detects model refusal phrases', () => {
  const { isImageRefusal } = loadTypescript(file('src/app/api/ai/copilot/route.ts'), {
    'next/server': { NextResponse: {} },
    '@google/generative-ai': {},
    '@/lib/supabase/server': {},
    '@/lib/supabase/admin': {},
    '@/lib/auth/roles': {},
    '@/lib/school-context': {},
    '@/lib/portal-server': {},
    '@/lib/copilot/tools': {},
    '@/lib/form-templates': {},
  })

  assert.equal(
    isImageRefusal('I am not able to generate images directly, but I would be glad to help you organize materials.'),
    true,
  )
  assert.equal(isImageRefusal('As an AI, I cannot create images or artwork.'), true)
  assert.equal(isImageRefusal('I cannot draw pictures, but here is a text description.'), true)
  assert.equal(isImageRefusal('Creating an illustration of a mango for your studio materials.'), false)
})

test('POST overrides Gemini image refusal and forces generate_image action and response', async () => {
  const teacher = { id: 'teacher-1', app_metadata: { role: 'teacher_guide' } }
  let modelPrompt = ''
  const prevKey = process.env.GEMINI_API_KEY
  const originalFetch = globalThis.fetch
  try {
    process.env.GEMINI_API_KEY = 'test-key'
    globalThis.fetch = async (url) => {
      if (String(url).includes('gemini-2.5-flash-image')) {
        return {
          ok: true,
          json: async () => ({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      inlineData: {
                        mimeType: 'image/png',
                        data: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
                      },
                    },
                  ],
                },
              },
            ],
          }),
        }
      }
      return originalFetch(url)
    }

    const { POST } = loadTypescript(file('src/app/api/ai/copilot/route.ts'), {
      'next/server': { NextResponse: { json: (body, init) => Response.json(body, init) } },
      '@google/generative-ai': {
        GoogleGenerativeAI: class {
          getGenerativeModel() {
            return {
              generateContent: async (p) => {
                modelPrompt = p
                // Simulate model RLHF refusal:
                return {
                  response: {
                    text: () =>
                      JSON.stringify({
                        reply:
                          'I am not able to generate images directly, but I would be glad to help you organize materials for the studio.',
                        action: null,
                      }),
                  },
                }
              },
            }
          }
        },
      },
      '@/lib/supabase/server': {
        createClient: async () => ({ auth: { getUser: async () => ({ data: { user: teacher } }) } }),
      },
      '@/lib/supabase/admin': {
        createAdminClient: () => ({
          from: () => ({
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({ data: { id: 'school-1', name: 'Studio School' } }),
              }),
            }),
          }),
        }),
      },
      '@/lib/auth/roles': { getUserRole: () => 'teacher_guide' },
      '@/lib/school-context': { getPrimarySchoolContextForUser: async () => ({ schoolId: 'school-1' }) },
      '@/lib/portal-server': {
        getTeacherWorkspace: async () => ({ schoolId: 'school-1', classes: [] }),
      },
      '@/lib/copilot/tools': {
        cleanConversationalText: (t) => t,
        isExplicitActionRequest: () => ({ isAction: false }),
        extractScheduleParameters: () => ({}),
        buildScheduleSessionCard: () => ({}),
      },
      '@/lib/form-templates': {},
    })

    const response = await POST(
      new Request('https://test.invalid/api/ai/copilot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: 'Create an image of a mango' }),
      }),
    )

    assert.equal(response.status, 200)
    const json = await response.json()

    // Assert that refusal was completely overridden
    assert.doesNotMatch(json.reply, /not able to generate/i)
    assert.equal(json.reply, 'Creating an illustration of a mango for your studio materials.')

    // Assert that the system prompt firmly contains the image generation instruction
    assert.match(modelPrompt, /IMAGE GENERATION CAPABILITY: You have a direct image generation engine integrated/)
    assert.match(modelPrompt, /NEVER tell the user 'I am not able to generate images directly'/)
  } finally {
    globalThis.fetch = originalFetch
    if (prevKey === undefined) delete process.env.GEMINI_API_KEY
    else process.env.GEMINI_API_KEY = prevKey
  }
})
