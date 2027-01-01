import { test } from 'node:test'
import assert from 'node:assert/strict'


test('Copilot Image Generation: checkImageIntent detects requests and extracts prompts', async () => {
  const { loadTypescript } = await import('./helpers/load-typescript.mjs')
  const { fileURLToPath } = await import('node:url')
  const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
  // The image-intent helpers now live in the shared image-generation module.
  const { checkImageIntent, isImageRefusal } = loadTypescript(
    file('src/lib/copilot/image-generation.ts'),
    {},
  )

  // Test intent detection
  const r1 = checkImageIntent('Create an image of a mango')
  assert.equal(r1.isImage, true)
  assert.equal(r1.prompt, 'a mango')

  const r2 = checkImageIntent('Draw a dinosaur')
  assert.equal(r2.isImage, true)
  assert.equal(r2.prompt, 'a dinosaur')

  const r3 = checkImageIntent('Generate a photo of the solar system')
  assert.equal(r3.isImage, true)
  assert.equal(r3.prompt, 'the solar system')

  const r4 = checkImageIntent('What classes are running today?')
  assert.equal(r4.isImage, false)

  // Test refusal detection
  assert.equal(isImageRefusal('I am not able to generate images directly'), true)
  assert.equal(isImageRefusal('I cannot create images as an AI text model'), true)
  assert.equal(isImageRefusal('As an AI, I cannot draw pictures'), true)
  assert.equal(isImageRefusal('Here is a great lesson plan on geometry'), false)
})
