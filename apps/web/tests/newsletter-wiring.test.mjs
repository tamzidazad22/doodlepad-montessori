import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const src = (p) => readFileSync(file(p), 'utf8').replace(/\r\n/g, '\n')

const server = src('src/lib/newsletter-server.ts')
const plumbing = src('src/lib/newsletter-route.ts')
const routeMain = src('src/app/api/newsletters/route.ts')
const routeDraft = src('src/app/api/newsletters/draft/route.ts')
const client = src('src/app/(dashboard)/newsletters/NewslettersClient.tsx')
const subscriberPanel = src('src/app/(dashboard)/newsletters/SubscribersAndSegmentsPanel.tsx')
const page = src('src/app/(dashboard)/newsletters/page.tsx')

test('files exist', () => {
  for (const p of [
    'src/lib/newsletter.ts',
    'src/lib/newsletter-access.ts',
    'src/lib/newsletter-server.ts',
    'src/lib/newsletter-route.ts',
    'src/app/api/newsletters/route.ts',
    'src/app/api/newsletters/draft/route.ts',
    'src/app/(dashboard)/newsletters/page.tsx',
    'src/app/(dashboard)/newsletters/loading.tsx',
    'src/app/(dashboard)/newsletters/NewslettersClient.tsx',
    '../../supabase/migrations/20261207_newsletters.sql',
  ])
    assert.ok(existsSync(file(p)), p)
})

test('pure modules have no server, Next or Supabase imports', () => {
  for (const p of ['src/lib/newsletter.ts', 'src/lib/newsletter-access.ts'])
    assert.doesNotMatch(src(p), /^import .*(server-only|supabase|next\/server|next\/)/m, p)
})

test('server module: server-only, admin client, every query school-filtered, row limits', () => {
  assert.match(server, /^import 'server-only'/)
  assert.match(server, /createAdminClient/)
  assert.match(server, /\.limit\(/)
  // Every .from( call is followed by a school_id filter before the next .from(
  const parts = server.split(/\.from\('/).slice(1)
  assert.ok(parts.length >= 8)
  for (const part of parts) {
    const query = part.slice(0, part.search(/\n\n|\n  \/\/ |\nexport /) === -1 ? 700 : part.search(/\n\n|\n  \/\/ |\nexport /))
    assert.match(query, /school_id/, `unfiltered query: ${query.slice(0, 60)}`)
  }
  assert.match(server, /\.eq\('school_id', schoolId\)\s*\n\s*\.eq\('id', id\)\s*\n\s*\.eq\('status', 'draft'\)/)
})

test('server module: only drafts are deleted, RPC used for saves, errors mapped', () => {
  assert.match(server, /rpc\('save_newsletter'/)
  assert.match(server, /\.delete\(\)/)
  assert.match(server, /Only drafts can be deleted/)
  assert.match(server, /code === '42501'[\s\S]*status: 403/)
  assert.match(server, /isVersionConflictCode\(code\)[\s\S]*status: 409/)
  assert.match(server, /code === '23505'[\s\S]*status: 409/)
  assert.match(server, /code === '23514'[\s\S]*status: 422/)
  assert.match(server, /isMissingSchema\(error\)\) return \{ error: NOT_ON, status: 503 \}/)
  assert.match(server, /Newsletters aren't switched on for this school yet\. Ask your Doodlepad administrator\./)
})

test('server module: auto-fill reads class-level facts only and degrades safely', () => {
  assert.match(server, /listThemes\(/)
  assert.match(server, /\.neq\('status', 'cancelled'\)/)
  assert.match(server, /activity_snapshot/)
  assert.match(server, /\.select\('goal_refs'\)/)
  assert.match(server, /\.select\('skill_id'\)/)
  assert.match(server, /rowsOrEmpty/)
  assert.match(server, /try \{\s*themes = await listThemes/)
  // No student identifiers or private text are ever selected.
  assert.doesNotMatch(server, /select\('[^']*(student_id|student_ids|private_note|private_notes|attendance|family_update|student_feedback)/)
  assert.doesNotMatch(server, /select\('\*'\)\s*\n\s*\.eq\('school_id', schoolId\)\s*\n\s*\.in\('session_id'/)
})

test('routes: operator-only plumbing, session school, no school_id from the body', () => {
  assert.match(plumbing, /^import 'server-only'/)
  assert.match(plumbing, /authorizeNewsletterAccess/)
  assert.match(plumbing, /const schoolId = access\.schoolIds\[0\]/)
  for (const route of [routeMain, routeDraft]) {
    assert.match(route, /newsletterContext\(\)/)
    assert.doesNotMatch(route, /body\.school|b\.school|searchParams\.get\('school/)
    assert.match(route, /errorResponse/)
  }
  assert.match(routeMain, /export async function GET/)
  assert.match(routeMain, /export async function POST/)
  assert.match(routeMain, /export async function DELETE/)
  assert.match(routeMain, /That class could not be found\./)
  assert.match(routeDraft, /authorizeNewsletterAudience/)
  assert.match(routeDraft, /export async function POST/)
  assert.doesNotMatch(routeDraft, /saveNewsletter/) // the draft endpoint never saves
})

test('page: operator only with the redirect and notice pattern', () => {
  assert.match(page, /!isOperatorRole\(role\)\) redirect\(getRoleHomePath\(role\)\)/)
  assert.match(page, /if \(!user\) redirect\('\/login'\)/)
  assert.match(page, /newsletterContext\(\)/)
  assert.match(page, /<Notice title="Broadcasts"/)
  assert.ok(existsSync(file('src/app/(dashboard)/newsletters/loading.tsx')))
})

test('client: 503 message, compact audience actions, read-only sent, accessible status and counters', () => {
  assert.match(client, /Broadcasts aren't switched on for this school yet\. Ask your Doodlepad administrator\./)
  assert.match(client, /selectedAudienceSummary/)
  assert.match(client, /aria-controls=\{`\$\{uid\}-audience-menu`\}/)
  assert.match(client, /document\.addEventListener\('mousedown', handlePointerDown\)/)
  assert.match(client, /Reaches ~\$\{known\.count\}/)
  assert.match(client, /Custom groups/)
  assert.doesNotMatch(client, /Specific people/) // campus program member picker removed (P0-1)
  assert.match(client, /Send me a test/)
  assert.match(client, /Schedule send/)
  assert.match(client, /Send to families/)
  assert.doesNotMatch(client, /Select one or more segments\. Duplicate email addresses across segments are automatically merged\./)
  assert.doesNotMatch(client, /This draft has not been sent to families\./)
  assert.match(client, /aria-live="polite"/)
  assert.match(client, /status === 'sent'/)
  assert.match(client, /readOnly=\{readOnly\}/)
  assert.match(client, /res\.status === 409/)
  assert.match(client, /window\.confirm\(/)
  for (const label of ['Note', 'Photo Story', 'Announcement', 'Design Issue with AI']) assert.match(client, new RegExp(label)) // NL-3 studio replaced "Add text section"
  assert.match(client, /Save draft/)
  assert.match(client, /Delete draft/)
  assert.match(client, /Build manually/)
  assert.match(client, /Start with a blank slate/)
  assert.match(client, /Fetch from available information/)
  assert.match(client, /Create blank newsletter/)
  assert.match(client, /Fetch & build draft/)
  assert.match(client, /function startBlankNewsletter\(\)/)
  assert.match(client, /heading: 'Welcome'/)
  assert.match(client, /heading: 'Highlights'/)
  assert.doesNotMatch(client, /Create from scratch/)
  for (const label of ['This week', 'Last week', 'This month', 'Custom']) assert.match(client, new RegExp(label))
  assert.match(client, /Move section \$\{i \+ 1\} up/)
  assert.match(client, /focus-visible:ring-\[var\(--emerald\)\]/)
  assert.match(client, /bg-\[var\(--navy\)\]/)
  assert.match(client, /rounded-\[12px\]/)
})

test('audience group form enables contact selections and explains remaining requirements', () => {
  assert.match(subscriberPanel, /placeholder="e\.g\., Summer Camp 2027 Leads"/)
  assert.match(subscriberPanel, /placeholder="e\.g\., Parents who toured campus for summer camp"/)
  assert.match(
    subscriberPanel,
    /disabled=\{savingGroup \|\| \(selectedGroupEmails\.length === 0 && !extraGroupEmails\.trim\(\)\)\}/,
  )
  assert.match(subscriberPanel, /groupNameInputRef\.current\?\.focus\(\)/)
  assert.match(subscriberPanel, /Select at least one contact or enter an email address\./)
  assert.match(subscriberPanel, /Enter a group name to save\./)
})

test('success status auto-dismisses after 2000ms and has a dismiss button', () => {
  assert.match(client, /if \(status\?\.tone === 'ok'\)/)
  assert.match(client, /setTimeout\(\(\) => \{[\s\S]*?setStatus\(null\)[\s\S]*?\}, 2000\)/)
  assert.match(client, /aria-label="Dismiss notification"/)
  assert.doesNotMatch(client, /Blank newsletter created/)
})

test('brand: no sparkles or wands in the new files', () => {
  for (const p of [
    'src/lib/newsletter.ts',
    'src/lib/newsletter-access.ts',
    'src/lib/newsletter-server.ts',
    'src/app/(dashboard)/newsletters/NewslettersClient.tsx',
    'src/app/(dashboard)/newsletters/SubscribersAndSegmentsPanel.tsx',
    'src/app/(dashboard)/newsletters/page.tsx',
  ])
    assert.doesNotMatch(src(p), /Sparkles|Sparkle|Wand2|Wand|✨|gradient/, p)
})

test('NL-2 adds the nav entries; roles.ts needed no change', () => {
  assert.match(src('src/lib/navigation.ts'), /href: '\/newsletters', label: 'Newsletters & Outreach'/)
  assert.match(src('src/lib/navigation.ts'), /href: '\/parents\/newsletters', label: 'Newsletters & Outreach'/)
  assert.doesNotMatch(src('src/lib/auth/roles.ts'), /newsletters/)
})
