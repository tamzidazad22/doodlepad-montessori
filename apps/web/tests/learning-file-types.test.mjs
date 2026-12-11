import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const read = (p) => fs.readFileSync(file(p), 'utf8').replace(/\r\n/g, '\n')
const t = loadTypescript(file('src/lib/learning-file-types.ts'))

test('every allowed type is accepted', () => {
  for (const m of t.ALLOWED_LEARNING_FILE_TYPES) assert.equal(t.isAllowedLearningFileType(m), true, m)
})

test('unsupported types are rejected', () => {
  for (const m of ['image/gif', 'image/heic', 'image/svg+xml', 'application/x-msdownload', 'video/avi', 'audio/flac', '', undefined, null])
    assert.equal(t.isAllowedLearningFileType(m), false, String(m))
})

test('audio base types are accepted, with codec parameters', () => {
  for (const b of ['webm', 'ogg', 'mp4', 'mpeg', 'wav', 'x-m4a', 'aac']) {
    assert.equal(t.isAllowedLearningFileType(`audio/${b}`), true)
    assert.equal(t.isAllowedLearningFileType(`audio/${b};codecs=opus`), true)
  }
  assert.equal(t.isAllowedLearningFileType('audio/webmx'), false)
})

test('video base types are accepted, with codec parameters', () => {
  for (const b of ['mp4', 'webm', 'quicktime']) {
    assert.equal(t.isAllowedLearningFileType(`video/${b}`), true)
    assert.equal(t.isVideoLearningFileType(`video/${b}`), true)
    assert.equal(t.isAllowedLearningFileType(`video/${b};codecs=h264`), true)
  }
  assert.equal(t.isAllowedLearningFileType('video/avi'), false)
  assert.equal(t.isVideoLearningFileType('video/avi'), false)
})

test('accept attribute lists every allowed type and no wildcard', () => {
  const parts = t.acceptAttribute.split(',')
  for (const m of t.ALLOWED_LEARNING_FILE_TYPES) assert.ok(parts.includes(m), m)
  for (const m of t.AUDIO_ACCEPT_TYPES) {
    assert.ok(parts.includes(m), m)
    assert.equal(t.isAllowedLearningFileType(m), true)
  }
  for (const m of t.VIDEO_ACCEPT_TYPES) {
    assert.ok(parts.includes(m), m)
    assert.equal(t.isAllowedLearningFileType(m), true)
  }
  assert.ok(!t.acceptAttribute.includes('*'))
  assert.ok(!t.acceptAttribute.includes('image/*'))
})

test('error message includes video file', () => {
  assert.equal(t.LEARNING_FILE_TYPE_ERROR, 'Upload a PDF, image, audio clip, video file, text file, Word document, spreadsheet or slide deck.')
})

test('inferMimeTypeFromFilename maps common extensions', () => {
  assert.equal(t.inferMimeTypeFromFilename('file.pdf'), 'application/pdf')
  assert.equal(t.inferMimeTypeFromFilename('photo.PNG'), 'image/png')
  assert.equal(t.inferMimeTypeFromFilename('pic.jpeg'), 'image/jpeg')
  assert.equal(t.inferMimeTypeFromFilename('pic.jpg'), 'image/jpeg')
  assert.equal(t.inferMimeTypeFromFilename('pic.webp'), 'image/webp')
  assert.equal(t.inferMimeTypeFromFilename('doc.docx'), 'application/vnd.openxmlformats-officedocument.wordprocessingml.document')
  assert.equal(t.inferMimeTypeFromFilename('doc.doc'), 'application/msword')
  assert.equal(t.inferMimeTypeFromFilename('sheet.xlsx'), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  assert.equal(t.inferMimeTypeFromFilename('sheet.xls'), 'application/vnd.ms-excel')
  assert.equal(t.inferMimeTypeFromFilename('slides.pptx'), 'application/vnd.openxmlformats-officedocument.presentationml.presentation')
  assert.equal(t.inferMimeTypeFromFilename('slides.ppt'), 'application/vnd.ms-powerpoint')
  assert.equal(t.inferMimeTypeFromFilename('notes.txt'), 'text/plain')
  assert.equal(t.inferMimeTypeFromFilename('unknown.xyz'), null)
  assert.equal(t.inferMimeTypeFromFilename(''), null)
  assert.equal(t.inferMimeTypeFromFilename(null), null)
})

test('resolveLearningFileType resolves valid MIME or falls back to filename extension', () => {
  assert.equal(t.resolveLearningFileType('application/pdf', 'any.bin'), 'application/pdf')
  assert.equal(t.resolveLearningFileType('application/octet-stream', 'document.pdf'), 'application/pdf')
  assert.equal(t.resolveLearningFileType('', 'worksheet.xlsx'), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  assert.equal(t.resolveLearningFileType(null, 'slides.ppt'), 'application/vnd.ms-powerpoint')
  assert.equal(t.resolveLearningFileType('application/octet-stream', 'bad.exe'), null)
})

test('route and evidence picker use the shared module with no hard-coded image/*', () => {
  const route = read('src/app/api/learning-files/route.ts')
  const picker = read('src/app/(dashboard)/gradebook/EvidencePicker.tsx')
  assert.match(route, /@\/lib\/learning-file-types/)
  assert.match(picker, /@\/lib\/learning-file-types/)
  assert.match(picker, /accept=\{acceptAttribute\}/)
  assert.match(picker, /isAllowedLearningFileType\(file\.type\)/)
  for (const src of [route, picker]) assert.ok(!src.includes('image/*'))
  assert.ok(!route.includes("'application/pdf'"))
  assert.match(route, /10485760/)
})

const wt = loadTypescript(file('src/lib/weekly-theme-files.ts'))

test('cleanFileName strips Unicode narrow no-break space (U+202F) from macOS screenshot filenames', () => {
  const macosName = 'Screenshot 2026-12-11 at 1.37.26 AM.png'
  const cleaned = wt.cleanFileName(macosName)
  assert.ok(!cleaned.includes(' '), 'U+202F narrow no-break space should be removed')
  assert.ok(!cleaned.includes(' '), 'U+00A0 non-breaking space should be removed')
  assert.ok(cleaned.includes(' '), 'Unicode spaces should be replaced with regular spaces')
  assert.ok(cleaned.length > 0)
})

test('cleanFileName strips U+00A0 non-breaking space', () => {
  const name = 'My Document File.pdf'
  const cleaned = wt.cleanFileName(name)
  assert.ok(!cleaned.includes(' '), 'U+00A0 non-breaking space should be removed')
  assert.ok(cleaned.includes(' '), 'Unicode spaces should be replaced with regular spaces')
})

test('macOS screenshot filename normalizes to a valid Supabase Storage key', () => {
  const macosName = 'Screenshot 2026-12-11 at 1.37.26 AM.png'
  const normalizedName = macosName
    .normalize('NFKD')
    .replace(/[ -⁯ ]/g, ' ')
    .replace(/[\x00-\x1f/\\]/g, '')
    .trim()
    .slice(0, 200) || 'Resource'
  const safeStorageKey = normalizedName
    .replace(/[^\w.\- ]+/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 150) || 'file'
  assert.match(safeStorageKey, /^[\w.\- ]+$/, 'Storage key must only contain safe characters')
  assert.ok(!/[ -⁯  ]/.test(safeStorageKey), 'No Unicode special spaces in storage key')
  assert.ok(safeStorageKey.length > 0)
})
