import test from 'node:test'
import assert from 'node:assert/strict'
import { loadTypescript } from './helpers/load-typescript.mjs'
import { fileURLToPath } from 'node:url'

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const mod = loadTypescript(file('src/lib/learning-workflow.ts'))

test('resources validates successfully when file_id and url are present', () => {
  const input = [
    {
      title: 'A regular link',
      url: 'https://example.com/test'
    },
    {
      title: 'An uploaded file with URL',
      file_id: '123e4567-e89b-12d3-a456-426614174000',
      url: '/api/learning-files/123e4567-e89b-12d3-a456-426614174000'
    }
  ]

  const output = mod.resources(input)

  assert.deepStrictEqual(output, [
    {
      title: 'A regular link',
      url: 'https://example.com/test'
    },
    {
      title: 'An uploaded file with URL',
      file_id: '123e4567-e89b-12d3-a456-426614174000'
    }
  ])
})
