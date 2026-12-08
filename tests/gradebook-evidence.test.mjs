import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const read = (p) => fs.readFileSync(file(p), 'utf8').replace(/\r\n/g, '\n')
const g = loadTypescript(file('src/lib/gradebook.ts'))
const access = loadTypescript(file('src/lib/gradebook-access.ts'), { '@/lib/gradebook': g })

const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const validate = (evidence) => g.validateScoreInput({ level: 2, evidence })

// ---- validation -------------------------------------------------------------------------------

test('evidence titles are trimmed and capped at 120 characters', () => {
  const r = validate([{ file_id: id(1), title: `  ${'x'.repeat(300)}  ` }])
  assert.equal(r.ok, true)
  assert.equal(r.value.evidence[0].title.length, 120)
  assert.equal(validate([{ file_id: id(1), title: '  Photo  ' }]).value.evidence[0].title, 'Photo')
})

test('the same file attached twice is kept once', () => {
  const r = validate([{ file_id: id(1), title: 'A' }, { file_id: id(1), title: 'B' }, { file_id: id(2) }])
  assert.deepEqual(r.value.evidence.map((e) => e.file_id), [id(1), id(2)])
  assert.equal(r.value.evidence[0].title, 'A')
})

test('at most 6 evidence items per score', () => {
  const six = Array.from({ length: 6 }, (_, i) => ({ file_id: id(i + 1) }))
  assert.equal(validate(six).ok, true)
  const seven = [...six, { file_id: id(7) }]
  const r = validate(seven)
  assert.equal(r.ok, false)
  assert.match(r.errors[0], /up to 6/)
  assert.equal(g.MAX_EVIDENCE_ITEMS, 6)
  // duplicates do not count towards the cap
  assert.equal(validate([...six, { file_id: id(1) }]).ok, true)
})

test('links must stay http or https', () => {
  assert.equal(validate([{ url: 'javascript:alert(1)' }]).ok, false)
  assert.equal(validate([{ url: 'https://example.com/a.png', title: 'x' }]).ok, true)
  assert.equal(validate([{ url: '/weekly-theme?class=123', title: 'Lesson: Fractions (Monday)' }]).ok, true)
})

test('unknownEvidenceFileIds lists ids not found for the school', () => {
  const ev = [{ file_id: id(1) }, { file_id: id(2) }, { url: 'https://x.test' }]
  assert.deepEqual(g.unknownEvidenceFileIds(ev, [id(1)]), [id(2)])
  assert.deepEqual(g.unknownEvidenceFileIds(ev, [id(1), id(2)]), [])
  assert.deepEqual(g.unknownEvidenceFileIds([], []), [])
})

// ---- normalizeEvidence & kinds ----------------------------------------------------------------

test('evidenceKind uses the media type, then the extension, then link', () => {
  assert.equal(g.evidenceKind({ mediaType: 'image/png' }), 'image')
  assert.equal(g.evidenceKind({ mediaType: 'audio/webm;codecs=opus' }), 'audio')
  assert.equal(g.evidenceKind({ mediaType: 'application/pdf', name: 'a.png' }), 'document')
  assert.equal(g.evidenceKind({ mediaType: 'text/lesson' }), 'document')
  assert.equal(g.evidenceKind({ name: 'Drawing.JPG', fileId: id(1) }), 'image')
  assert.equal(g.evidenceKind({ name: 'clip.m4a', fileId: id(1) }), 'audio')
  assert.equal(g.evidenceKind({ name: 'notes', fileId: id(1) }), 'document')
  assert.equal(g.evidenceKind({ url: 'https://x.test/a.png' }), 'link')
})

test('normalizeEvidence returns the parent-facing shape and drops unknown shapes', () => {
  const raw = [
    { file_id: id(1), title: 'Work.png' },
    { file_id: id(1), title: 'dup' },
    { file_id: 'not-a-uuid', title: 'bad id' },
    { url: 'https://example.com/v', title: 'Video' },
    { url: 'ftp://example.com/v' },
    { title: 'nothing' },
    null,
    'text',
    [],
    { file_id: id(2) },
  ]
  const out = g.normalizeEvidence(raw, { [id(2)]: 'audio/mp4' })
  assert.deepEqual(JSON.parse(JSON.stringify(out)), [
    { fileId: id(1), title: 'Work.png', kind: 'image' },
    { url: 'https://example.com/v', title: 'Video', kind: 'link' },
    { fileId: id(2), title: 'Student work', kind: 'audio' },
  ])
  for (const bad of [null, undefined, 'x', 5, {}]) assert.deepEqual(g.normalizeEvidence(bad), [])
})

test('normalizeEvidence caps at 6 and caps titles at 120', () => {
  const many = Array.from({ length: 9 }, (_, i) => ({ file_id: id(i + 1), title: 'y'.repeat(500) }))
  const out = g.normalizeEvidence(many)
  assert.equal(out.length, 6)
  assert.equal(out[0].title.length, 120)
})

test('evidenceFileUrl is the existing authorised file path', () => {
  assert.equal(g.evidenceFileUrl(id(1)), `/api/learning-files/${id(1)}`)
})

// ---- evidence options -------------------------------------------------------------------------

test('buildEvidenceOptions lists only the student\'s own file work, newest session first', () => {
  const sessions = [
    { id: 's1', starts_at: '2026-10-01T09:00:00Z', activity_snapshot: { title: 'Fractions' } },
    { id: 's2', starts_at: '2026-11-01T09:00:00Z', activity_snapshot: { title: 'Decimals' } },
  ]
  const work = [
    { session_id: 's1', student_id: 'a', resources: [{ title: 'Page', file_id: id(1) }, { title: 'Link', url: 'https://x.test' }] },
    { session_id: 's2', student_id: 'a', resources: [{ title: 'Voice', file_id: id(2) }, { title: 'Page', file_id: id(1) }] },
    { session_id: 's2', student_id: 'b', resources: [{ title: 'Other child', file_id: id(3) }] },
    { session_id: 's9', student_id: 'a', resources: [{ title: 'Other class', file_id: id(4) }] },
  ]
  const files = [
    { id: id(1), media_type: 'image/png' },
    { id: id(2), media_type: 'audio/webm' },
    { id: id(3), media_type: 'image/png' },
  ]
  const out = g.buildEvidenceOptions(sessions, work, files, 'a')
  assert.deepEqual(out.map((o) => [o.fileId, o.kind, o.sessionTitle, o.sessionDate]), [
    [id(2), 'audio', 'Decimals', '2026-11-01'],
    [id(1), 'image', 'Decimals', '2026-11-01'],
  ])
})

test('buildEvidenceOptions skips files that are not known for the school', () => {
  const out = g.buildEvidenceOptions(
    [{ id: 's1', starts_at: '2026-10-01T00:00:00Z' }],
    [{ session_id: 's1', student_id: 'a', resources: [{ title: 'Ghost', file_id: id(9) }] }],
    [],
    'a',
  )
  assert.deepEqual(out, [])
})

// ---- endpoint auth rules ----------------------------------------------------------------------

const CLASS_A = { id: id(100), name: 'Algebra', student_ids: [id(10), id(11)] }
const ctx = (role, vis = { gradebook: true }, classes = [CLASS_A]) => ({ role, moduleVisibility: vis, classes })

test('evidence-options: operator and assigned teacher only, module required, student on roster', () => {
  assert.equal(access.authorizeEvidenceOptions(ctx('operator'), CLASS_A.id, id(10)).ok, true)
  assert.equal(access.authorizeEvidenceOptions(ctx('teacher_guide'), CLASS_A.id, id(10)).ok, true)
  for (const role of ['student', 'parent', undefined]) assert.equal(access.authorizeEvidenceOptions(ctx(role), CLASS_A.id, id(10)).status, 403)
  assert.equal(access.authorizeEvidenceOptions(ctx('operator', { gradebook: false }), CLASS_A.id, id(10)).status, 403)
  // a teacher who does not guide the class
  assert.equal(access.authorizeEvidenceOptions(ctx('teacher_guide', { gradebook: true }, []), CLASS_A.id, id(10)).status, 403)
  assert.equal(access.authorizeEvidenceOptions(ctx('operator'), CLASS_A.id, id(99)).status, 422)
  assert.equal(access.authorizeEvidenceOptions(ctx('operator'), CLASS_A.id, 'nope').status, 400)
  assert.equal(access.authorizeEvidenceOptions(ctx('operator'), 'nope', id(10)).status, 400)
})

// ---- file access matrix -----------------------------------------------------------------------

const SCHOOL = id(500)
const OTHER_SCHOOL = id(501)
const FILE = { id: id(1), school_id: SCHOOL }
const score = (over = {}) => ({
  school_id: SCHOOL,
  student_id: id(10),
  class_id: CLASS_A.id,
  evidence: [{ file_id: FILE.id, title: 'Work' }],
  ...over,
})
const viewer = (over) => ({ role: 'parent', classIds: [], studentIds: [], schoolIds: [SCHOOL], ...over })
const can = (v, scores = [score()], f = FILE) => access.canAccessEvidenceFile(v, f, scores)

test('evidence file access: staff of the score\'s class', () => {
  assert.equal(can(viewer({ role: 'teacher_guide', classIds: [CLASS_A.id] })), true)
  assert.equal(can(viewer({ role: 'teacher_guide', classIds: [id(101)] })), false)
  assert.equal(can(viewer({ role: 'operator', classIds: [CLASS_A.id] })), true)
})

test('evidence file access: the student the score belongs to', () => {
  assert.equal(can(viewer({ role: 'student', studentIds: [id(10)] })), true)
  assert.equal(can(viewer({ role: 'student', studentIds: [id(11)] })), false)
})

test('evidence file access: linked parent only', () => {
  assert.equal(can(viewer({ studentIds: [id(10), id(12)] })), true)
  assert.equal(can(viewer({ studentIds: [] })), false) // unlinked
  assert.equal(can(viewer({ studentIds: [id(12)] })), false) // parent of a different child
})

test('evidence file access: cross-school, unattached files and unknown roles get nothing', () => {
  assert.equal(can(viewer({ studentIds: [id(10)], schoolIds: [OTHER_SCHOOL] })), false)
  assert.equal(can(viewer({ studentIds: [id(10)] }), [score({ school_id: OTHER_SCHOOL })]), false)
  assert.equal(can(viewer({ studentIds: [id(10)] }), [], FILE), false)
  assert.equal(can(viewer({ studentIds: [id(10)] }), [score({ evidence: [{ file_id: id(2) }] })]), false)
  assert.equal(can(viewer({ studentIds: [id(10)] }), [score({ evidence: [{ url: 'https://x.test' }] })]), false)
  assert.equal(can(viewer({ studentIds: [id(10)] }), [score({ evidence: 'garbage' })]), false)
  assert.equal(can(viewer({ role: 'visitor', studentIds: [id(10)], classIds: [CLASS_A.id] })), false)
})

test('a parent gets no access to another file of the same student', () => {
  const other = { id: id(2), school_id: SCHOOL }
  assert.equal(can(viewer({ studentIds: [id(10)] }), [score()], other), false)
})

// ---- source wiring ----------------------------------------------------------------------------

test('scores route verifies evidence files against the school and answers 422', () => {
  const src = read('src/app/api/gradebook/scores/route.ts')
  assert.match(src, /findMissingEvidenceFiles\(\s*c\.ctx\.schoolId/)
  assert.match(src, /status: 422/)
  const server = read('src/lib/gradebook-server.ts')
  assert.match(server, /from\('learning_files'\)\.select\('id'\)\.eq\('school_id', schoolId\)/)
  assert.match(server, /\.contains\('evidence', \[\{ file_id: fileId \}\]\)/)
})

test('evidence-options route is gated and scoped to the student and school', () => {
  const src = read('src/app/api/gradebook/evidence-options/route.ts')
  assert.match(src, /gradebookContext\(\)/)
  assert.match(src, /authorizeEvidenceOptions\(/)
  assert.match(src, /\.eq\('student_id', access\.studentId\)/)
  assert.match(src, /\.eq\('school_id', schoolId\)/)
  assert.equal((src.match(/\.eq\('school_id', schoolId\)/g) || []).length, 3)
})

test('learning file route lets parents through only via the evidence helper', () => {
  const src = read('src/app/api/learning-files/[id]/route.ts')
  assert.match(src, /canAccessEvidenceFile\(/)
  assert.match(src, /listScoresWithEvidenceFile\(file\.school_id/)
  assert.match(src, /a\.role !== 'parent'/)
  assert.doesNotMatch(src, /if \(a\.role === 'parent'\)\s*\n\s*return/)
  assert.match(src, /\.in\('school_id', a\.schoolIds\)/)
})

test('grading drawer has the evidence section wired to the picker, upload and cap', () => {
  const client = read('src/app/(dashboard)/gradebook/GradebookClient.tsx')
  assert.match(client, /<EvidencePicker/)
  assert.match(client, /evidence: evidence\.map\(toStored\)/)
  const picker = read('src/app/(dashboard)/gradebook/EvidencePicker.tsx')
  assert.match(picker, /Pick from student's work/)
  assert.match(picker, /Upload a photo or file/)
  assert.match(picker, /\/api\/learning-files'/)
  assert.match(picker, /\/api\/gradebook\/evidence-options\?/)
  assert.match(picker, /MAX_EVIDENCE_ITEMS/)
  assert.match(picker, /aria-label=\{`Remove /)
  assert.match(picker, /\?preview=1/)
  assert.match(picker, /BookOpen/)
  assert.match(picker, /Link lesson/)
  assert.match(picker, /\/api\/weekly-themes\?/)
  assert.match(picker, /text\/lesson/)
  assert.doesNotMatch(picker, /Sparkle|Wand/)
})
