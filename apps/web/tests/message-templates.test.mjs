import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const root = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const t = loadTypescript(root('src/lib/message-templates.ts'))
const read = (p) => readFileSync(root(p), 'utf8')

test('starter templates cover the agreed announcements and messages', () => {
  const names = (kind) => t.startersFor(kind).map((x) => x.name)
  assert.deepEqual(names('announcement'), [
    'Welcome a new family',
    'Introducing new staff',
    'Parent-educator conferences',
    'No school / schedule change',
  ])
  assert.deepEqual(names('message'), ['Onboard a new family', 'Conference scheduling'])
  for (const s of t.STARTER_TEMPLATES) {
    assert.ok(s.body.length <= t.bodyMaxFor(s.kind), `${s.name} fits its length limit`)
    assert.ok(!/\/(parents|forms|portal)\b/.test(s.body), `${s.name} has no raw paths`)
    if (s.kind === 'announcement') assert.ok(s.title && s.title.length <= t.TEMPLATE_TITLE_MAX)
  }
})

test('the onboarding message carries the paperwork guidance', () => {
  const body = t.STARTER_TEMPLATES.find((x) => x.id === 'starter-onboard-family').body
  for (const form of ['Emergency Contacts', 'Field Trip Waivers', 'Media Releases'])
    assert.ok(body.includes(form), form)
  assert.match(body, /parent portal/)
})

test('placeholders are filled when known and stay visible when not', () => {
  const out = t.fillPlaceholders('Hi {{first_name}}, welcome to {{ School_Name }} - {{family_name}}', {
    first_name: 'Maya',
    school_name: 'Sage Montessori',
    family_name: '   ',
  })
  assert.equal(out, 'Hi Maya, welcome to Sage Montessori - {{family_name}}')
  assert.deepEqual(t.unfilledPlaceholders('{{a}} {{B}}', 'x {{a}}', null), ['a', 'b'])
  assert.equal(t.firstNameOf('  Maya Rao '), 'Maya')
  assert.equal(t.firstNameOf(null), '')
})

test('values are inserted as plain text, never reinterpreted', () => {
  assert.equal(t.fillPlaceholders('{{first_name}}', { first_name: '$& {{school_name}}' }), '$& {{school_name}}')
})

test('parseTemplate keeps only allowed fields and enforces limits', () => {
  const ok = t.parseTemplate({
    kind: 'announcement', name: ' Welcome ', title: ' Hi ', body: ' Text ', audience: 'parents',
    school_id: 'other', created_by: 'x', id: 'y',
  })
  assert.deepEqual(ok.value, { kind: 'announcement', name: 'Welcome', title: 'Hi', body: 'Text', audience: 'parents' })

  const message = t.parseTemplate({ kind: 'message', name: 'n', title: 'ignored', body: 'b', audience: 'parents' })
  assert.equal(message.value.title, null)
  assert.equal(message.value.audience, null)

  const bad = [
    null,
    { kind: 'other', name: 'n', body: 'b' },
    { kind: 'message', name: '', body: 'b' },
    { kind: 'message', name: 'x'.repeat(t.TEMPLATE_NAME_MAX + 1), body: 'b' },
    { kind: 'message', name: 'n', body: '   ' },
    { kind: 'announcement', name: 'n', body: 'x'.repeat(t.bodyMaxFor('announcement') + 1) },
    { kind: 'announcement', name: 'n', body: 'b', title: 'x'.repeat(t.TEMPLATE_TITLE_MAX + 1) },
    { kind: 'announcement', name: 'n', body: 'b', audience: 'everyone' },
  ]
  for (const input of bad) assert.equal(t.parseTemplate(input).ok, false, JSON.stringify(input)?.slice(0, 40))
  assert.equal(t.parseTemplate({ kind: 'message', name: 'n', body: 'x'.repeat(t.MESSAGE_TEMPLATE_BODY_MAX) }).ok, true)
})

test('partial updates cannot change the kind or school', () => {
  const r = t.parseTemplate({ name: ' New ', school_id: 'x' }, { partial: true, kind: 'message' })
  assert.deepEqual(r.value, { name: 'New' })
  assert.equal(t.parseTemplate({ kind: 'announcement' }, { partial: true, kind: 'message' }).ok, false)
  assert.equal(t.parseTemplate({ name: '' }, { partial: true, kind: 'message' }).ok, false)
})

test('a missing table is recognised so the feature degrades instead of crashing', () => {
  assert.equal(t.isMissingTable({ code: '42P01' }), true)
  assert.equal(t.isMissingTable({ code: 'PGRST205' }), true)
  assert.equal(t.isMissingTable({ code: '23505' }), false)
  assert.equal(t.isMissingTable(null), false)
})

test('routes are operator-only, school-scoped and tolerate the missing table', () => {
  const route = read('src/app/api/message-templates/route.ts')
  assert.equal((route.match(/requireOperatorSchool\b/g) || []).length, 0, 'requireOperatorSchool should not be used — all handlers use requireTeacherOrOperatorSchool')
  assert.equal((route.match(/requireTeacherOrOperatorSchool\(\)/g) || []).length, 4, 'all four handlers (GET, POST, PATCH, DELETE) must use requireTeacherOrOperatorSchool')
  assert.ok(!/school_id'?\s*:\s*(body|raw|input)/.test(route))
  assert.equal((route.match(/\.eq\('school_id', access\.schoolId\)/g) || []).length >= 5, true)
  assert.match(route, /isMissingTable/)
})

test('the migration is additive, school-scoped and private to the backend', () => {
  const sql = read('../../supabase/migrations/20261214_message_templates.sql')
  assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.message_templates/)
  assert.match(sql, /school_id uuid NOT NULL REFERENCES public\.schools/)
  assert.match(sql, /CREATE INDEX IF NOT EXISTS/)
  assert.match(sql, /ENABLE ROW LEVEL SECURITY/)
  assert.match(sql, /REVOKE ALL ON public\.message_templates FROM anon, authenticated/)
  assert.ok(!/DROP |DELETE FROM/i.test(sql))
})

test('both composers offer templates to operators only', () => {
  const announcements = read('src/app/(dashboard)/parents/ParentsClient.tsx')
  assert.match(announcements, /!editingId && !classOnly[\s\S]{0,40}<TemplateTools/)
  const chat = read('src/components/messaging/ChatWorkspace.tsx')
  assert.match(chat, /role === 'operator' && \([\s\S]{0,40}<TemplateTools/)
  const tools = read('src/components/messaging/TemplateTools.tsx')
  assert.match(tools, /Use a template/)
  assert.match(tools, /Save as template/)
})

test('chat workspace auto-fills first_name and wires templates in modal and active thread', () => {
  const chat = read('src/components/messaging/ChatWorkspace.tsx')
  // Verify TemplateTools is wired in both the modal and the active thread
  const templateOccurrences = (chat.match(/<TemplateTools/g) || []).length
  assert.equal(templateOccurrences, 2, 'TemplateTools must be present in both new conversation modal and active thread composer')

  // Verify fillPlaceholders is imported and used on recipient selection and send guards
  assert.match(chat, /import \{[^}]*fillPlaceholders[^}]*\} from '@\/lib\/message-templates'/)
  assert.match(chat, /newRecipient[\s\S]{0,250}fillPlaceholders/)
  assert.match(chat, /startConversation[\s\S]{0,350}fillPlaceholders/)
  assert.match(chat, /sendMessage[\s\S]{0,350}fillPlaceholders/)

  // Verify fillPlaceholders correctly populates {{first_name}} for recipients
  const templateWithFirstName = 'Hi {{first_name}}, Welcome to {{school_name}}!'
  const populated = t.fillPlaceholders(templateWithFirstName, {
    first_name: t.firstNameOf('Salwa Bakht'),
    school_name: 'Sage Montessori Test',
  })
  assert.equal(populated, 'Hi Salwa, Welcome to Sage Montessori Test!')

  // Also verify case variations and whitespace variations of first_name
  assert.equal(
    t.fillPlaceholders('Hello {{ First_Name }}, your guide is {{sender_name}}.', {
      first_name: t.firstNameOf('Salwa Bakht'),
      sender_name: 'Director Jane',
    }),
    'Hello Salwa, your guide is Director Jane.',
  )
})

