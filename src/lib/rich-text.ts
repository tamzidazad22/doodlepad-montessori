// Tiny allowlist HTML sanitizer for short rich text such as the weekly theme description.
// Pure and dependency free, so it runs on the server (before saving) and in the browser (before
// rendering). It rebuilds the markup from scratch: unknown tags are dropped but their text is kept,
// script and style content is removed, every attribute except a safe link href is discarded.

const ALLOWED_TAGS = new Set(['p', 'br', 'strong', 'em', 'ul', 'ol', 'li', 'a', 'h2', 'h3'])
const VOID_TAGS = new Set(['br'])
const DROP_WITH_CONTENT = new Set(['script', 'style', 'iframe', 'object', 'embed', 'template', 'noscript', 'svg', 'math'])
const ALIASES: Record<string, string> = { b: 'strong', i: 'em' }
const MAX_DEPTH = 20

const escapeText = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const escapeAttr = (text: string) => escapeText(text).replace(/"/g, '&quot;')

function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi, (match, body: string) => {
    const key = body.toLowerCase()
    if (key === 'amp') return '&'
    if (key === 'lt') return '<'
    if (key === 'gt') return '>'
    if (key === 'quot') return '"'
    if (key === 'apos') return "'"
    if (key === 'nbsp') return ' '
    const code = key.startsWith('#x') ? parseInt(key.slice(2), 16) : parseInt(key.slice(1), 10)
    if (!Number.isFinite(code) || code < 32 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) return match
    return String.fromCodePoint(code)
  })
}

const IGNORED_IN_URL = new RegExp('[\u0000-\u0020\u007f-\u009f\u200b-\u200f\u2028\u2029\ufeff]', 'g')

/** Only http, https and mailto links survive. Returns '' for anything else. */
export function safeHref(value: string): string {
  // Strip control characters and spaces that browsers ignore inside a scheme ("java\tscript:").
  const href = decodeEntities(value).replace(IGNORED_IN_URL, '')
  if (!href) return ''
  if (/^(https?:\/\/|mailto:)/i.test(href)) {
    if (/^https?:\/\/$/i.test(href)) return ''
    return href.slice(0, 2000)
  }
  return ''
}

function readHref(attrs: string): string {
  const m = attrs.match(/(?:^|[\s/])href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/i)
  return safeHref(m ? (m[1] ?? m[2] ?? m[3] ?? '') : '')
}

const TOKEN = /<!--[\s\S]*?-->|<(\/?)([a-zA-Z][a-zA-Z0-9]*)((?:"[^"]*"|'[^']*'|[^'">])*)>|<[^>]*>|[^<]+|</g

/**
 * Returns safe HTML limited to p, br, strong, em, ul, ol, li, a (href http/https/mailto, with
 * rel and target added) and h2 and h3. Safe to call again on its own output (idempotent).
 */
export function sanitizeRichHtml(input: unknown): string {
  if (typeof input !== 'string' || !input) return ''
  let out = ''
  const open: string[] = []
  let skipUntil: string | null = null
  let skipDepth = 0

  for (const match of input.matchAll(TOKEN)) {
    const [token, closing, rawName, attrs = ''] = match
    if (!rawName) {
      if (skipUntil || token.startsWith('<!--')) continue
      if (token === '<' || token.startsWith('<')) continue // stray or malformed tag
      out += escapeText(decodeEntities(token))
      continue
    }
    const name = rawName.toLowerCase()
    if (skipUntil) {
      if (name === skipUntil) {
        if (closing) skipDepth -= 1
        else if (!/\/\s*$/.test(attrs)) skipDepth += 1
        if (skipDepth <= 0) skipUntil = null
      }
      continue
    }
    if (DROP_WITH_CONTENT.has(name)) {
      if (!closing && !/\/\s*$/.test(attrs)) {
        skipUntil = name
        skipDepth = 1
      }
      continue
    }
    const tag = ALIASES[name] ?? name
    if (!ALLOWED_TAGS.has(tag)) continue
    if (closing) {
      if (VOID_TAGS.has(tag)) continue
      const at = open.lastIndexOf(tag)
      if (at === -1) continue
      while (open.length > at) out += `</${open.pop()}>`
      continue
    }
    if (VOID_TAGS.has(tag)) {
      out += '<br>'
      continue
    }
    if (open.length >= MAX_DEPTH) continue
    if (tag === 'a') {
      const href = readHref(attrs)
      if (!href) continue // a link without a safe address is just its text
      out += `<a href="${escapeAttr(href)}" rel="noopener noreferrer nofollow" target="_blank">`
    } else {
      out += `<${tag}>`
    }
    open.push(tag)
  }
  while (open.length) out += `</${open.pop()}>`
  return out
}

/** Visible text of some HTML (sanitized first), blocks separated by spaces. */
export function htmlToPlainText(html: unknown): string {
  return decodeEntities(sanitizeRichHtml(html).replace(/<\/(p|li|h2|h3)>|<br>/g, ' ').replace(/<[^>]+>/g, ''))
    .replace(/\s+/g, ' ')
    .trim()
}

/** True when the HTML has no visible text (an empty editor gives "<p></p>"). */
export const isRichTextEmpty = (html: unknown) => htmlToPlainText(html) === ''

/** Plain text turned into safe paragraphs, for old summaries that were never HTML. */
export function plainTextToHtml(text: unknown): string {
  if (typeof text !== 'string' || !text.trim()) return ''
  return text
    .trim()
    .split(/\n{2,}/)
    .map((block) => `<p>${escapeText(block.trim()).replace(/\n/g, '<br>')}</p>`)
    .join('')
}
