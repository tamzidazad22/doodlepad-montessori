import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

// Pure tests only: sanitizer, file rules and "only the question is required" validation. No database.
const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const rt = loadTypescript(file('src/lib/rich-text.ts'))
const files = loadTypescript(file('src/lib/weekly-theme-files.ts'))
const calendar = loadTypescript(file('src/lib/week-calendar.ts'))
const wt = loadTypescript(file('src/lib/weekly-theme.ts'), {
  '@/lib/week-calendar': calendar,
  '@/lib/rich-text': rt,
  '@/lib/weekly-theme-files': files,
})

const SCHOOL = '11111111-1111-4111-8111-111111111111'

// ---- sanitizer --------------------------------------------------------------------------------
test('sanitizer keeps the allowed formatting', () => {
  const html = '<h2>Hi</h2><p>One <strong>bold</strong> and <em>soft</em><br></p><ul><li>a</li></ul><ol><li>b</li></ol><h3>x</h3>'
  assert.equal(rt.sanitizeRichHtml(html), html)
})

test('sanitizer removes scripts, handlers, styles and unknown tags but keeps text', () => {
  assert.equal(rt.sanitizeRichHtml('<p onclick="x()">Hi</p><script>alert(1)</script>'), '<p>Hi</p>')
  assert.equal(rt.sanitizeRichHtml('<style>p{}</style><div><span style="color:red">Hey</span></div>'), 'Hey')
  assert.equal(rt.sanitizeRichHtml('<img src=x onerror=alert(1)><p>ok</p>'), '<p>ok</p>')
  assert.equal(rt.sanitizeRichHtml('<iframe src="https://evil"></iframe>text'), 'text')
  assert.equal(rt.sanitizeRichHtml('<p>a</p><!-- <script>x</script> -->'), '<p>a</p>')
  assert.doesNotMatch(rt.sanitizeRichHtml('<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>'), /<script/)
})

test('sanitizer allows only http, https and mailto links and adds rel', () => {
  const ok = rt.sanitizeRichHtml('<a href="https://example.com/a?b=1&c=2">x</a>')
  assert.match(ok, /^<a href="https:\/\/example\.com\/a\?b=1&amp;c=2" rel="noopener noreferrer nofollow" target="_blank">x<\/a>$/)
  assert.match(rt.sanitizeRichHtml('<a href="mailto:a@b.co">m</a>'), /href="mailto:a@b\.co"/)
  for (const bad of [
    'javascript:alert(1)',
    ' JaVaScRiPt:alert(1)',
    'java\tscript:alert(1)',
    '&#106;avascript:alert(1)',
    'data:text/html;base64,AAAA',
    'vbscript:x',
    '//evil.com',
    '/relative',
  ]) {
    assert.equal(rt.sanitizeRichHtml(`<a href="${bad}">x</a>`), 'x', bad)
  }
  assert.equal(rt.sanitizeRichHtml('<a>no href</a>'), 'no href')
})

test('sanitizer closes open tags, drops stray closers, is idempotent and handles junk input', () => {
  assert.equal(rt.sanitizeRichHtml('<p><strong>open'), '<p><strong>open</strong></p>')
  assert.equal(rt.sanitizeRichHtml('</p>text</li>'), 'text')
  assert.equal(rt.sanitizeRichHtml('<b>bold</b><i>it</i>'), '<strong>bold</strong><em>it</em>')
  const once = rt.sanitizeRichHtml('<p>a &amp; b <a href="https://x.co/?a=1&b=2">l</a></p><script>x</script>')
  assert.equal(rt.sanitizeRichHtml(once), once)
  for (const junk of [null, undefined, 5, {}, '', '<', '<<>>', '<p', 'a < b > c']) assert.equal(typeof rt.sanitizeRichHtml(junk), 'string')
  assert.equal(rt.sanitizeRichHtml('a < b'), 'a  b') // a stray "<" is dropped, the text is kept
})

test('plain text helpers', () => {
  assert.equal(rt.htmlToPlainText('<p>Hello <strong>there</strong></p><ul><li>one</li><li>two</li></ul>'), 'Hello there one two')
  assert.equal(rt.isRichTextEmpty('<p></p>'), true)
  assert.equal(rt.isRichTextEmpty(''), true)
  assert.equal(rt.isRichTextEmpty('<p>x</p>'), false)
  assert.equal(rt.plainTextToHtml('Line one\nline two\n\nNext <b>'), '<p>Line one<br>line two</p><p>Next &lt;b&gt;</p>')
  assert.equal(rt.plainTextToHtml('  '), '')
})

// ---- validation: only the question is required ---------------------------------------------------
test('only the question is required; everything else is optional', () => {
  const r = wt.validateThemeInput({ week_start: '2026-11-18', question: ' Why do seasons change? ' })
  assert.equal(r.ok, true)
  assert.deepEqual(r.value, {
    week_start: '2026-11-16',
    question: 'Why do seasons change?',
    summary: '',
    description_html: '',
    thumbnail_path: null,
    attachments: [],
    subject_focus: [],
  })
  for (const question of ['', '   ', undefined, null, 4]) {
    const bad = wt.validateThemeInput({ week_start: '2026-11-16', question })
    assert.equal(bad.ok, false)
    assert.equal(bad.errors.length, 1)
    assert.match(bad.errors[0], /question/i)
  }
})

test('description is sanitized when saved, empty editor html becomes empty, and has a size limit', () => {
  const v = (description_html) => wt.validateThemeInput({ week_start: '2026-11-16', question: 'Q', description_html })
  assert.equal(v('<p>Hi</p><script>x()</script>').value.description_html, '<p>Hi</p>')
  assert.equal(v('<p></p>').value.description_html, '')
  assert.equal(v(null).value.description_html, '')
  assert.equal(v(7).ok, false)
  assert.equal(v('<p>' + 'x'.repeat(wt.MAX_DESCRIPTION_LENGTH) + '</p>').ok, false)
})

test('subjects may have no focus text', () => {
  const r = wt.validateThemeInput({ week_start: '2026-11-16', question: 'Q', subject_focus: [{ subject: 'Math' }, { subject: 'Art', focus: '' }] })
  assert.equal(r.ok, true)
  assert.deepEqual(r.value.subject_focus, [{ subject: 'Math', focus: '' }, { subject: 'Art', focus: '' }])
})

test('thumbnail and attachments are validated', () => {
  const att = { name: 'a.pdf', path: `weekly-themes/${SCHOOL}/x/a.pdf`, size: 10, type: 'application/pdf' }
  const ok = wt.validateThemeInput({ week_start: '2026-11-16', question: 'Q', thumbnail_path: att.path, attachments: [att] })
  assert.equal(ok.ok, true)
  assert.equal(ok.value.thumbnail_path, att.path)
  assert.deepEqual(ok.value.attachments, [att])
  assert.equal(wt.validateThemeInput({ week_start: '2026-11-16', question: 'Q', attachments: 'nope' }).ok, false)
  assert.equal(wt.validateThemeInput({ week_start: '2026-11-16', question: 'Q', attachments: [{ name: 'x' }] }).ok, false)
  assert.equal(wt.validateThemeInput({ week_start: '2026-11-16', question: 'Q', attachments: Array.from({ length: 11 }, () => att) }).ok, false)
})

test('themeSummaryLine uses the description, falling back to the legacy summary', () => {
  assert.equal(wt.themeSummaryLine({ question: 'Why?', summary: '', description_html: '<p>Because. More.</p>' }), 'Why? Because.')
  assert.equal(wt.themeSummaryLine({ question: 'Why?', summary: 'Old text. Two.' }), 'Why? Old text.')
  assert.equal(wt.themeSummaryLine({ question: 'Why?', summary: '' }), 'Why?')
})

// ---- file rules -------------------------------------------------------------------------------
test('upload checks: kinds, types and size limits', () => {
  const MB = 1024 * 1024
  assert.equal(files.checkThemeUpload('thumbnail', { size: 1 * MB, type: 'image/png' }).ok, true)
  assert.equal(files.checkThemeUpload('thumbnail', { size: 6 * MB, type: 'image/png' }).status, 413)
  assert.equal(files.checkThemeUpload('thumbnail', { size: 10, type: 'application/pdf' }).status, 415)
  assert.equal(files.checkThemeUpload('attachment', { size: 9 * MB, type: 'application/pdf' }).ok, true)
  assert.equal(files.checkThemeUpload('attachment', { size: 11 * MB, type: 'application/pdf' }).status, 413)
  assert.equal(files.checkThemeUpload('attachment', { size: 10, type: 'application/x-msdownload' }).status, 415)
  assert.equal(files.checkThemeUpload('attachment', { size: 10, type: 'text/html' }).status, 415)
  assert.equal(files.checkThemeUpload('attachment', { size: 10, type: 'image/svg+xml' }).status, 415)
  assert.equal(files.checkThemeUpload('other', { size: 10, type: 'image/png' }).status, 400)
  assert.equal(files.checkThemeUpload('thumbnail', { size: 0, type: 'image/png' }).status, 400)
})

test('files stay inside the school folder', () => {
  assert.equal(files.pathBelongsToSchool(`weekly-themes/${SCHOOL}/a/b.png`, SCHOOL), true)
  assert.equal(files.pathBelongsToSchool(`weekly-themes/22222222-2222-4222-8222-222222222222/a/b.png`, SCHOOL), false)
  assert.equal(files.pathBelongsToSchool(`weekly-themes/${SCHOOL}/../other/b.png`, SCHOOL), false)
  assert.equal(files.pathBelongsToSchool('announcements/x', SCHOOL), false)
  assert.equal(files.pathBelongsToSchool(null, SCHOOL), false)
  assert.equal(files.cleanFileName('a/b\\c\u0001.pdf'), 'abc.pdf')
  assert.equal(files.cleanFileName(''), 'Attachment')
})
