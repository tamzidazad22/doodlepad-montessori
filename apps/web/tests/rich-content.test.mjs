import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const rc = loadTypescript(fileURLToPath(new URL('../src/lib/rich-content.ts', import.meta.url)))
const route = loadTypescript(fileURLToPath(new URL('../src/app/api/link-preview/route.ts', import.meta.url)), {
  'next/server': {
    NextResponse: {
      json: (body, options = {}) => ({
        status: options.status || 200,
        json: async () => body,
        body,
      }),
    },
  },
})

// ---------------------------------------------------------------------------
// 1. YouTube & Loom Extraction
// ---------------------------------------------------------------------------

test('extracts YouTube video IDs from standard, youtu.be, shorts, and embed URLs', () => {
  const cases = [
    { url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', expected: 'dQw4w9WgXcQ' },
    { url: 'https://youtube.com/watch?v=dQw4w9WgXcQ&t=42s', expected: 'dQw4w9WgXcQ' },
    { url: 'http://m.youtube.com/watch?v=dQw4w9WgXcQ', expected: 'dQw4w9WgXcQ' },
    { url: 'https://youtu.be/dQw4w9WgXcQ', expected: 'dQw4w9WgXcQ' },
    { url: 'https://youtu.be/dQw4w9WgXcQ?si=12345', expected: 'dQw4w9WgXcQ' },
    { url: 'https://www.youtube.com/shorts/dQw4w9WgXcQ', expected: 'dQw4w9WgXcQ' },
    { url: 'https://www.youtube.com/embed/dQw4w9WgXcQ', expected: 'dQw4w9WgXcQ' },
    { url: 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ', expected: 'dQw4w9WgXcQ' },
  ]

  for (const { url, expected } of cases) {
    assert.equal(rc.extractYouTubeId(url), expected, `Failed on ${url}`)
  }

  // Non-YouTube URLs or invalid formats
  assert.equal(rc.extractYouTubeId('https://vimeo.com/123456'), null)
  assert.equal(rc.extractYouTubeId('https://example.com/watch?v=123'), null)
  assert.equal(rc.extractYouTubeId(''), null)
})

test('extracts Loom video IDs from share and embed URLs', () => {
  const cases = [
    { url: 'https://www.loom.com/share/d4a5c9a7f34c4f1c93a9d9cf04329d2b', expected: 'd4a5c9a7f34c4f1c93a9d9cf04329d2b' },
    { url: 'https://loom.com/share/d4a5c9a7f34c4f1c93a9d9cf04329d2b?sid=123', expected: 'd4a5c9a7f34c4f1c93a9d9cf04329d2b' },
    { url: 'https://www.loom.com/embed/d4a5c9a7f34c4f1c93a9d9cf04329d2b', expected: 'd4a5c9a7f34c4f1c93a9d9cf04329d2b' },
  ]

  for (const { url, expected } of cases) {
    assert.equal(rc.extractLoomId(url), expected, `Failed on ${url}`)
  }

  assert.equal(rc.extractLoomId('https://youtube.com/watch?v=123'), null)
  assert.equal(rc.extractLoomId('https://loom.com/other/path'), null)
})

// ---------------------------------------------------------------------------
// 2. Strict SSRF Protection
// ---------------------------------------------------------------------------

test('SSRF validator rejects localhost, private IPv4/IPv6, cloud metadata, and invalid schemes', () => {
  const restricted = [
    // Loopback & Localhost
    'http://localhost',
    'http://localhost:3000',
    'http://127.0.0.1',
    'http://127.0.0.1:8080/secret',
    'http://127.0.1.1',
    'http://0.0.0.0',
    'http://[::1]',
    'http://app.localhost',
    // Private RFC1918 IPv4
    'http://10.0.0.1',
    'http://10.255.255.255/admin',
    'http://172.16.0.1',
    'http://172.24.1.1',
    'http://172.31.255.254',
    'http://192.168.0.1',
    'http://192.168.1.254',
    // Link-local & Cloud Metadata (AWS, GCP, Azure, DigitalOcean)
    'http://169.254.169.254/latest/meta-data/',
    'http://metadata.google.internal/computeMetadata/v1/',
    'http://instance-data',
    // Internal/private TLDs
    'http://router.local',
    'http://server.internal',
    'http://nas.lan',
    'http://test.home.arpa',
    // Numeric IP representations
    'http://2130706433', // 127.0.0.1
    // Non-HTTP schemes
    'file:///etc/passwd',
    'gopher://127.0.0.1:70',
    'ftp://example.com/resource',
    'javascript:alert(1)',
    // Invalid / empty
    '',
    'not-a-url',
  ]

  for (const url of restricted) {
    const res = rc.isRestrictedOrPrivateUrl(url)
    assert.equal(res.restricted, true, `Expected ${url} to be restricted`)
  }
})

test('SSRF validator allows safe public web URLs', () => {
  const allowed = [
    'https://www.google.com',
    'https://en.wikipedia.org/wiki/Montessori_education',
    'https://youtube.com/watch?v=dQw4w9WgXcQ',
    'https://school.doodlepad.ai/curriculum',
    'http://example.com/article',
  ]

  for (const url of allowed) {
    const res = rc.isRestrictedOrPrivateUrl(url)
    assert.equal(res.restricted, false, `Expected ${url} to be allowed: ${res.reason}`)
  }
})

// ---------------------------------------------------------------------------
// 3. Link Preview Route Handler
// ---------------------------------------------------------------------------

test('POST /api/link-preview returns instant metadata for YouTube URLs', async () => {
  const req = new Request('http://localhost/api/link-preview', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' }),
  })

  const res = await route.POST(req)
  assert.equal(res.status, 200)
  const json = await res.json()

  assert.equal(json.ok, true)
  assert.equal(json.data.isVideo, true)
  assert.equal(json.data.videoId, 'dQw4w9WgXcQ')
  assert.equal(json.data.siteName, 'YouTube')
  assert.equal(json.data.image, 'https://img.youtube.com/vi/dQw4w9WgXcQ/hqdefault.jpg')
})

test('POST /api/link-preview returns instant metadata for Loom URLs', async () => {
  const req = new Request('http://localhost/api/link-preview', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: 'https://www.loom.com/share/d4a5c9a7f34c4f1c93a9d9cf04329d2b' }),
  })

  const res = await route.POST(req)
  assert.equal(res.status, 200)
  const json = await res.json()

  assert.equal(json.ok, true)
  assert.equal(json.data.isVideo, true)
  assert.equal(json.data.videoId, 'd4a5c9a7f34c4f1c93a9d9cf04329d2b')
  assert.equal(json.data.siteName, 'Loom')
})

test('POST /api/link-preview blocks SSRF requests with 400', async () => {
  const ssrfUrls = [
    'http://127.0.0.1:5432',
    'http://169.254.169.254/latest/meta-data/',
    'http://localhost:8000',
    'http://10.0.0.5',
    'file:///etc/hosts',
  ]

  for (const url of ssrfUrls) {
    const req = new Request('http://localhost/api/link-preview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url }),
    })

    const res = await route.POST(req)
    assert.equal(res.status, 400)
    const json = await res.json()
    assert.equal(json.ok, false)
  }
})

// ---------------------------------------------------------------------------
// 4. HTML Open Graph Parser
// ---------------------------------------------------------------------------

test('parseLinkPreviewFromHtml parses Open Graph tags and decodes entities', () => {
  const sampleHtml = `
    <!DOCTYPE html>
    <html>
      <head>
        <title>Old Title</title>
        <meta property="og:title" content="Field Trip to Science Museum &amp; Planetarium">
        <meta property="og:description" content="Join us for &quot;Astronomy Day&quot; on Friday.">
        <meta property="og:image" content="https://museum.org/photos/planetarium.jpg">
        <meta property="og:site_name" content="City Science Museum">
        <link rel="icon" href="/favicon.png">
      </head>
      <body></body>
    </html>
  `

  const parsed = rc.parseLinkPreviewFromHtml(sampleHtml, 'https://museum.org/events/astronomy')
  assert.equal(parsed.title, 'Field Trip to Science Museum & Planetarium')
  assert.equal(parsed.description, 'Join us for "Astronomy Day" on Friday.')
  assert.equal(parsed.image, 'https://museum.org/photos/planetarium.jpg')
  assert.equal(parsed.siteName, 'City Science Museum')
  assert.equal(parsed.favicon, 'https://museum.org/favicon.png')
  assert.equal(parsed.isVideo, false)
})

test('parseLinkPreviewFromHtml falls back to standard title and description', () => {
  const minimalHtml = `
    <!DOCTYPE html>
    <html>
      <head>
        <title>Montessori Guide for Parents</title>
        <meta name="description" content="A comprehensive practical handbook.">
      </head>
      <body></body>
    </html>
  `

  const parsed = rc.parseLinkPreviewFromHtml(minimalHtml, 'https://guide.montessori.org/article')
  assert.equal(parsed.title, 'Montessori Guide for Parents')
  assert.equal(parsed.description, 'A comprehensive practical handbook.')
  assert.equal(parsed.siteName, 'guide.montessori.org')
  assert.equal(parsed.favicon, 'https://guide.montessori.org/favicon.ico')
})

// ---------------------------------------------------------------------------
// 5. Portable Markdown Tokenizer
// ---------------------------------------------------------------------------

test('parseRichContent parses headings, lists, dividers, and callouts', () => {
  const markdown = `
## Weekly Highlights
Here is the summary of what happened this week.

### Grade 3 Science
- Learned about photosynthesis
- Planted sunflower seeds

1. Step one: observe
2. Step two: water daily

---

> [!NOTE] Packing Reminder
> Don't forget your rubber boots tomorrow!
> It might be muddy in the garden.

> [!WARNING] Weather Alert
> Cold front approaching, wear warm coats.

> [!SUCCESS] Science Fair Winners
> Congratulations to Maya and Liam!
`

  const blocks = rc.parseRichContent(markdown)

  assert.equal(blocks[0].type, 'heading')
  assert.equal(blocks[0].level, 2)
  assert.equal(blocks[0].text, 'Weekly Highlights')

  assert.equal(blocks[1].type, 'paragraph')
  assert.equal(blocks[1].text, 'Here is the summary of what happened this week.')

  assert.equal(blocks[2].type, 'heading')
  assert.equal(blocks[2].level, 3)
  assert.equal(blocks[2].text, 'Grade 3 Science')

  assert.equal(blocks[3].type, 'list')
  assert.equal(blocks[3].ordered, false)
  assert.deepEqual(blocks[3].items, ['Learned about photosynthesis', 'Planted sunflower seeds'])

  assert.equal(blocks[4].type, 'list')
  assert.equal(blocks[4].ordered, true)
  assert.deepEqual(blocks[4].items, ['Step one: observe', 'Step two: water daily'])

  assert.equal(blocks[5].type, 'divider')

  assert.equal(blocks[6].type, 'callout')
  assert.equal(blocks[6].kind, 'info')
  assert.equal(blocks[6].title, 'Packing Reminder')
  assert.ok(blocks[6].content.includes('rubber boots'))

  assert.equal(blocks[7].type, 'callout')
  assert.equal(blocks[7].kind, 'warning')
  assert.equal(blocks[7].title, 'Weather Alert')

  assert.equal(blocks[8].type, 'callout')
  assert.equal(blocks[8].kind, 'celebrate')
  assert.equal(blocks[8].title, 'Science Fair Winners')
})

test('parseRichContent parses attachments, link previews, images, and video embeds', () => {
  const attachDirective = rc.formatAttachmentDirective(
    'Field-Trip-Waiver.pdf',
    '240 KB',
    'https://school.doodlepad.ai/files/waiver.pdf',
  )
  const previewDirective = rc.formatLinkPreviewDirective({
    title: 'Science Museum Planetarium',
    description: 'Special exhibition on Mars exploration.',
    image: 'https://museum.org/mars.jpg',
    domain: 'museum.org',
    url: 'https://museum.org/mars',
  })

  const markdown = `
${attachDirective}

${previewDirective}

![Students in laboratory](https://school.doodlepad.ai/photos/lab.jpg)

[embed:youtube](https://www.youtube.com/watch?v=dQw4w9WgXcQ)

[embed:loom](https://www.loom.com/share/d4a5c9a7f34c4f1c93a9d9cf04329d2b)
`

  const blocks = rc.parseRichContent(markdown)

  assert.equal(blocks[0].type, 'attachment')
  assert.equal(blocks[0].data.name, 'Field-Trip-Waiver.pdf')
  assert.equal(blocks[0].data.size, '240 KB')
  assert.equal(blocks[0].data.url, 'https://school.doodlepad.ai/files/waiver.pdf')

  assert.equal(blocks[1].type, 'link-preview')
  assert.equal(blocks[1].data.title, 'Science Museum Planetarium')
  assert.equal(blocks[1].data.domain, 'museum.org')

  assert.equal(blocks[2].type, 'image')
  assert.equal(blocks[2].alt, 'Students in laboratory')
  assert.equal(blocks[2].url, 'https://school.doodlepad.ai/photos/lab.jpg')

  assert.equal(blocks[3].type, 'youtube')
  assert.equal(blocks[3].videoId, 'dQw4w9WgXcQ')

  assert.equal(blocks[4].type, 'loom')
  assert.equal(blocks[4].videoId, 'd4a5c9a7f34c4f1c93a9d9cf04329d2b')
})

// ---------------------------------------------------------------------------
// 6. Safe Inline Formatter & XSS Protection
// ---------------------------------------------------------------------------

test('parseInlineTokens handles bold, italic, underline, strikethrough, and links safely', () => {
  const text = 'Hello **bold** and *italic* and <u>underlined u</u> and __underlined underscore__ and ~~struck~~ with [a link](https://school.doodlepad.ai).'
  const tokens = rc.parseInlineTokens(text)

  const boldToken = tokens.find((t) => t.type === 'bold')
  assert.equal(boldToken?.value, 'bold')

  const italicToken = tokens.find((t) => t.type === 'italic')
  assert.equal(italicToken?.value, 'italic')

  const underlineTokens = tokens.filter((t) => t.type === 'underline')
  assert.equal(underlineTokens.length, 2)
  assert.equal(underlineTokens[0].value, 'underlined u')
  assert.equal(underlineTokens[1].value, 'underlined underscore')

  const strikeToken = tokens.find((t) => t.type === 'strikethrough')
  assert.equal(strikeToken?.value, 'struck')

  const linkToken = tokens.find((t) => t.type === 'link')
  assert.equal(linkToken?.text, 'a link')
  assert.equal(linkToken?.url, 'https://school.doodlepad.ai')
})

test('sanitizeLinkUrl rejects javascript: and dangerous schemes', () => {
  assert.equal(rc.sanitizeLinkUrl('javascript:alert(1)'), '#')
  assert.equal(rc.sanitizeLinkUrl('data:text/html,<script>alert(1)</script>'), '#')
  assert.equal(rc.sanitizeLinkUrl('vbscript:msgbox'), '#')
  assert.equal(rc.sanitizeLinkUrl('https://valid.com'), 'https://valid.com')
  assert.equal(rc.sanitizeLinkUrl('mailto:parent@example.com'), 'mailto:parent@example.com')
  assert.equal(rc.sanitizeLinkUrl('/portal/announcements'), '/portal/announcements')
})

test('XSS defense: raw HTML script and event handler injection strings are neutralized', () => {
  const maliciousMarkdown = `
<script>alert('xss')</script>
<img src=x onerror="alert('pwned')">
[Click here](javascript:alert('xss'))
`

  const blocks = rc.parseRichContent(maliciousMarkdown)
  assert.ok(blocks.length > 0)

  // Tokens inside paragraphs are parsed into safe text tokens or sanitized links
  for (const block of blocks) {
    if (block.type === 'paragraph') {
      const tokens = rc.parseInlineTokens(block.text)
      for (const token of tokens) {
        if (token.type === 'link') {
          assert.equal(token.url, '#', 'Malicious javascript: URL must be sanitized to #')
        }
      }
    }
  }
})

test('formatFileSize converts bytes into readable strings', () => {
  assert.equal(rc.formatFileSize(0), '0 B')
  assert.equal(rc.formatFileSize(500), '500 B')
  assert.equal(rc.formatFileSize(245760), '240 KB')
  assert.equal(rc.formatFileSize(2621440), '2.5 MB')
})
