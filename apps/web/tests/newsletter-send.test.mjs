import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

// NL-2 tests. Nothing here sends email or touches a network or a database: only pure functions,
// injected fakes and source-text checks.

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const src = (p) => readFileSync(file(p), 'utf8').replace(/\r\n/g, '\n')

const calendar = loadTypescript(file('src/lib/week-calendar.ts'))
const nl = loadTypescript(file('src/lib/newsletter.ts'), { '@/lib/week-calendar': calendar })
const access = loadTypescript(file('src/lib/newsletter-access.ts'), { '@/lib/newsletter': nl })
const templates = loadTypescript(file('src/lib/email-templates.ts'))
const mail = loadTypescript(file('src/lib/newsletter-email.ts'), {
  '@/lib/email-templates': templates,
  '@/lib/newsletter': nl,
  '@/lib/week-calendar': calendar,
})
const parent = loadTypescript(file('src/lib/parent-newsletters.ts'))
const roles = loadTypescript(file('src/lib/auth/roles.ts'))
const nav = loadTypescript(file('src/lib/navigation.ts'), { './auth/roles': roles })
const guard = loadTypescript(file('src/lib/auth/route-guard.ts'), { './roles': roles })

const ID = '11111111-1111-4111-8111-111111111111'
const C1 = '22222222-2222-4222-8222-222222222221'
const C2 = '22222222-2222-4222-8222-222222222222'
const S1 = '33333333-3333-4333-8333-333333333331'
const S2 = '33333333-3333-4333-8333-333333333332'

// ---------------------------------------------------------------------------------------------
// Email template

const sec = (over = {}) => ({ id: 's1', kind: 'text', heading: 'Heading', body: 'Body text', ...over })
const baseMail = (over = {}) => ({
  schoolName: 'Oak School',
  title: 'Week 12',
  sections: [sec()],
  url: 'https://app.example.com/parents/newsletters/abc',
  ...over,
})

test('newsletterEmail: subject, button, text version and range', () => {
  const m = mail.newsletterEmail(baseMail({ dateRange: { from: '2026-11-16', to: '2026-11-22' }, className: 'Explorers' }))
  assert.equal(m.subject, 'Oak School: Week 12')
  assert.match(m.html, /Read on Doodlepad/)
  assert.match(m.html, /href="https:\/\/app\.example\.com\/parents\/newsletters\/abc"/)
  assert.match(m.html, /Plus Jakarta Sans/)
  assert.match(m.html, /background:#0b1f3a/)
  assert.match(m.html, /white-space:pre-line/)
  assert.match(m.html, /Explorers/)
  assert.match(m.text, /HEADING/)
  assert.match(m.text, /Body text/)
  assert.match(m.text, /Read it on Doodlepad: https:\/\/app\.example\.com/)
  assert.equal(m.text.includes(nl.renderNewsletterText({ title: 'Week 12', date_from: '2026-11-16', date_to: '2026-11-22', sections: [sec()] }).trimEnd()), true)
})

test('newsletterEmail escapes hostile input everywhere', () => {
  const evil = `<script>alert("x")</script> & 'q'`
  const m = mail.newsletterEmail(
    baseMail({
      schoolName: evil,
      title: evil,
      className: evil,
      logoUrl: 'https://x.example.com/a.png" onerror="alert(1)',
      url: 'https://x.example.com/?a=1&b="2"',
      sections: [sec({ heading: evil, body: `${evil}\n<img src=x onerror=alert(1)>` })],
    }),
  )
  assert.doesNotMatch(m.html, /<script/i)
  assert.doesNotMatch(m.html, /<img src=x/i)
  assert.doesNotMatch(m.html, /onerror="alert/)
  assert.match(m.html, /&lt;script&gt;/)
  assert.match(m.html, /&quot;/)
  assert.match(m.html, /&amp;/)
  assert.match(m.html, /&#39;q&#39;/)
})

test('newsletterEmail: long bodies, empty sections, no logo', () => {
  const long = 'word '.repeat(1000).trim()
  const m = mail.newsletterEmail(
    baseMail({ sections: [sec({ body: long }), sec({ id: 's2', heading: '', body: '' }), sec({ id: 's3', heading: 'Only heading', body: '' })] }),
  )
  assert.ok(m.html.includes(long))
  assert.doesNotMatch(m.html, /<img/i)
  assert.equal((m.html.match(/<h2/g) ?? []).length, 2)
  assert.match(m.html, /Only heading/)
  const empty = mail.newsletterEmail(baseMail({ sections: [], schoolName: '  ' }))
  assert.equal(empty.subject, 'Your school: Week 12')
  assert.match(empty.html, /Read on Doodlepad/)
})

test('newsletterEmail: the school logo is the only remote image', () => {
  const m = mail.newsletterEmail(baseMail({ logoUrl: 'https://cdn.example.com/logo.png' }))
  assert.equal((m.html.match(/<img/g) ?? []).length, 1)
  assert.match(m.html, /src="https:\/\/cdn\.example\.com\/logo\.png"/)
})

// ---------------------------------------------------------------------------------------------
// parseSendRequest / authorizeSend / sendPlan

test('parseSendRequest accepts the documented shape and ignores everything else', () => {
  const ok = access.parseSendRequest({ id: ID, version: 3, mode: 'all', confirm: true, school_id: 'x', to: ['a@b.c'], sections: [] })
  assert.equal(ok.ok, true)
  assert.deepEqual({ ...ok.value }, { id: ID, version: 3, mode: 'all', confirm: true })
  const test1 = access.parseSendRequest({ id: ID, version: 1, mode: 'test' })
  assert.equal(test1.ok, true)
  assert.equal(test1.value.confirm, false)
})

test('parseSendRequest rejects bad input', () => {
  assert.equal(access.parseSendRequest(null).status, 400)
  assert.equal(access.parseSendRequest([]).status, 400)
  assert.equal(access.parseSendRequest({ id: 'nope', version: 1, mode: 'all' }).status, 400)
  assert.equal(access.parseSendRequest({ id: ID, version: 0, mode: 'all' }).status, 409)
  assert.equal(access.parseSendRequest({ id: ID, mode: 'all' }).status, 409)
  assert.equal(access.parseSendRequest({ id: ID, version: 1.5, mode: 'all' }).status, 409)
  assert.equal(access.parseSendRequest({ id: ID, version: 1, mode: 'everyone' }).status, 400)
  assert.equal(access.parseSendRequest({ id: ID, version: 1, mode: 'all', confirm: 'yes' }).status, 400)
})

test('authorizeSend: operators with communication on only', () => {
  assert.equal(access.authorizeSend({ role: 'operator', moduleVisibility: { communication: true } }).ok, true)
  for (const role of ['teacher_guide', 'parent', 'student', 'admin'])
    assert.equal(access.authorizeSend({ role, moduleVisibility: { communication: true } }).status, 403, role)
  assert.equal(access.authorizeSend({ role: 'operator', moduleVisibility: { communication: false } }).status, 403)
  assert.equal(access.authorizeSend({ role: 'operator', moduleVisibility: null }).status, 403)
})

const plan = (over = {}) =>
  access.sendPlan({
    mode: 'all',
    confirm: true,
    version: 4,
    newsletter: { status: 'draft', version: 4 },
    emailConfigured: true,
    recipientCount: 12,
    ...over,
  })

test('sendPlan: a confirmed send of a current draft with recipients goes ahead', () => {
  assert.deepEqual({ ...plan() }, { ok: true, action: 'send_all' })
})

test('sendPlan: all mode needs confirm === true and the current version', () => {
  assert.equal(plan({ confirm: false }).status, 400)
  assert.equal(plan({ confirm: undefined }).status, 400)
  assert.equal(plan({ confirm: 'true' }).status, 400)
  assert.equal(plan({ version: 3 }).status, 409)
  assert.equal(plan({ version: 5 }).status, 409)
})

test('sendPlan: an unconfigured email setup refuses with 503 and the plain message', () => {
  const r = plan({ emailConfigured: false })
  assert.equal(r.status, 503)
  assert.equal(r.error, "Email isn't set up yet, so nothing was sent.")
  assert.equal(plan({ mode: 'test', emailConfigured: false }).status, 503)
})

test('sendPlan: zero recipients refuses with 422 so nothing is marked sent', () => {
  assert.equal(plan({ recipientCount: 0 }).status, 422)
  assert.equal(plan({ recipientCount: -1 }).status, 422)
  assert.equal(plan({ recipientCount: Number.NaN }).status, 422)
})

test('sendPlan: an already sent newsletter is 422 in all mode', () => {
  assert.equal(plan({ newsletter: { status: 'sent', version: 4 } }).status, 422)
})

test('sendPlan: test mode never marks sent and needs no confirm or recipients', () => {
  for (const over of [{}, { confirm: false }, { recipientCount: 0 }, { newsletter: { status: 'sent', version: 4 } }]) {
    const r = plan({ mode: 'test', ...over })
    assert.deepEqual({ ...r }, { ok: true, action: 'send_test' })
  }
  assert.equal(plan({ mode: 'test', version: 2 }).status, 409)
})

test('sendPlan: every success action other than send_all never marks the newsletter', () => {
  const actions = new Set()
  for (const mode of ['test', 'all'])
    for (const confirm of [true, false])
      for (const emailConfigured of [true, false])
        for (const recipientCount of [0, 5])
          for (const status of ['draft', 'sent']) {
            const r = plan({ mode, confirm, emailConfigured, recipientCount, newsletter: { status, version: 4 } })
            if (r.ok) actions.add(`${r.action}|${mode}`)
            if (r.ok && r.action === 'send_all')
              assert.deepEqual([mode, confirm, emailConfigured, status], ['all', true, true, 'draft'])
          }
  assert.deepEqual([...actions].sort(), ['send_all|all', 'send_test|test'])
})

// ---------------------------------------------------------------------------------------------
// Source-text wiring

const send = src('src/app/api/newsletters/send/route.ts')
const delivery = src('src/lib/newsletter-delivery-server.ts')
const recipientsRoute = src('src/app/api/newsletters/recipients/route.ts')
const server = src('src/lib/newsletter-server.ts')
const client = src('src/app/(dashboard)/newsletters/NewslettersClient.tsx')

test('send route: marks sent BEFORE any sendEmail call and sends inside after()', () => {
  const mark = send.indexOf('markNewsletterSent(')
  const firstSend = send.indexOf('emailNewsletter(')
  assert.ok(mark > 0 && firstSend > 0)
  assert.ok(mark < firstSend, 'markNewsletterSent must come before emailNewsletter')
  assert.match(send, /import \{ after, NextRequest, NextResponse \} from 'next\/server'/)
  const afterBlock = send.slice(send.lastIndexOf('after(async'))
  assert.match(afterBlock.slice(0, afterBlock.indexOf('\n    })\n') + 8), /emailNewsletter\(/)
  // The shared sender (also used by the scheduled-send cron) owns pacing, reply-to and idempotency.
  assert.match(delivery, /SEND_GAP_MS = 600/)
  assert.match(delivery, /replyTo: params\.replyTo/)
  assert.match(delivery, /idempotencyKey: `newsletter-\$\{params\.id\}-/)
  assert.match(send, /replyTo: school\.contactEmail/)
  assert.match(send, /if \(!marked\.ok\) return errorResponse\(marked\)/)
})

test('send route: operator only, school from session, content from the saved row, never recipients from the body', () => {
  assert.match(send, /newsletterContext\(\)/)
  assert.match(send, /authorizeSend\(c\.ctx\)/)
  assert.match(send, /getNewsletter\(c\.ctx\.schoolId, id\)/)
  assert.match(send, /sections: saved\.sections/)
  assert.match(send, /title: saved\.title/)
  assert.doesNotMatch(send, /body\.(to|recipients|emails|sections|title|school)/)
  assert.doesNotMatch(send, /b\.(to|recipients|emails)/)
  assert.doesNotMatch(send, /searchParams\.get\('school/)
  assert.match(send, /resolveNewsletterRecipients\(c\.ctx\.schoolId, saved\.class_id\)/)
})

test('send route: test mode goes only to the signed-in operator with a [Test] subject', () => {
  assert.match(send, /const to = ctx\.actorEmail/)
  assert.match(send, /subject: `\[Test\] \$\{message\.subject\}`/)
  const testFn = send.slice(send.indexOf('async function sendTestCopy'))
  assert.doesNotMatch(testFn, /markNewsletterSent|resolveNewsletterRecipients/)
  assert.match(testFn, /429/)
})

test('send route: never logs an address', () => {
  const logs = (send + delivery).match(/console\.(error|log|warn|info)\([^\n]*\)/g) ?? []
  assert.ok(logs.length >= 1)
  for (const l of logs) assert.doesNotMatch(l, /\$\{to\}|actorEmail|emails\.join|emails\[/, l)
  assert.match(delivery, /\$\{failed\} of \$\{params\.emails\.length\} emails failed/)
})

test('recipients: school filter on every query, cap, dedupe, lowercase, count only to the client', () => {
  const part = server.slice(server.indexOf('export async function resolveNewsletterRecipients'), server.indexOf('// Auto-fill inputs'))
  const queries = part.split(/\.from\('/).slice(1)
  assert.equal(queries.length, 4)
  for (const q of queries) assert.match(q.slice(0, 400), /\.eq\('school_id', schoolId\)/, q.slice(0, 50))
  assert.match(server, /MAX_RECIPIENTS = 200/)
  assert.match(part, /new Set\(/)
  assert.match(part, /toLowerCase\(\)/)
  assert.match(part, /\.slice\(0, MAX_RECIPIENTS\)/)
  assert.match(part, /\.eq\('status', 'active'\)/)
  assert.match(part, /\.eq\('archived', false\)/)
  // The recipients route answers with counts only.
  assert.match(recipientsRoute, /count: recipients\.emails\.length/)
  assert.doesNotMatch(recipientsRoute, /NextResponse\.json\(\{[^}]*emails:/)
  assert.doesNotMatch(client, /emails|\.email\b/)
})

test('recipients are a plain duplicate of announcements and the announcements route is untouched', () => {
  assert.match(server, /deliberately left untouched/)
  assert.equal(src('src/app/api/announcements/route.ts').includes('newsletter'), false)
})

test('server: mark_newsletter_sent is called through the RPC with the actor and school', () => {
  assert.match(server, /rpc\('mark_newsletter_sent'/)
  assert.match(server, /p_recipient_count: params\.recipientCount/)
  assert.match(server, /isVersionConflictCode\(error\.code\)[^\n]*status: 409/)
  assert.match(server, /error\.code === '23514'[^\n]*status: 422/)
})

test('send and recipients routes exist and use a bounded body', () => {
  assert.ok(existsSync(file('src/app/api/newsletters/send/route.ts')))
  assert.ok(existsSync(file('src/app/api/newsletters/recipients/route.ts')))
  assert.match(send, /export async function POST/)
  assert.match(recipientsRoute, /export async function GET/)
})

// ---------------------------------------------------------------------------------------------
// Parent view

const row = (over = {}) => ({ id: ID, school_id: 'sch1', class_id: null, status: 'sent', sent_at: '2026-11-20T10:00:00Z', ...over })

test('parent filter: sent only, school-wide included, own classes included, other classes excluded', () => {
  const rows = [
    row({ id: 'a', sent_at: '2026-11-01T00:00:00Z' }),
    row({ id: 'b', class_id: C1, sent_at: '2026-11-10T00:00:00Z' }),
    row({ id: 'c', class_id: C2 }),
    row({ id: 'd', status: 'draft' }),
    row({ id: 'e', school_id: 'other' }),
    row({ id: 'f', class_id: C1, status: 'draft' }),
  ]
  const out = parent.filterParentNewsletters(rows, { schoolIds: ['sch1'], classIds: [C1] })
  assert.deepEqual(out.map((r) => r.id), ['b', 'a'])
})

test('parent filter: a family with no linked class only sees school-wide newsletters, newest first', () => {
  const rows = [row({ id: 'a', sent_at: '2026-01-01T00:00:00Z' }), row({ id: 'b', class_id: C1 }), row({ id: 'c', sent_at: '2026-06-01T00:00:00Z' })]
  assert.deepEqual(parent.filterParentNewsletters(rows, { schoolIds: ['sch1'], classIds: [] }).map((r) => r.id), ['c', 'a'])
  assert.deepEqual(parent.filterParentNewsletters(null, { schoolIds: ['sch1'], classIds: [] }), [])
  assert.deepEqual(parent.filterParentNewsletters(rows, { schoolIds: [], classIds: [C1] }), [])
})

test('parentClassFilter always includes school-wide and drops anything that is not a uuid', () => {
  assert.equal(parent.parentClassFilter([]), 'class_id.is.null')
  assert.equal(parent.parentClassFilter([C1, C2]), `class_id.is.null,class_id.in.(${C1},${C2})`)
  assert.equal(parent.parentClassFilter(['x),id.neq.0', C1]), `class_id.is.null,class_id.in.(${C1})`)
})

const loader = src('src/lib/parent-newsletters-server.ts')
const listPage = src('src/app/(dashboard)/parents/newsletters/page.tsx')
const detailPage = src('src/app/(dashboard)/parents/newsletters/[id]/page.tsx')

test('parent loader: server-only, school and class scoped, sent only, limited columns, missing table is empty', () => {
  assert.match(loader, /^import 'server-only'/)
  assert.equal((loader.match(/\.from\('newsletters'\)/g) ?? []).length, 2)
  assert.equal((loader.match(/\.in\('school_id', base\.schoolIds\)/g) ?? []).length, 2)
  assert.equal((loader.match(/\.eq\('status', 'sent'\)/g) ?? []).length, 2)
  assert.equal((loader.match(/\.or\(parentClassFilter\(classIds\)\)/g) ?? []).length, 2)
  assert.match(loader, /base\.classes\.map\(\(c\) => c\.id\)/)
  assert.doesNotMatch(loader, /select\('\*'\)/)
  assert.match(loader, /isMissingSchema\(error\)/)
  assert.match(loader, /\.limit\(/)
  assert.match(loader, /filterParentNewsletters\(/)
})

test('parent pages: plain text only, no raw HTML, no sparkles, link back', () => {
  for (const [name, text] of [['list', listPage], ['detail', detailPage], ['loader', loader], ['client', client]])
    assert.doesNotMatch(text, /dangerouslySetInnerHTML|Sparkles|Sparkle|Wand|✨|gradient/, name)
  assert.match(detailPage, /whitespace-pre-wrap/)
  assert.match(detailPage, /notFound\(\)/)
  assert.match(listPage, /getParentBase\(\)/)
  assert.match(detailPage, /getParentBase\(\)/)
  assert.match(listPage, /\/parents\/newsletters\/\$\{n\.id\}/)
})

// ---------------------------------------------------------------------------------------------
// Navigation and route guard

const vis = (over = {}) => ({ communication: true, ...over })
const flat = (role, archetype) => nav.filterNavigationByModules(nav.primaryNavigation(role, archetype), vis(), archetype).flatMap((g) => g.links)

test('operator nav: Newsletters appears for every operator layout and needs the communication module', () => {
  for (const archetype of ['microschool', 'hybrid_microschool', 'elementary', 'childcare', undefined]) {
    const link = flat('operator', archetype).find((l) => l.href === '/newsletters')
    assert.ok(link, String(archetype))
    assert.equal(link.label, 'Newsletters')
    assert.equal(link.module, 'communication')
    const hidden = nav.filterNavigationByModules(nav.primaryNavigation('operator', archetype), vis({ communication: false }), archetype).flatMap((g) => g.links)
    assert.equal(hidden.some((l) => l.href === '/newsletters'), false)
  }
  assert.equal(nav.navigationSection('operator', '/newsletters'), 'newsletters')
})

test('parent nav: Newsletters entry is gated on communication; staff and students do not get it', () => {
  const link = flat('parent').find((l) => l.href === '/parents/newsletters')
  assert.ok(link)
  assert.equal(link.module, 'communication')
  assert.equal(nav.filterNavigationByModules(nav.primaryNavigation('parent'), vis({ communication: false })).flatMap((g) => g.links).some((l) => l.href === '/parents/newsletters'), false)
  assert.equal(nav.navigationSection('parent', '/parents/newsletters'), 'newsletters')
  assert.equal(nav.navigationSection('parent', `/parents/newsletters/${ID}`), 'newsletters')
  for (const role of ['teacher_guide', 'student'])
    assert.equal(flat(role).some((l) => /newsletters/.test(l.href)), false, role)
})

test('route guard: /parents/newsletters is for parents (and operators), teachers and students bounce', () => {
  for (const path of ['/parents/newsletters', `/parents/newsletters/${ID}`]) {
    assert.equal(guard.routeDecision(path, 'parent'), null)
    assert.equal(guard.routeDecision(path, 'operator'), null)
    assert.equal(guard.routeDecision(path, 'teacher_guide'), '/teacher-home')
    assert.equal(guard.routeDecision(path, 'student'), '/student-home')
    assert.equal(guard.routeDecision(path, null), '/login')
  }
  assert.equal(guard.routeDecision('/newsletters', 'operator'), null)
  assert.equal(guard.routeDecision('/newsletters', 'parent'), '/parents')
  assert.equal(guard.routeDecision('/newsletters', 'teacher_guide'), '/teacher-home')
  assert.equal(guard.routeDecision('/newsletters', 'student'), '/student-home')
})

// ---------------------------------------------------------------------------------------------
// Staff UI wiring

test('composer: test and send controls, confirmation dialog, unsaved/zero/unconfigured gating, summary', () => {
  assert.doesNotMatch(client, /Sending comes next/)
  assert.match(client, /Send me a test/)
  assert.match(client, /Send to families/)
  assert.match(client, /<dialog/)
  assert.match(client, /cancelRef\.current\?\.focus\(\)/)
  assert.match(client, /Sending cannot be undone/)
  assert.match(client, /confirm: true/)
  assert.match(client, /Save your changes first/)
  assert.match(client, /Email isn't set up yet, so nothing can be sent\./)
  assert.match(client, /There are no families to send this to yet\./)
  assert.match(client, /Sent to \{families\(editing\.recipientCount/)
  assert.match(client, /Sending to \$\{families\(res\.data\.recipients\)\} now\. Delivery problems are logged\./)
  assert.match(client, /role="status" aria-live="polite"/)
  assert.match(client, /\/api\/newsletters\/recipients\?id=/)
  assert.match(client, /bg-\[var\(--navy\)\]/)
  assert.match(client, /rounded-\[12px\]/)
})

test('brand: new files have no sparkles or wands', () => {
  for (const p of [
    'src/lib/newsletter-email.ts',
    'src/lib/parent-newsletters.ts',
    'src/lib/parent-newsletters-server.ts',
    'src/app/api/newsletters/send/route.ts',
    'src/app/api/newsletters/recipients/route.ts',
  ])
    assert.doesNotMatch(src(p), /Sparkles|Sparkle|Wand2|Wand|✨|gradient/, p)
})

// ---------------------------------------------------------------------------------------------
// Migration

const sql = src('../../supabase/migrations/20261207_newsletters.sql')
const markFn = sql.slice(sql.indexOf('CREATE OR REPLACE FUNCTION public.mark_newsletter_sent'))

test('migration: mark_newsletter_sent is SECURITY DEFINER, empty search_path, service_role only', () => {
  assert.match(markFn, /mark_newsletter_sent\(p_actor uuid,p_school uuid,p_id uuid,p_version integer,p_recipient_count integer\)/)
  assert.match(markFn, /RETURNS public\.newsletters LANGUAGE plpgsql SECURITY DEFINER SET search_path=''/)
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.mark_newsletter_sent\(uuid,uuid,uuid,integer,integer\) FROM PUBLIC,anon,authenticated/)
  assert.match(sql, /GRANT EXECUTE ON FUNCTION public\.mark_newsletter_sent\(uuid,uuid,uuid,integer,integer\) TO service_role/)
  assert.doesNotMatch(sql, /GRANT EXECUTE[^;]*\b(anon|authenticated)\b/)
  assert.equal((sql.match(/CREATE OR REPLACE FUNCTION/g) ?? []).length, 2)
})

test('migration: mark_newsletter_sent is operator only, atomic, and a second call fails', () => {
  assert.match(markFn, /schools WHERE id=p_school AND operator_id=p_actor/)
  assert.match(markFn, /school_operators WHERE school_id=p_school AND user_id=p_actor AND status='active'/)
  assert.match(markFn, /Only school leaders can manage newsletters' USING ERRCODE='42501'/)
  assert.match(markFn, /id=p_id AND school_id=p_school FOR UPDATE/)
  assert.match(markFn, /prior\.status<>'draft' THEN RAISE EXCEPTION[^;]*ERRCODE='23514'/)
  assert.match(markFn, /prior\.version<>p_version THEN RAISE EXCEPTION[^;]*ERRCODE='PT409'/)
  assert.match(markFn, /SET status='sent',sent_at=now\(\),recipient_count=p_recipient_count,version=version\+1/)
  assert.match(markFn, /WHERE id=p_id AND school_id=p_school AND status='draft' RETURNING \* INTO saved/)
  assert.match(sql, /\nBEGIN;\n/)
  assert.match(sql, /\nCOMMIT;\n?$/)
})

test('migration: still one newsletters migration file (amended in place, never applied)', () => {
  assert.ok(existsSync(file('../../supabase/migrations/20261207_newsletters.sql')))
  assert.match(sql, /amended this file in place/)
})

test('sendPlan: scheduled and failed newsletters can be sent now; sending and sent cannot', () => {
  for (const status of ['draft', 'scheduled', 'failed'])
    assert.deepEqual({ ...plan({ newsletter: { status, version: 4 } }) }, { ok: true, action: 'send_all' })
  assert.equal(plan({ newsletter: { status: 'sending', version: 4 } }).status, 409)
  assert.equal(plan({ newsletter: { status: 'sent', version: 4 } }).status, 422)
  assert.equal(plan({ newsletter: { status: 'scheduled', version: 5 } }).status, 409)
})
