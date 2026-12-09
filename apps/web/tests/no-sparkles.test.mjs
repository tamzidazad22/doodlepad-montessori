import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const srcDir = fileURLToPath(new URL('../src', import.meta.url))

function getFiles(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true })
  let files = []
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      files = files.concat(getFiles(fullPath))
    } else if (/\.(tsx?|jsx?|css|json)$/.test(entry.name)) {
      files.push(fullPath)
    }
  }
  return files
}

test('zero sparkles, wands, or magic emojis across src/', () => {
  const files = getFiles(srcDir)
  const forbiddenRegex = /Sparkles|Sparkle|Wand2|Wand|✨/
  const violations = []

  for (const file of files) {
    const content = fs.readFileSync(file, 'utf8')
    const lines = content.split('\n')
    lines.forEach((line, idx) => {
      if (forbiddenRegex.test(line)) {
        violations.push(`${path.relative(srcDir, file)}:${idx + 1}: ${line.trim()}`)
      }
    })
  }

  assert.deepEqual(
    violations,
    [],
    `Found forbidden sparkle/wand icons/emojis in src/:\n${violations.join('\n')}`,
  )
})
