import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))

const announcements = loadTypescript(file('src/lib/announcements.ts'))
const emailTemplates = loadTypescript(file('src/lib/email-templates.ts'))
const newsletterEmailModule = loadTypescript(file('src/lib/newsletter-email.ts'), {
  '@/lib/email-templates': emailTemplates,
})

test('announcements: accepts rich bodies up to 50,000 characters and enforces limit', () => {
  assert.equal(announcements.BODY_MAX, 50000)

  // 1. Valid rich body with 10,000 characters
  const body10k = 'Paragraph with details. '.repeat(450) // > 10,000 chars
  assert.ok(body10k.length >= 10000 && body10k.length <= announcements.BODY_MAX)
  const res10k = announcements.parseAnnouncement({
    title: 'Spring Festival Announcement',
    body: body10k,
    school_id: '11111111-1111-4111-8111-111111111111',
  })
  assert.equal(res10k.ok, true)
  assert.equal(res10k.value.body.length, body10k.trim().length)

  // 2. Valid rich body at maximum 50,000 characters
  const body50k = 'A'.repeat(50000)
  const res50k = announcements.parseAnnouncement({
    title: 'Comprehensive School Policy',
    body: body50k,
    school_id: '11111111-1111-4111-8111-111111111111',
  })
  assert.equal(res50k.ok, true)
  assert.equal(res50k.value.body.length, 50000)

  // 3. Oversized rich body (50,001 chars) is refused
  const bodyOver = 'B'.repeat(50001)
  const resOver = announcements.parseAnnouncement({
    title: 'Too Long',
    body: bodyOver,
    school_id: '11111111-1111-4111-8111-111111111111',
  })
  assert.equal(resOver.ok, false)
  assert.equal(resOver.error, 'Keep the message under 50000 characters.')
})

test('announcementEmail: converts markdown links, callouts, YouTube embeds, and attachments to email-safe HTML', () => {
  const richBody = [
    'Welcome to the new school term! Check the [Parent Handbook](https://doodlepad.school/handbook).',
    '',
    '> [!NOTE] Important Schedule Notice',
    '> Campus gates open at 8:00 AM every weekday.',
    '',
    '[embed:youtube](https://www.youtube.com/watch?v=dQw4w9WgXcQ)',
    '',
    '[attachment:Term_Schedule.pdf:250%20KB](https://storage.doodlepad.school/docs/schedule.pdf)',
  ].join('\n')

  const email = emailTemplates.announcementEmail({
    schoolName: 'Pine Grove Microschool',
    title: 'Fall Term Welcome',
    body: richBody,
    url: 'https://pinegrove.doodlepad.school/parents',
  })

  // 1. Subject and basic layout
  assert.equal(email.subject, 'Pine Grove Microschool: Fall Term Welcome')
  assert.ok(email.html.includes('Pine Grove Microschool'))
  assert.ok(email.html.includes('Fall Term Welcome'))

  // 2. Markdown link converted to <a> tag
  assert.match(email.html, /<a\s+href="https:\/\/doodlepad\.school\/handbook"[^>]*>Parent Handbook<\/a>/)

  // 3. Callout converted to email-safe table with note styling
  assert.match(email.html, /<table role="presentation"/)
  assert.match(email.html, /NOTE|Important Schedule Notice/)
  assert.match(email.html, /Campus gates open at 8:00 AM every weekday/)

  // 4. YouTube embed converted to thumbnail card and watch link
  assert.match(email.html, /img\.youtube\.com\/vi\/dQw4w9WgXcQ\/hqdefault\.jpg/)
  assert.match(email.html, /Watch on YouTube/)

  // 5. Attachment converted to download card
  assert.match(email.html, /Term_Schedule\.pdf/)
  assert.match(email.html, /250 KB/)
  assert.match(email.html, /<a\s+href="https:\/\/storage\.doodlepad\.school\/docs\/schedule\.pdf"[^>]*>Download<\/a>/)

  // 6. Security: Raw scripts or handlers are neutralized
  const hostile = emailTemplates.announcementEmail({
    schoolName: 'Test School',
    title: '<script>alert("hack")</script>',
    body: 'Text with <img src=x onerror=alert(1)> and [Bad Link](javascript:alert(2))',
    url: 'https://test.school',
  })
  assert.doesNotMatch(hostile.html, /<script>/i)
  assert.doesNotMatch(hostile.html, /<img[^>]*onerror/i)
  assert.doesNotMatch(hostile.html, /href="javascript:/i)
  assert.match(hostile.html, /&lt;script&gt;/)
  assert.match(hostile.html, /&lt;img src=x/)
})

test('newsletterEmail: converts section markdown links, callouts, and YouTube embeds to email-safe HTML', () => {
  const sections = [
    {
      id: 's-1',
      heading: 'Science Project Showcase',
      body: [
        'Watch the highlights video from our robotics fair:',
        '',
        '[embed:youtube](https://youtu.be/dQw4w9WgXcQ)',
        '',
        '> [!TIP] Robotics Fair Winner',
        '> Congratulations to Team Rover for their solar tracker!',
        '',
        'Find more project photos at [Gallery Link](https://doodlepad.school/gallery).',
      ].join('\n'),
    },
    {
      id: 's-2',
      heading: 'Field Trip Permission',
      body: [
        'Please review and sign the attached consent form:',
        '',
        '[attachment:Permission_Slip.pdf:150%20KB](https://storage.doodlepad.school/forms/permission.pdf)',
      ].join('\n'),
    },
  ]

  const email = newsletterEmailModule.newsletterEmail({
    schoolName: 'Horizon Microschool',
    title: 'Weekly Explorer - Week 14',
    sections,
    url: 'https://horizon.doodlepad.school/newsletters/123',
  })

  // 1. Subject and basic checks
  assert.equal(email.subject, 'Horizon Microschool: Weekly Explorer - Week 14')
  assert.ok(email.html.includes('Horizon Microschool'))
  assert.ok(email.html.includes('Weekly Explorer - Week 14'))

  // 2. YouTube embed in section 1
  assert.match(email.html, /img\.youtube\.com\/vi\/dQw4w9WgXcQ\/hqdefault\.jpg/)
  assert.match(email.html, /Watch on YouTube/)

  // 3. Callout in section 1
  assert.match(email.html, /Congratulations to Team Rover/)

  // 4. Markdown link in section 1
  assert.match(email.html, /<a\s+href="https:\/\/doodlepad\.school\/gallery"[^>]*>Gallery Link<\/a>/)

  // 5. Attachment in section 2
  assert.match(email.html, /Permission_Slip\.pdf/)
  assert.match(email.html, /150 KB/)
  assert.match(email.html, /https:\/\/storage\.doodlepad\.school\/forms\/permission\.pdf/)

  // 6. Plain text version includes section headings and bodies
  assert.ok(email.text.includes('SCIENCE PROJECT SHOWCASE'))
  assert.ok(email.text.includes('FIELD TRIP PERMISSION'))
  assert.ok(email.text.includes('https://storage.doodlepad.school/forms/permission.pdf'))
})
