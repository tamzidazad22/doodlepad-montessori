import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const file = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url))

// The image-intent helpers moved from the copilot route into the shared image-generation
// module (the agent's generate_image tool and the offline fallback both use them now).
const imageGen = () => loadTypescript(file('src/lib/copilot/image-generation.ts'), {})

test('extractImageSubject extracts subject correctly', () => {
  const { extractImageSubject } = imageGen()

  assert.equal(extractImageSubject('Create an image of a mango'), 'a mango')
  assert.equal(extractImageSubject('create an image of the solar system'), 'the solar system')
  assert.equal(extractImageSubject('Draw a dinosaur'), 'a dinosaur')
  assert.equal(extractImageSubject('Please generate a picture of a butterfly.'), 'a butterfly')
  assert.equal(extractImageSubject('Illustrate a cell division diagram'), 'a cell division diagram')
})

test('isExplicitImageRequest detects explicit image generation intent', () => {
  const { isExplicitImageRequest } = imageGen()

  assert.equal(isExplicitImageRequest('Create an image of a mango'), true)
  assert.equal(isExplicitImageRequest('Draw an illustration of the solar system'), true)
  assert.equal(isExplicitImageRequest('Generate image of a tree'), true)
  assert.equal(isExplicitImageRequest('Draw a dinosaur'), true)
  assert.equal(isExplicitImageRequest('Please create an image of a leaf'), true)
  assert.equal(isExplicitImageRequest('How do I set up a curriculum?'), false)
  assert.equal(isExplicitImageRequest('What are our active cohorts?'), false)
})

test('isImageRefusal detects model refusal phrases', () => {
  const { isImageRefusal } = imageGen()

  assert.equal(
    isImageRefusal('I am not able to generate images directly, but I would be glad to help you organize materials.'),
    true,
  )
  assert.equal(isImageRefusal('As an AI, I cannot create images or artwork.'), true)
  assert.equal(isImageRefusal('I cannot draw pictures, but here is a text description.'), true)
  assert.equal(isImageRefusal('Creating an illustration of a mango for your studio materials.'), false)
})

// The agent path generates images through a real tool, but the deterministic offline fallback
// still calls the image model directly. If that model returns a refusal in its text, the user
// must never see it: the image is already generated, so we reply with a plain caption instead.
test('offline copilot suppresses a model image refusal and still returns the image', async () => {
  const realImageGen = imageGen()
  const { runOfflineCopilot } = loadTypescript(file('src/lib/copilot/offline-fallback.ts'), {
    '@/lib/copilot/tools': { cleanConversationalText: (t) => t },
    '@/lib/copilot/staff-hours': {},
    '@/lib/copilot/image-generation': {
      ...realImageGen,
      // Image is produced, but the model's accompanying text is a refusal.
      generateEducationalImage: async () => ({
        imageUrl: 'data:image/png;base64,AAAA',
        text: 'I am not able to generate images directly, but I would be glad to help you plan materials.',
      }),
    },
    '@/lib/copilot/registry/tools/missing-forms': { missingFormsTool: { async run() { return {} } } },
  })

  const result = await runOfflineCopilot({
    ctx: { admin: {}, schoolId: 'school-1', role: 'operator', school: {} },
    message: 'Create an image of a mango',
  })

  assert.equal(result.imageUrl, 'data:image/png;base64,AAAA')
  assert.doesNotMatch(result.reply, /not able to generate/i)
  assert.equal(result.reply, 'Here is an educational illustration of a mango.')
})
