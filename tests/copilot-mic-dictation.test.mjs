// The Copilot panel has no component test harness, so dictation behaviour is
// checked against the component source.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const src = readFileSync(fileURLToPath(new URL('../src/components/copilot/SchoolCopilot.tsx', import.meta.url)), 'utf8').replace(/\r\n/g, '\n')

test('dictation keeps listening through pauses', () => {
  assert.match(src, /recognition\.continuous = true/)
  assert.match(src, /recognition\.interimResults = true/)
  assert.match(src, /finalTranscriptRef\.current \+= /)
  assert.match(src, /finalTranscriptRef\.current = ''/)
  assert.match(src, /\.slice\(0, 2000\)/)
})

test('onend restarts unless the guide stopped it', () => {
  const onend = src.slice(src.indexOf('recognition.onend'), src.indexOf('recognition.onerror'))
  assert.match(onend, /if \(userStoppedRef\.current\)/)
  assert.match(onend, /recognition\.start\(\)/)
  assert.match(onend, /catch[\s\S]*userStoppedRef\.current = true/)
})

test('user stop, send and unmount all block restarts', () => {
  assert.match(src, /userStoppedRef\.current = false/)
  const stops = src.match(/userStoppedRef\.current = true/g) ?? []
  assert.ok(stops.length >= 5, `expected stop flag set in several places, got ${stops.length}`)
  const cleanup = src.slice(src.indexOf('return () => {\n      userStoppedRef'), src.indexOf('recognitionRef.current = null'))
  assert.match(cleanup, /userStoppedRef\.current = true[\s\S]*recognition\.stop\(\)/)
})

test('errors: ignore benign codes, show a note and stop for the rest', () => {
  const onerror = src.slice(src.indexOf('recognition.onerror'), src.indexOf('recognition.onresult'))
  assert.match(onerror, /'no-speech'[\s\S]*'aborted'[\s\S]*return/)
  assert.match(onerror, /userStoppedRef\.current = true/)
  assert.match(onerror, /not-allowed/)
  assert.match(onerror, /service-not-allowed/)
  assert.match(onerror, /audio-capture/)
  assert.match(onerror, /setMicError\(/)
  assert.match(src, /setMicError\(''\)/)
})
