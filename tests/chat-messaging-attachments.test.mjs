import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const m = loadTypescript(fileURLToPath(new URL('../src/lib/messaging.ts', import.meta.url)))

// ---------------------------------------------------------------------------
// 1. validateMessagePayload with attachments & body
// ---------------------------------------------------------------------------

test('validateMessagePayload: empty body with valid attachments succeeds', () => {
  const result = m.validateMessagePayload({
    conversationId: 'convo_123',
    body: '   ',
    attachments: [
      {
        name: 'assignment.pdf',
        url: 'https://storage.example.com/assignment.pdf',
        type: 'application/pdf',
        size: 204800,
        formattedSize: '200 KB',
      },
    ],
  })
  assert.equal(result.valid, true)
  assert.equal(result.value.conversationId, 'convo_123')
  assert.equal(result.value.body, '')
  assert.equal(result.value.attachments.length, 1)
  assert.equal(result.value.attachments[0].name, 'assignment.pdf')
})

test('validateMessagePayload: body without attachments succeeds', () => {
  const result = m.validateMessagePayload({
    conversationId: 'convo_123',
    body: 'Hello everyone!',
    attachments: [],
  })
  assert.equal(result.valid, true)
  assert.equal(result.value.body, 'Hello everyone!')
  assert.deepEqual(result.value.attachments, [])
})

test('validateMessagePayload: empty body without attachments fails', () => {
  const result = m.validateMessagePayload({
    conversationId: 'convo_123',
    body: '   ',
    attachments: [],
  })
  assert.equal(result.valid, false)
  assert.ok(result.errors.some((e) => /attachment|message/i.test(e)))
})

// ---------------------------------------------------------------------------
// 2. normalizeAttachments
// ---------------------------------------------------------------------------

test('normalizeAttachments: properly normalizes audio, video, PDF, and image attachment objects', () => {
  const rawList = [
    {
      name: 'voice-note.mp3',
      url: 'https://cdn/voice-note.mp3',
      type: 'audio/mpeg',
      size: 5242880,
      formattedSize: '5.0 MB',
    },
    {
      name: 'lesson-demo.mp4',
      url: 'https://cdn/lesson-demo.mp4',
      type: 'video/mp4',
      size: 15728640,
      formattedSize: '15.0 MB',
    },
    {
      name: 'syllabus.pdf',
      url: 'https://cdn/syllabus.pdf',
      type: 'application/pdf',
      size: 1048576,
      formattedSize: '1.0 MB',
    },
    {
      name: 'chart.png',
      url: 'https://cdn/chart.png',
      type: 'image/png',
      size: 512000,
      formattedSize: '500 KB',
    },
  ]

  const normalized = m.normalizeAttachments(rawList)
  assert.equal(normalized.length, 4)
  assert.equal(normalized[0].name, 'voice-note.mp3')
  assert.equal(normalized[0].type, 'audio/mpeg')
  assert.equal(normalized[0].formattedSize, '5.0 MB')
  assert.equal(normalized[1].name, 'lesson-demo.mp4')
  assert.equal(normalized[1].type, 'video/mp4')
  assert.equal(normalized[2].name, 'syllabus.pdf')
  assert.equal(normalized[2].type, 'application/pdf')
  assert.equal(normalized[3].name, 'chart.png')
  assert.equal(normalized[3].type, 'image/png')
})

test('normalizeAttachments: filters out invalid items (missing name or url)', () => {
  const rawList = [
    { name: '', url: 'https://cdn/empty-name.pdf' },
    { name: 'no-url.pdf', url: '   ' },
    { name: null, url: 'https://cdn/null-name.pdf' },
    null,
    undefined,
    12345,
    'not an object',
    { name: 'valid.docx', url: 'https://cdn/valid.docx', type: 'application/docx', size: 12000 },
  ]

  const normalized = m.normalizeAttachments(rawList)
  assert.equal(normalized.length, 1)
  assert.equal(normalized[0].name, 'valid.docx')
  assert.equal(normalized[0].url, 'https://cdn/valid.docx')
})

// ---------------------------------------------------------------------------
// 3. /api/messages/attachments logic
// ---------------------------------------------------------------------------

test('attachment logic: whitelists mime types and extensions for PDF, MP3, MP4, JPEG, DOCX', () => {
  // Check extensions and mimes
  assert.equal(m.isAllowedAttachmentFile('curriculum.pdf', 'application/pdf'), true)
  assert.equal(m.isAllowedAttachmentFile('audio-guide.mp3', 'audio/mpeg'), true)
  assert.equal(m.isAllowedAttachmentFile('recap.mp4', 'video/mp4'), true)
  assert.equal(m.isAllowedAttachmentFile('photo.jpeg', 'image/jpeg'), true)
  assert.equal(m.isAllowedAttachmentFile('photo.jpg', 'image/jpeg'), true)
  assert.equal(
    m.isAllowedAttachmentFile(
      'notes.docx',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ),
    true,
  )

  // Test full validator
  const validFile = m.validateAttachmentFile({
    name: 'syllabus.pdf',
    type: 'application/pdf',
    size: 5 * 1024 * 1024,
  })
  assert.equal(validFile.valid, true)
})

test('attachment logic: rejects disallowed types and extensions (.exe, .sh, .html, .bat)', () => {
  assert.equal(m.isAllowedAttachmentFile('malware.exe', 'application/x-msdownload'), false)
  assert.equal(m.isAllowedAttachmentFile('exploit.sh', 'application/x-sh'), false)
  assert.equal(m.isAllowedAttachmentFile('phishing.html', 'text/html'), false)
  assert.equal(m.isAllowedAttachmentFile('bad.bat', 'application/octet-stream'), false)
  assert.equal(m.isAllowedAttachmentFile('evil.js', 'application/javascript'), false)

  const rejectedExe = m.validateAttachmentFile({
    name: 'installer.exe',
    type: 'application/x-msdownload',
    size: 2048,
  })
  assert.equal(rejectedExe.valid, false)
  assert.equal(rejectedExe.status, 400)

  const rejectedHtml = m.validateAttachmentFile({
    name: 'document.html',
    type: 'text/html',
    size: 2048,
  })
  assert.equal(rejectedHtml.valid, false)
  assert.equal(rejectedHtml.status, 400)
})

test('attachment logic: size validation rejects files > 25MB and empty files', () => {
  const overSize = m.validateAttachmentFile({
    name: 'huge_archive.zip',
    type: 'application/zip',
    size: 26 * 1024 * 1024, // 26 MB
  })
  assert.equal(overSize.valid, false)
  assert.equal(overSize.status, 413)

  const exactly25MB = m.validateAttachmentFile({
    name: 'max_size.zip',
    type: 'application/zip',
    size: 25 * 1024 * 1024, // 25 MB
  })
  assert.equal(exactly25MB.valid, true)

  const emptyFile = m.validateAttachmentFile({
    name: 'empty.pdf',
    type: 'application/pdf',
    size: 0,
  })
  assert.equal(emptyFile.valid, false)
  assert.equal(emptyFile.status, 400)
})

test('attachment logic: parent JPG/PNG uploads are allowed and signed URLs live long enough', () => {
  assert.equal(m.isAllowedAttachmentFile('homework.JPG', 'image/jpeg'), true)
  assert.equal(m.isAllowedAttachmentFile('note.png', 'image/png'), true)
  assert.equal(m.isAllowedAttachmentFile('phone-photo.jpg', ''), true)
  assert.ok(m.MESSAGE_ATTACHMENT_URL_TTL_SECONDS >= 60 * 60 * 24 * 30)
})
