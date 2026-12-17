import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))

const ext = loadTypescript(file('src/lib/external-audience.ts'))
const calendar = loadTypescript(file('src/lib/week-calendar.ts'))
const nl = loadTypescript(file('src/lib/newsletter.ts'), { '@/lib/week-calendar': calendar })
const templates = loadTypescript(file('src/lib/email-templates.ts'))
const mail = loadTypescript(file('src/lib/newsletter-email.ts'), {
  '@/lib/email-templates': templates,
  '@/lib/newsletter': nl,
  '@/lib/week-calendar': calendar,
})
const camp = loadTypescript(file('src/lib/newsletter-templates.ts'), {
  '@/lib/newsletter': nl,
  '@/lib/external-audience': ext,
})
const roles = loadTypescript(file('src/lib/auth/roles.ts'))
const guard = loadTypescript(file('src/lib/auth/route-guard.ts'), { './roles': roles })

test('external-audience supports prospective tag and Mailchimp CSV exports', () => {
  assert.ok(ext.VALID_AUDIENCE_TAGS.includes('prospective'))
  assert.ok(ext.VALID_AUDIENCE_TAGS.includes('grant_donor'))

  const csv = [
    'Email Address,First Name,Last Name,Tags',
    'grants@dekko.org,DEKKO,Foundation,DEKKO Donor',
    'parent@example.com,Alex,Morgan,Waitlist Inquiry',
    'friend@example.com,Sam,Lee,',
  ].join('\n')

  const parsed = ext.parseExternalAudienceCsv(csv)
  assert.equal(parsed.errors.length, 0)
  assert.equal(parsed.contacts.length, 3)
  assert.equal(parsed.contacts[0].name, 'DEKKO Foundation')
  assert.equal(parsed.contacts[0].tag, 'grant_donor')
  assert.equal(parsed.contacts[1].tag, 'prospective')
  assert.equal(parsed.contacts[2].tag, 'community')
})

test('parseTargetAudiences validates and deduplicates audience keys', () => {
  assert.deepEqual([...ext.parseTargetAudiences(null)], ['enrolled'])
  assert.deepEqual([...ext.parseTargetAudiences(['enrolled', 'grant_donor', 'enrolled', 'invalid'])], ['enrolled', 'grant_donor'])
})

test('parseTargetGroupIds validates and deduplicates custom group ids', () => {
  assert.deepEqual([...ext.parseTargetGroupIds(null)], [])
  assert.deepEqual([...ext.parseTargetGroupIds(['grp-1', ' grp-1 ', '', 123, 'grp-2'])], ['grp-1', 'grp-2'])
})

test('parseTargetProgramIds validates and deduplicates program ids', () => {
  assert.deepEqual([...ext.parseTargetProgramIds(null)], [])
  assert.deepEqual([...ext.parseTargetProgramIds(['prog-1', ' prog-1 ', '', 123, 'prog-2'])], ['prog-1', 'prog-2'])
  assert.deepEqual([...ext.parseTargetProgramIds('prog-1,prog-2, prog-1 ')], ['prog-1', 'prog-2'])
})

test('parseTargetMemberEmails validates, cleans, lowercases and deduplicates emails', () => {
  assert.deepEqual([...ext.parseTargetMemberEmails(null)], [])
  assert.deepEqual(
    [...ext.parseTargetMemberEmails(['Parent@Example.com ', 'parent@example.com', 'invalid-email', 'Other@School.org'])],
    ['parent@example.com', 'other@school.org'],
  )
  assert.deepEqual(
    [...ext.parseTargetMemberEmails('Parent@Example.com, other@school.org , parent@example.com')],
    ['parent@example.com', 'other@school.org'],
  )
})

test('cta sections validate safe URLs, reject javascript: URLs, and render in email HTML & plain text', () => {
  const ok = nl.validateSection({
    id: 'cta-1',
    kind: 'cta',
    heading: 'Summer Camp',
    body: 'Join us this June.',
    button_text: 'Apply for Summer Camp',
    button_url: 'https://givinggardens.org/camp',
  })
  assert.equal(ok.ok, true)

  const badUrl = nl.validateSection({
    id: 'cta-2',
    kind: 'cta',
    heading: 'Bad',
    body: '',
    button_text: 'Click',
    button_url: 'javascript:alert(1)',
  })
  assert.equal(badUrl.ok, false)

  const email = mail.newsletterEmail({
    schoolName: 'Giving Gardens',
    title: 'Summer Camp Open House',
    sections: [ok.value],
    url: 'https://doodlepad.ai/parents/newsletters/1',
  })
  assert.match(email.html, /Apply for Summer Camp/)
  assert.match(email.html, /href="https:\/\/givinggardens\.org\/camp"/)
  assert.match(email.text, /Apply for Summer Camp: https:\/\/givinggardens\.org\/camp/)
})

test('campaign templates provide 4 pre-built templates with valid sections', () => {
  assert.equal(camp.CAMPAIGN_TEMPLATES.length, 4)
  for (const tpl of camp.CAMPAIGN_TEMPLATES) {
    const checked = nl.validateNewsletterInput({
      title: tpl.defaultTitle,
      date_from: '2026-12-17',
      date_to: '2026-12-17',
      class_id: null,
      sections: tpl.sections,
    })
    assert.equal(checked.ok, true, tpl.id)
  }
})

test('route guard allows public access to /newsletters/subscribe', () => {
  assert.equal(guard.routeDecision('/newsletters/subscribe', null), null)
  assert.equal(guard.routeDecision('/newsletters/subscribe', 'parent'), null)
})
