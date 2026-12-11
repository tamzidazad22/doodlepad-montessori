import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const td = loadTypescript(fileURLToPath(new URL('../src/lib/template-doctor.ts', import.meta.url)))
const read = (p) => fs.readFileSync(fileURLToPath(new URL(`../${p}`, import.meta.url)), 'utf8').replace(/\r\n/g, '\n')

// ─── detectTemplateType ───────────────────────────────────────────────────────

test('detectTemplateType: Google Docs', () => {
  assert.equal(td.detectTemplateType('https://docs.google.com/document/d/1A2B3C/edit'), 'google_docs')
})

test('detectTemplateType: Google Slides', () => {
  assert.equal(
    td.detectTemplateType('https://docs.google.com/presentation/d/1X2Y3Z/edit#slide=id.p'),
    'google_slides',
  )
})

test('detectTemplateType: Google Sheets', () => {
  assert.equal(td.detectTemplateType('https://docs.google.com/spreadsheets/d/4S5H6E/edit'), 'google_sheets')
})

test('detectTemplateType: Google Drawings', () => {
  assert.equal(td.detectTemplateType('https://docs.google.com/drawings/d/7D8R9A/edit'), 'google_drawings')
})

test('detectTemplateType: PDF with query string', () => {
  assert.equal(td.detectTemplateType('https://example.com/worksheet.pdf?v=1'), 'pdf')
})

test('detectTemplateType: image extensions', () => {
  assert.equal(td.detectTemplateType('https://example.com/diagram.png'), 'image')
  assert.equal(td.detectTemplateType('https://example.com/diagram.jpg'), 'image')
  assert.equal(td.detectTemplateType('https://example.com/diagram.webp'), 'image')
  assert.equal(td.detectTemplateType('https://example.com/diagram.svg'), 'image')
})

test('detectTemplateType: generic URL', () => {
  assert.equal(td.detectTemplateType('https://example.com/article'), 'generic')
})

test('detectTemplateType: invalid URL falls back to generic', () => {
  assert.equal(td.detectTemplateType('not-a-url'), 'generic')
  assert.equal(td.detectTemplateType(''), 'generic')
})

// ─── doctorTemplateUrl ────────────────────────────────────────────────────────

test('doctorTemplateUrl: Google Slides URL doctored to /copy', () => {
  const url = 'https://docs.google.com/presentation/d/1X2Y3Z/edit'
  const { doctoredUrl, type } = td.doctorTemplateUrl(url)
  assert.equal(type, 'google_slides')
  assert.ok(doctoredUrl.endsWith('/copy'), `expected /copy, got ${doctoredUrl}`)
  assert.ok(doctoredUrl.includes('1X2Y3Z'))
})

test('doctorTemplateUrl: Google Docs URL to /template/preview with mode=template_preview', () => {
  const url = 'https://docs.google.com/document/d/1A2B3C/edit'
  const { doctoredUrl, type } = td.doctorTemplateUrl(url, 'template_preview')
  assert.equal(type, 'google_docs')
  assert.ok(doctoredUrl.endsWith('/template/preview'), `expected /template/preview, got ${doctoredUrl}`)
  assert.ok(doctoredUrl.includes('1A2B3C'))
})

test('doctorTemplateUrl: Google Sheets URL doctored to /copy', () => {
  const url = 'https://docs.google.com/spreadsheets/d/4S5H6E/edit'
  const { doctoredUrl, type } = td.doctorTemplateUrl(url)
  assert.equal(type, 'google_sheets')
  assert.ok(doctoredUrl.endsWith('/copy'), `expected /copy, got ${doctoredUrl}`)
  assert.ok(doctoredUrl.includes('4S5H6E'))
})

test('doctorTemplateUrl: previewUrl is always /template/preview for Google types', () => {
  for (const [url, label] of [
    ['https://docs.google.com/document/d/1A2B3C/edit', 'google_docs'],
    ['https://docs.google.com/presentation/d/1X2Y3Z/edit', 'google_slides'],
    ['https://docs.google.com/spreadsheets/d/4S5H6E/edit', 'google_sheets'],
    ['https://docs.google.com/drawings/d/7D8R9A/edit', 'google_drawings'],
  ]) {
    const { previewUrl } = td.doctorTemplateUrl(url)
    assert.ok(previewUrl.endsWith('/template/preview'), `${label} previewUrl should be /template/preview`)
  }
})

test('doctorTemplateUrl: URL with hash fragment preserves file ID extraction', () => {
  const url = 'https://docs.google.com/presentation/d/1X2Y3Z/edit#slide=id.p'
  const { doctoredUrl } = td.doctorTemplateUrl(url)
  assert.ok(doctoredUrl.includes('1X2Y3Z'))
  assert.ok(doctoredUrl.endsWith('/copy'))
})

test('doctorTemplateUrl: URL with query params preserves file ID extraction', () => {
  const url = 'https://docs.google.com/spreadsheets/d/4S5H6E/edit?usp=sharing&rm=minimal'
  const { doctoredUrl } = td.doctorTemplateUrl(url)
  assert.ok(doctoredUrl.includes('4S5H6E'))
  assert.ok(doctoredUrl.endsWith('/copy'))
})

test('doctorTemplateUrl: non-Google URL passes through untouched', () => {
  const url = 'https://example.com/worksheet.pdf?v=1'
  const { doctoredUrl, previewUrl } = td.doctorTemplateUrl(url)
  assert.equal(doctoredUrl, url)
  assert.equal(previewUrl, url)
})

test('doctorTemplateUrl: generic URL passes through untouched', () => {
  const url = 'https://example.com/article'
  const { doctoredUrl, previewUrl } = td.doctorTemplateUrl(url)
  assert.equal(doctoredUrl, url)
  assert.equal(previewUrl, url)
})

// ─── createTemplateMaterial ───────────────────────────────────────────────────

test('createTemplateMaterial: generates a unique UUID each call', () => {
  const a = td.createTemplateMaterial({ url: 'https://docs.google.com/presentation/d/ABCDEF/edit' })
  const b = td.createTemplateMaterial({ url: 'https://docs.google.com/presentation/d/ABCDEF/edit' })
  assert.ok(typeof a.id === 'string' && a.id.length > 0, 'id must be non-empty string')
  assert.notEqual(a.id, b.id)
})

test('createTemplateMaterial: falls back to Untitled when no title given', () => {
  const m = td.createTemplateMaterial({ url: 'https://example.com/file.pdf' })
  assert.equal(m.title, 'Untitled')
})

test('createTemplateMaterial: empty string title falls back to Untitled', () => {
  const m = td.createTemplateMaterial({ url: 'https://example.com/file.pdf', title: '   ' })
  assert.equal(m.title, 'Untitled')
})

test('createTemplateMaterial: trims and uses provided title', () => {
  const m = td.createTemplateMaterial({ url: 'https://example.com/file.pdf', title: '  My Worksheet  ' })
  assert.equal(m.title, 'My Worksheet')
})

test('createTemplateMaterial: creates doctored_url for Google Slides', () => {
  const m = td.createTemplateMaterial({ url: 'https://docs.google.com/presentation/d/SLIDE_ID/edit' })
  assert.ok(m.doctored_url.endsWith('/copy'), `expected /copy, got ${m.doctored_url}`)
  assert.ok(m.doctored_url.includes('SLIDE_ID'))
  assert.ok(typeof m.preview_url === 'string', 'preview_url should be set for Google types')
  assert.ok(m.preview_url.endsWith('/template/preview'))
})

test('createTemplateMaterial: preview_url is undefined for non-Google URLs', () => {
  const m = td.createTemplateMaterial({ url: 'https://example.com/article' })
  assert.equal(m.preview_url, undefined)
})

test('createTemplateMaterial: preview_url is undefined for PDFs', () => {
  const m = td.createTemplateMaterial({ url: 'https://example.com/file.pdf' })
  assert.equal(m.preview_url, undefined)
})

test('createTemplateMaterial: allow_copy defaults to true', () => {
  const m = td.createTemplateMaterial({ url: 'https://example.com/file.pdf' })
  assert.equal(m.allow_copy, true)
})

test('createTemplateMaterial: allow_whiteboard_annotation defaults to false', () => {
  const m = td.createTemplateMaterial({ url: 'https://example.com/file.pdf' })
  assert.equal(m.allow_whiteboard_annotation, false)
})

test('createTemplateMaterial: flags can be explicitly overridden', () => {
  const m = td.createTemplateMaterial({
    url: 'https://example.com/file.pdf',
    allowCopy: false,
    allowWhiteboardAnnotation: true,
  })
  assert.equal(m.allow_copy, false)
  assert.equal(m.allow_whiteboard_annotation, true)
})

test('createTemplateMaterial: original url is preserved verbatim', () => {
  const url = 'https://docs.google.com/document/d/DOC_ID/edit?usp=sharing'
  const m = td.createTemplateMaterial({ url })
  assert.equal(m.url, url)
})

test('createTemplateMaterial: type field matches detected template type', () => {
  const cases = [
    ['https://docs.google.com/document/d/X/edit', 'google_docs'],
    ['https://docs.google.com/presentation/d/X/edit', 'google_slides'],
    ['https://docs.google.com/spreadsheets/d/X/edit', 'google_sheets'],
    ['https://docs.google.com/drawings/d/X/edit', 'google_drawings'],
    ['https://example.com/file.pdf', 'pdf'],
    ['https://example.com/img.png', 'image'],
    ['https://example.com/article', 'generic'],
  ]
  for (const [url, expectedType] of cases) {
    const m = td.createTemplateMaterial({ url })
    assert.equal(m.type, expectedType, `type for ${url}`)
  }
})

// ─── extractGoogleDriveFileId ─────────────────────────────────────────────────

test('extractGoogleDriveFileId: extracts ID from Docs URL', () => {
  assert.equal(td.extractGoogleDriveFileId('https://docs.google.com/document/d/1A2B3C/edit'), '1A2B3C')
})

test('extractGoogleDriveFileId: extracts ID from Slides URL with hash', () => {
  assert.equal(
    td.extractGoogleDriveFileId('https://docs.google.com/presentation/d/1X2Y3Z/edit#slide=id.p'),
    '1X2Y3Z',
  )
})

test('extractGoogleDriveFileId: extracts ID from Sheets URL', () => {
  assert.equal(td.extractGoogleDriveFileId('https://docs.google.com/spreadsheets/d/4S5H6E/edit'), '4S5H6E')
})

test('extractGoogleDriveFileId: extracts ID from Drawings URL', () => {
  assert.equal(td.extractGoogleDriveFileId('https://docs.google.com/drawings/d/7D8R9A/edit'), '7D8R9A')
})

test('extractGoogleDriveFileId: extracts ID from Drive file link', () => {
  assert.equal(
    td.extractGoogleDriveFileId('https://drive.google.com/file/d/DRIVE_FILE_ID/view?usp=sharing'),
    'DRIVE_FILE_ID',
  )
})

test('extractGoogleDriveFileId: returns null for non-Google URL', () => {
  assert.equal(td.extractGoogleDriveFileId('https://example.com/article'), null)
})

test('extractGoogleDriveFileId: returns null for plain string', () => {
  assert.equal(td.extractGoogleDriveFileId('not-a-url'), null)
})

test('extractGoogleDriveFileId: returns null for Google URL without /d/ pattern', () => {
  assert.equal(td.extractGoogleDriveFileId('https://docs.google.com/presentation/'), null)
})

// ─── getTemplateBadgeInfo ─────────────────────────────────────────────────────

test('getTemplateBadgeInfo: all template types return label, color, icon, description', () => {
  const types = ['google_docs', 'google_slides', 'google_sheets', 'google_drawings', 'pdf', 'image', 'generic']
  for (const type of types) {
    const badge = td.getTemplateBadgeInfo(type)
    assert.ok(typeof badge.label === 'string' && badge.label.length > 0, `label for ${type}`)
    assert.ok(typeof badge.color === 'string' && badge.color.length > 0, `color for ${type}`)
    assert.ok(typeof badge.icon === 'string' && badge.icon.length > 0, `icon for ${type}`)
    assert.ok(typeof badge.description === 'string' && badge.description.length > 0, `description for ${type}`)
  }
})

test('getTemplateBadgeInfo: google_docs uses blue color', () => {
  assert.equal(td.getTemplateBadgeInfo('google_docs').color, '#4285F4')
})

test('getTemplateBadgeInfo: google_slides uses yellow color', () => {
  assert.equal(td.getTemplateBadgeInfo('google_slides').color, '#FBBC05')
})

test('getTemplateBadgeInfo: google_sheets uses green color', () => {
  assert.equal(td.getTemplateBadgeInfo('google_sheets').color, '#34A853')
})

test('getTemplateBadgeInfo: google_drawings uses red color', () => {
  assert.equal(td.getTemplateBadgeInfo('google_drawings').color, '#EA4335')
})

test('getTemplateBadgeInfo: pdf and image badges have distinct labels', () => {
  const pdf = td.getTemplateBadgeInfo('pdf')
  const img = td.getTemplateBadgeInfo('image')
  assert.equal(pdf.label, 'PDF')
  assert.equal(img.label, 'Image')
})

// ─── detectTemplateType with title hint ──────────────────────────────────────

test('detectTemplateType: relative /api/learning-files path with .pdf title returns pdf', () => {
  assert.equal(td.detectTemplateType('/api/learning-files/abc123?preview=1', 'worksheet.pdf'), 'pdf')
})

test('detectTemplateType: relative /api/learning-files path with .png title returns image', () => {
  assert.equal(td.detectTemplateType('/api/learning-files/abc123?preview=1', 'diagram.png'), 'image')
})

test('detectTemplateType: relative /api/learning-files path with no hint returns generic', () => {
  assert.equal(td.detectTemplateType('/api/learning-files/abc123?preview=1'), 'generic')
})

// ─── createTemplateMaterial with custom type override ────────────────────────

test('createTemplateMaterial: custom type override is respected', () => {
  const m = td.createTemplateMaterial({
    url: '/api/learning-files/abc123?preview=1',
    title: 'worksheet.pdf',
    type: 'pdf',
  })
  assert.equal(m.type, 'pdf')
})

test('createTemplateMaterial: custom type generic overrides auto-detected pdf', () => {
  const m = td.createTemplateMaterial({
    url: 'https://example.com/file.pdf',
    type: 'generic',
  })
  assert.equal(m.type, 'generic')
})

// ─── AssignmentsClient templateMaterials in payload ─────────────────────────

test('AssignmentsClient: handleSaveAssignment payload includes templateMaterials', () => {
  const src = read('src/app/(dashboard)/assignments/AssignmentsClient.tsx')
  assert.match(src, /templateMaterials:\s*builderTemplateMaterials/)
})

test('AssignmentsClient: handleOpenEditBuilder restores template_materials', () => {
  const src = read('src/app/(dashboard)/assignments/AssignmentsClient.tsx')
  assert.match(src, /setBuilderTemplateMaterials\(a\.template_materials/)
})

test('AssignmentsClient: file upload handler is defined', () => {
  const src = read('src/app/(dashboard)/assignments/AssignmentsClient.tsx')
  assert.match(src, /handleBuilderFileUpload/)
  assert.match(src, /builderFileInputRef/)
})

// ─── Draft Work Link / Submission Schema ──────────────────────────────────────

test('draft route: stores work link in quiz_answers._work_link', () => {
  const src = read('src/app/api/assignments/[id]/submissions/draft/route.ts')
  assert.match(src, /_work_link/)
  assert.match(src, /studentWorkLink/)
})

test('draft route: stores canvas ID in quiz_answers._canvas_id', () => {
  const src = read('src/app/api/assignments/[id]/submissions/draft/route.ts')
  assert.match(src, /_canvas_id/)
  assert.match(src, /studentCanvasId/)
})

test('draft route: validates studentWorkLink must be a string', () => {
  const src = read('src/app/api/assignments/[id]/submissions/draft/route.ts')
  assert.match(src, /typeof studentWorkLink !== 'string'/)
  assert.match(src, /studentWorkLink must be a string/)
})

test('draft route: creates bare record with submission_type draft', () => {
  const src = read('src/app/api/assignments/[id]/submissions/draft/route.ts')
  assert.match(src, /submission_type.*draft|draft.*submission_type/)
})

test('draft route: restricted to student role only', () => {
  const src = read('src/app/api/assignments/[id]/submissions/draft/route.ts')
  assert.match(src, /role !== 'student'/)
  assert.match(src, /Only students may save draft work links/)
})

test('template_materials array serialization in POST /api/assignments', () => {
  const src = read('src/app/api/assignments/route.ts')
  assert.match(src, /template_materials/)
  assert.match(src, /Array\.isArray\(templateMaterials\)/)
})

test('template_materials array serialization in PATCH /api/assignments/[id]', () => {
  const src = read('src/app/api/assignments/[id]/route.ts')
  assert.match(src, /template_materials/)
  assert.match(src, /Array\.isArray\(rawMaterials\)/)
})

test('AssignmentDefinition type includes template_materials field', () => {
  const src = read('src/types/assignments.ts')
  assert.match(src, /template_materials/)
  assert.match(src, /TemplateMaterial/)
})

test('assignments-server: AssignmentRow includes template_materials', () => {
  const src = read('src/lib/assignments-server.ts')
  assert.match(src, /template_materials/)
  assert.match(src, /TemplateMaterial/)
})
