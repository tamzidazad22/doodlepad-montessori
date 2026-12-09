import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')
const file = (p) => path.join(root, p)

const wayfinding = loadTypescript(file('src/lib/student-wayfinding.ts'))

test('determineNextUpActivity prioritizes revision requested assignments with "Continue Work" CTA', () => {
  const sessions = [
    {
      id: 'session-math-todo',
      status: 'planned',
      starts_at: '2026-11-20T09:00:00Z',
      ends_at: '2026-11-20T10:00:00Z',
      activity: {
        title: 'Fractions with Fraction Circles',
        instructions: 'Assemble eighths and quarters.',
        goals: ['Equivalent fractions'],
      },
    },
    {
      id: 'session-botany-revision',
      status: 'planned',
      starts_at: '2026-11-20T11:00:00Z',
      ends_at: '2026-11-20T12:00:00Z',
      activity: {
        title: 'Botanical Leaf Pressing and Classification',
        instructions: 'Label the leaf veins and press carefully.',
        goals: ['Identify venation patterns'],
      },
    },
  ]

  const work = [
    {
      session_id: 'session-botany-revision',
      status: 'revision_requested',
      revision_note: 'Please include your drawing of parallel venation.',
    },
  ]

  const nextUp = wayfinding.determineNextUpActivity({ sessions, records: [], work })

  assert.ok(nextUp)
  assert.equal(nextUp.session.id, 'session-botany-revision')
  assert.equal(nextUp.status, 'needs_revision')
  assert.equal(nextUp.priority, 'high')
  assert.equal(nextUp.ctaLabel, 'Continue Work')
  assert.equal(nextUp.ctaHref, '#session-session-botany-revision')
  assert.equal(nextUp.badgeText, 'Revision requested')
  assert.equal(nextUp.revisionNote, 'Please include your drawing of parallel venation.')
  assert.equal(nextUp.subject, 'Science')
})

test('determineNextUpActivity selects earliest unsubmitted session with "Start Session" CTA', () => {
  const sessions = [
    {
      id: 'session-afternoon',
      status: 'planned',
      starts_at: '2026-11-20T13:00:00Z',
      ends_at: '2026-11-20T14:00:00Z',
      activity: {
        title: 'Poetry and Rhyme Meter Exploration',
        instructions: 'Write a four-line haiku.',
      },
    },
    {
      id: 'session-morning',
      status: 'planned',
      starts_at: '2026-11-20T09:30:00Z',
      ends_at: '2026-11-20T10:30:00Z',
      activity: {
        title: 'Geometric Cabinet Insets & Metal Insets',
        instructions: 'Trace the curvilinear triangle and fill with parallel lines.',
      },
    },
  ]

  const now = new Date('2026-11-20T08:00:00Z')
  const nextUp = wayfinding.determineNextUpActivity({ sessions, records: [], work: [] }, now)

  assert.ok(nextUp)
  assert.equal(nextUp.session.id, 'session-morning')
  assert.equal(nextUp.status, 'todo')
  assert.equal(nextUp.priority, 'normal')
  assert.equal(nextUp.ctaLabel, 'Start Session')
  assert.equal(nextUp.badgeText, 'Next up')
  assert.equal(nextUp.isOverdue, false)
  assert.equal(nextUp.subject, 'Math')
})

test('determineNextUpActivity marks overdue assignments with "Past due" badge', () => {
  const sessions = [
    {
      id: 'session-yesterday',
      status: 'planned',
      starts_at: '2026-11-19T09:00:00Z',
      ends_at: '2026-11-19T10:00:00Z',
      activity: {
        title: 'Decimal Multiplication on the Checkerboard',
        instructions: 'Compute two-digit products.',
      },
    },
  ]

  const now = new Date('2026-11-20T12:00:00Z')
  const nextUp = wayfinding.determineNextUpActivity({ sessions, records: [], work: [] }, now)

  assert.ok(nextUp)
  assert.equal(nextUp.isOverdue, true)
  assert.equal(nextUp.badgeText, 'Past due')
  assert.equal(nextUp.priority, 'high')
  assert.equal(nextUp.ctaLabel, 'Start Session')
})

test('determineNextUpActivity falls back to submitted activity with "View Activity" CTA when all work is in', () => {
  const sessions = [
    {
      id: 'session-completed',
      status: 'planned',
      starts_at: '2026-11-20T09:00:00Z',
      ends_at: '2026-11-20T10:00:00Z',
      activity: {
        title: 'Woodworking Tool Safety and Measurement',
        instructions: 'Sand the bevel.',
      },
    },
  ]

  const work = [
    {
      session_id: 'session-completed',
      status: 'submitted',
      response: 'I measured twice and cut once.',
    },
  ]

  const nextUp = wayfinding.determineNextUpActivity({ sessions, records: [], work })

  assert.ok(nextUp)
  assert.equal(nextUp.session.id, 'session-completed')
  assert.equal(nextUp.status, 'submitted')
  assert.equal(nextUp.priority, 'low')
  assert.equal(nextUp.ctaLabel, 'View Activity')
  assert.equal(nextUp.badgeText, 'Work submitted · Sent to guide')
  assert.equal(nextUp.subject, 'Project')
})

test('determineNextUpActivity returns null when all sessions are cancelled or list is empty', () => {
  const cancelled = [
    {
      id: 's-cancelled',
      status: 'cancelled',
      starts_at: '2026-11-20T09:00:00Z',
      ends_at: '2026-11-20T10:00:00Z',
      activity: { title: 'Field Trip' },
    },
  ]

  assert.equal(wayfinding.determineNextUpActivity({ sessions: cancelled }), null)
  assert.equal(wayfinding.determineNextUpActivity({ sessions: [] }), null)
})

test('inferWayfindingSubject accurately maps subjects', () => {
  assert.equal(wayfinding.inferWayfindingSubject('Golden Beads and Place Value'), 'Math')
  assert.equal(wayfinding.inferWayfindingSubject('Grammar Boxes and Conjunctions'), 'Literacy')
  assert.equal(wayfinding.inferWayfindingSubject('Microscopic Examination of Pond Water'), 'Science')
  assert.equal(wayfinding.inferWayfindingSubject('Clay Pottery and Glazing Workshop'), 'Creative/Art')
  assert.equal(wayfinding.inferWayfindingSubject('Arduino Circuit Breadboard Project'), 'Project')
  assert.equal(wayfinding.inferWayfindingSubject('Peace Rose Reflection Circle'), 'General')
})

test('getSubmissionBadge returns exact tactile confirmation badge metadata', () => {
  const submittedBadge = wayfinding.getSubmissionBadge({ status: 'submitted' })
  assert.ok(submittedBadge)
  assert.equal(submittedBadge.label, 'Work submitted · Sent to guide')
  assert.equal(submittedBadge.icon, 'CheckCircle2')
  assert.equal(submittedBadge.color, 'emerald')
  assert.ok(submittedBadge.className.includes('bg-[var(--emerald-tint)]'))
  assert.ok(submittedBadge.className.includes('text-[var(--emerald-dark)]'))

  // Revision requested does not show submitted badge
  const revisionBadge = wayfinding.getSubmissionBadge({ status: 'revision_requested' })
  assert.equal(revisionBadge, null)

  // No work returns null
  assert.equal(wayfinding.getSubmissionBadge(null), null)
})

test('StudentSessions.tsx renders the reassuring tactile completion badge with CheckCircle2', () => {
  const componentPath = file('src/components/StudentSessions.tsx')
  const content = fs.readFileSync(componentPath, 'utf8')

  // Check CheckCircle2 import
  assert.match(content, /CheckCircle2/)

  // Check exact badge text: "Work submitted · Sent to guide"
  assert.match(content, /Work submitted · Sent to guide/)

  // Check emerald styling tokens
  assert.match(content, /bg-\[var\(--emerald-tint\)\]/)
  assert.match(content, /text-\[var\(--emerald-dark\)\]/)

  // Check session anchor id for wayfinding
  assert.match(content, /id=\{`session-\$\{s\.id\}`\}/)

  // Check reassuring feedback notice on submit
  assert.match(content, /Work submitted · Sent to guide\. Your guide will review your work\./)

  // Check smooth scroll and auto-activation of work editor
  assert.match(content, /openSessionEditor/)
  assert.match(content, /scrollIntoView\(\{ behavior: 'smooth'/)
})

test('student-home/page.tsx renders Next Up priority card and progressive hierarchy', () => {
  const pagePath = file('src/app/(dashboard)/student-home/page.tsx')
  const content = fs.readFileSync(pagePath, 'utf8')

  // Next up card rendering
  assert.match(content, /determineNextUpActivity/)
  assert.match(content, /id="next-up-heading"/)
  assert.match(content, /nextUp\.ctaLabel/)
  assert.match(content, /rounded-\[13px\]/)
  assert.match(content, /border-\[var\(--line\)\]/)

  // Progressive hierarchy: Today's Focus -> Subjects -> Portfolio
  assert.match(content, /Today&apos;s Focus/)
  assert.match(content, /Subjects/)
  assert.match(content, /Portfolio/)
  assert.match(content, /href="\/student-learning"/)
  assert.match(content, /href="\/student-work"/)
})

test('brand guidelines: zero sparkles, wands, or magic emojis across modified files', () => {
  const filesToCheck = [
    file('src/lib/student-wayfinding.ts'),
    file('src/components/StudentSessions.tsx'),
    file('src/components/student/SubmissionConfirmationBadge.tsx'),
    file('src/app/(dashboard)/student-home/page.tsx'),
  ]

  const forbiddenRegex = /Sparkles|Sparkle|Wand2|Wand|✨/

  for (const f of filesToCheck) {
    const text = fs.readFileSync(f, 'utf8')
    assert.doesNotMatch(
      text,
      forbiddenRegex,
      `Forbidden sparkle/wand detected in ${path.relative(root, f)}`,
    )
    assert.doesNotMatch(
      text,
      /DoodlePad/,
      `Improper wordmark DoodlePad detected in ${path.relative(root, f)}`,
    )
  }
})
