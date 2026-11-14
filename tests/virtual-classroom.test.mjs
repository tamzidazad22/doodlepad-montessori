import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const vc = loadTypescript(file('src/lib/virtual-classroom.ts'))

const {
  detectMeetingProvider,
  detectInteractiveResource,
  extractSessionLinksFromNotes,
  deriveSessionBadges,
} = vc

test('detectMeetingProvider classifies known providers', () => {
  assert.equal(detectMeetingProvider('https://meet.google.com/abc-defg-hij').provider, 'google_meet')
  assert.equal(detectMeetingProvider('https://us02web.zoom.us/j/1234567890').provider, 'zoom')
  assert.equal(detectMeetingProvider('https://teams.microsoft.com/l/meetup-join/xyz').provider, 'teams')
  assert.equal(detectMeetingProvider('https://meet.google.com/x').label, 'Google Meet')
  assert.equal(detectMeetingProvider('https://meet.google.com/x').badge, 'Live Meet')
})

test('detectMeetingProvider returns null for non-meeting links and junk', () => {
  assert.equal(detectMeetingProvider('https://example.com/blog/post'), null)
  assert.equal(detectMeetingProvider('not a url'), null)
  assert.equal(detectMeetingProvider(''), null)
  // A self-hosted room keyword is recognized as custom.
  assert.equal(detectMeetingProvider('https://class.doodlepad.ai/room/42').provider, 'custom')
})

test('detectInteractiveResource classifies boards and builds embeds', () => {
  const wb = detectInteractiveResource('https://www.whiteboard.chat/board/xyz')
  assert.equal(wb.kind, 'whiteboard_chat')
  assert.equal(wb.iframeSafe, true)

  const miro = detectInteractiveResource('https://miro.com/app/board/uXjVk=/')
  assert.equal(miro.kind, 'miro')
  assert.match(miro.embedUrl, /live-embed/)

  const canva = detectInteractiveResource('https://www.canva.com/design/DAF123/view')
  assert.equal(canva.kind, 'canva')
  assert.match(canva.embedUrl, /embed/)

  const other = detectInteractiveResource('https://example.com/resource')
  assert.equal(other.kind, 'link')
  assert.equal(other.iframeSafe, false)
})

test('extractSessionLinksFromNotes pulls meeting and board URLs out of notes', () => {
  const notes = `Tue hybrid block. Join: https://meet.google.com/abc-defg-hij
Work on the board at https://miro.com/app/board/uXjVk=/ and sketch at https://whiteboard.chat/board/9.
Reference: https://example.com/reading (ignore this plain link).`

  const result = extractSessionLinksFromNotes(notes)
  assert.equal(result.meetings.length, 1)
  assert.equal(result.primaryMeeting.provider, 'google_meet')
  assert.equal(result.resources.length, 2)
  assert.deepEqual(
    result.resources.map((r) => r.kind).sort(),
    ['miro', 'whiteboard_chat'],
  )
})

test('extractSessionLinksFromNotes de-duplicates and handles empty input', () => {
  const dup = extractSessionLinksFromNotes(
    'https://zoom.us/j/55 and again https://zoom.us/j/55',
  )
  assert.equal(dup.meetings.length, 1)
  const empty = extractSessionLinksFromNotes(null)
  assert.equal(empty.meetings.length, 0)
  assert.equal(empty.primaryMeeting, null)
})

test('deriveSessionBadges renders subtle timetable pills', () => {
  const tutoring = deriveSessionBadges('[Tutoring] Phonemic Awareness Skill Group')
  assert.ok(tutoring.some((b) => b.kind === 'skill' && b.label === 'Skill Group'))

  const online = deriveSessionBadges('Virtual Homeroom — join https://meet.google.com/x')
  assert.ok(online.some((b) => b.kind === 'meeting' && b.label === 'Live Meet'))

  const plain = deriveSessionBadges('Primary Casa Morning Work Cycle')
  assert.equal(plain.length, 0)
})
