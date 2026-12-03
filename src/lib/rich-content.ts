/**
 * Rich Content Engine for Doodlepad Microschool
 * Shared across Announcements and Newsletters.
 *
 * Handles:
 * - SSRF-safe URL validation
 * - YouTube and Loom video ID extraction & metadata
 * - Open Graph and HTML metadata scraping
 * - Portable markdown tokenization (headings, lists, callouts, embeds, attachments, link previews, inline formatting)
 */

export interface LinkPreviewData {
  url: string
  title: string
  description: string
  image: string
  siteName: string
  favicon: string
  isVideo?: boolean
  videoId?: string | null
  type?: 'video' | 'link' | 'attachment'
}

export type CalloutKind = 'info' | 'warning' | 'celebrate'

export interface AttachmentData {
  name: string
  size: string
  url: string
}

export interface LinkPreviewBlockData {
  url: string
  title: string
  description?: string
  image?: string
  domain?: string
}

export type RichBlock =
  | { type: 'heading'; level: 2 | 3; text: string }
  | { type: 'paragraph'; text: string }
  | { type: 'list'; ordered: boolean; items: string[] }
  | { type: 'divider' }
  | { type: 'callout'; kind: CalloutKind; title?: string; content: string }
  | { type: 'youtube'; videoId: string; url: string }
  | { type: 'loom'; videoId: string; url: string }
  | { type: 'link-preview'; data: LinkPreviewBlockData }
  | { type: 'attachment'; data: AttachmentData }
  | { type: 'image'; alt: string; url: string }

export type InlineToken =
  | { type: 'text'; value: string }
  | { type: 'bold'; value: string }
  | { type: 'italic'; value: string }
  | { type: 'underline'; value: string }
  | { type: 'strikethrough'; value: string }
  | { type: 'code'; value: string }
  | { type: 'link'; text: string; url: string }

// ---------------------------------------------------------------------------
// 1. YouTube & Loom Video Extraction
// ---------------------------------------------------------------------------

/**
 * Extracts 11-character YouTube video ID from various YouTube URL formats:
 * - youtube.com/watch?v=...
 * - m.youtube.com/watch?v=...
 * - youtu.be/...
 * - youtube.com/shorts/...
 * - youtube.com/embed/...
 * - youtube.com/live/...
 * - query parameters (?feature=shared, ?si=..., &t=..., ?v=... in any order)
 */
export function extractYouTubeId(url: string): string | null {
  if (!url || typeof url !== 'string') return null
  const trimmed = url.trim()

  // 1. URL-based robust parsing
  try {
    const withProto = trimmed.startsWith('http://') || trimmed.startsWith('https://') ? trimmed : `https://${trimmed}`
    const parsed = new URL(withProto)
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '')

    // youtu.be/<id>
    if (host === 'youtu.be') {
      const id = parsed.pathname.slice(1).split('/')[0]?.split('?')[0]
      if (id && /^[a-zA-Z0-9_-]{11}$/.test(id)) {
        return id
      }
    }

    // youtube.com, m.youtube.com, youtube-nocookie.com, etc.
    if (
      host === 'youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'youtube-nocookie.com' ||
      host.endsWith('.youtube.com')
    ) {
      // /watch?v=...
      const vParam = parsed.searchParams.get('v')
      if (vParam && /^[a-zA-Z0-9_-]{11}$/.test(vParam)) {
        return vParam
      }

      // /embed/<id>, /shorts/<id>, /live/<id>, /v/<id>
      const pathParts = parsed.pathname.split('/').filter(Boolean)
      if (pathParts.length >= 2 && ['embed', 'shorts', 'live', 'v'].includes(pathParts[0].toLowerCase())) {
        const id = pathParts[1].split('?')[0]
        if (id && /^[a-zA-Z0-9_-]{11}$/.test(id)) {
          return id
        }
      }
    }
  } catch {
    // Fall back to regex
  }

  // 2. Regex fallback
  const match = trimmed.match(
    /(?:(?:m\.|www\.)?youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|v\/|live\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/i,
  )
  return match ? match[1] : null
}

/**
 * Extracts Loom video ID from share or embed URLs:
 * - loom.com/share/...
 * - loom.com/embed/...
 */
export function extractLoomId(url: string): string | null {
  if (!url || typeof url !== 'string') return null
  const trimmed = url.trim()

  try {
    const withProto = trimmed.startsWith('http://') || trimmed.startsWith('https://') ? trimmed : `https://${trimmed}`
    const parsed = new URL(withProto)
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '')
    if (host === 'loom.com' || host.endsWith('.loom.com')) {
      const parts = parsed.pathname.split('/').filter(Boolean)
      if (parts.length >= 2 && ['share', 'embed'].includes(parts[0].toLowerCase())) {
        const id = parts[1].split('?')[0]
        if (id && /^[a-zA-Z0-9_-]+$/.test(id)) {
          return id
        }
      }
    }
  } catch {
    // Fall back to regex
  }

  const match = trimmed.match(/loom\.com\/(?:share|embed)\/([a-zA-Z0-9_-]+)/i)
  return match ? match[1] : null
}

export function getYouTubeThumbnailUrl(id: string): string {
  return `https://img.youtube.com/vi/${id}/hqdefault.jpg`
}

export function getYouTubeEmbedUrl(id: string): string {
  return `https://www.youtube-nocookie.com/embed/${id}`
}

export function getLoomEmbedUrl(id: string): string {
  return `https://www.loom.com/embed/${id}`
}

// ---------------------------------------------------------------------------
// 2. Strict SSRF Protection
// ---------------------------------------------------------------------------

/**
 * Validates URL against SSRF vulnerabilities:
 * - Requires http: or https:
 * - Rejects private, loopback, link-local, carrier-grade NAT, or internal network addresses
 * - Blocks metadata endpoints (e.g. 169.254.169.254, metadata.google.internal)
 */
export function isRestrictedOrPrivateUrl(urlStr: string): { restricted: boolean; reason?: string } {
  if (!urlStr || typeof urlStr !== 'string') {
    return { restricted: true, reason: 'URL is required' }
  }

  let parsed: URL
  try {
    parsed = new URL(urlStr.trim())
  } catch {
    return { restricted: true, reason: 'Invalid URL format' }
  }

  const protocol = parsed.protocol.toLowerCase()
  if (protocol !== 'http:' && protocol !== 'https:') {
    return { restricted: true, reason: `Protocol "${protocol}" not allowed. Only http: and https: are supported.` }
  }

  let hostname = parsed.hostname.toLowerCase().trim()
  if (!hostname) {
    return { restricted: true, reason: 'Hostname is missing' }
  }

  // Remove surrounding brackets for IPv6
  if (hostname.startsWith('[') && hostname.endsWith(']')) {
    hostname = hostname.slice(1, -1)
  }

  // Common loopback and internal hostname patterns
  if (
    hostname === 'localhost' ||
    hostname === '0.0.0.0' ||
    hostname === '127.0.0.1' ||
    hostname === '::1' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    hostname.endsWith('.lan') ||
    hostname.endsWith('.home.arpa') ||
    hostname.endsWith('.test') ||
    hostname === 'metadata.google.internal' ||
    hostname === 'instance-data'
  ) {
    return { restricted: true, reason: 'Loopback or internal hostname not allowed' }
  }

  // Numeric or hex IP representation check (e.g. http://2130706433 or http://0x7f000001)
  if (/^(?:0x[0-9a-fA-F]+|\d+)$/.test(hostname)) {
    return { restricted: true, reason: 'Numeric IP hostname format not allowed' }
  }

  // IPv4 dotted-decimal validation
  const ipv4Match = hostname.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/)
  if (ipv4Match) {
    const octets = [
      Number.parseInt(ipv4Match[1], 10),
      Number.parseInt(ipv4Match[2], 10),
      Number.parseInt(ipv4Match[3], 10),
      Number.parseInt(ipv4Match[4], 10),
    ]

    // Verify all octets are <= 255
    if (octets.some((o) => o > 255)) {
      return { restricted: true, reason: 'Invalid IPv4 octet' }
    }

    const [o0, o1] = octets

    // 0.0.0.0/8 (current network)
    if (o0 === 0) return { restricted: true, reason: '0.0.0.0/8 range not allowed' }
    // 10.0.0.0/8 (private)
    if (o0 === 10) return { restricted: true, reason: 'Private 10.0.0.0/8 range not allowed' }
    // 127.0.0.0/8 (loopback)
    if (o0 === 127) return { restricted: true, reason: 'Loopback 127.0.0.0/8 range not allowed' }
    // 169.254.0.0/16 (link-local & AWS/GCP metadata)
    if (o0 === 169 && o1 === 254) return { restricted: true, reason: 'Link-local/metadata 169.254.0.0/16 not allowed' }
    // 172.16.0.0/12 (private: 172.16.x - 172.31.x)
    if (o0 === 172 && o1 >= 16 && o1 <= 31) return { restricted: true, reason: 'Private 172.16.0.0/12 range not allowed' }
    // 192.168.0.0/16 (private)
    if (o0 === 192 && o1 === 168) return { restricted: true, reason: 'Private 192.168.0.0/16 range not allowed' }
    // 100.64.0.0/10 (carrier-grade NAT)
    if (o0 === 100 && o1 >= 64 && o1 <= 127) return { restricted: true, reason: 'Shared address range not allowed' }
    // Multicast & Reserved (224.0.0.0+)
    if (o0 >= 224) return { restricted: true, reason: 'Multicast or reserved IP range not allowed' }
  }

  // IPv6 checks
  if (hostname.includes(':')) {
    const lower = hostname.toLowerCase()
    if (
      lower === '::1' ||
      lower.startsWith('fe80:') || // link-local
      lower.startsWith('fc00:') || // unique local
      lower.startsWith('fd00:') || // unique local
      lower.startsWith('::ffff:127.') || // IPv4-mapped loopback
      lower.startsWith('::ffff:10.') ||
      lower.startsWith('::ffff:192.168.') ||
      lower.startsWith('::ffff:169.254.')
    ) {
      return { restricted: true, reason: 'IPv6 private or loopback address not allowed' }
    }
  }

  // Port checks: disallow dangerous or administrative ports
  if (parsed.port) {
    const port = Number.parseInt(parsed.port, 10)
    const dangerousPorts = [21, 22, 23, 25, 53, 110, 135, 139, 143, 445, 1433, 1521, 3306, 5432, 6379, 11211, 27017]
    if (dangerousPorts.includes(port)) {
      return { restricted: true, reason: `Port ${port} is restricted` }
    }
  }

  return { restricted: false }
}

// ---------------------------------------------------------------------------
// 3. HTML & Open Graph Parser
// ---------------------------------------------------------------------------

export function decodeHtmlEntities(str: string): string {
  if (!str) return ''
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/&#x2F;/g, '/')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
}

export function parseLinkPreviewFromHtml(html: string, pageUrl: string): LinkPreviewData {
  let urlObj: URL
  try {
    urlObj = new URL(pageUrl)
  } catch {
    urlObj = new URL('https://example.com')
  }

  const hostname = urlObj.hostname.replace(/^www\./, '')

  const getMeta = (prop: string): string | null => {
    const regex1 = new RegExp(`<meta[^>]+(?:property|name)=["'](?:og:)?${prop}["'][^>]+content=["']([^"']*)["']`, 'i')
    const regex2 = new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]+(?:property|name)=["'](?:og:)?${prop}["']`, 'i')
    const match = html.match(regex1) || html.match(regex2)
    return match ? decodeHtmlEntities(match[1].trim()) : null
  }

  // 1. Title
  let title = getMeta('title')
  if (!title) {
    const titleMatch = html.match(/<title[^>]*>([^<]*)<\/title>/i)
    if (titleMatch) title = decodeHtmlEntities(titleMatch[1].trim())
  }
  if (!title) title = hostname

  // 2. Description
  let description = getMeta('description')
  if (!description) {
    const metaDesc = html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i)
    if (metaDesc) description = decodeHtmlEntities(metaDesc[1].trim())
  }
  description = description || ''

  // 3. Image
  let image = getMeta('image') || getMeta('image:url') || getMeta('image:secure_url') || ''
  if (image) {
    try {
      image = new URL(image, pageUrl).toString()
    } catch {
      image = ''
    }
  }

  // 4. Site Name
  let siteName = getMeta('site_name') || ''
  if (!siteName) siteName = hostname

  // 5. Favicon
  let favicon = ''
  const iconMatch = html.match(/<link[^>]+rel=["'](?:shortcut )?icon["'][^>]+href=["']([^"']*)["']/i)
  if (iconMatch && iconMatch[1]) {
    try {
      favicon = new URL(iconMatch[1], pageUrl).toString()
    } catch {
      favicon = ''
    }
  }
  if (!favicon) {
    favicon = `${urlObj.origin}/favicon.ico`
  }

  // Check if YouTube
  const youtubeId = extractYouTubeId(pageUrl)
  if (youtubeId) {
    return {
      url: pageUrl,
      title: title || 'YouTube Video',
      description: description || 'Watch on YouTube',
      image: image || getYouTubeThumbnailUrl(youtubeId),
      siteName: 'YouTube',
      favicon: 'https://www.youtube.com/s/desktop/favicon.ico',
      isVideo: true,
      videoId: youtubeId,
      type: 'video',
    }
  }

  // Check if Loom
  const loomId = extractLoomId(pageUrl)
  if (loomId) {
    return {
      url: pageUrl,
      title: title || 'Loom Video',
      description: description || 'Watch video on Loom',
      image: image || 'https://cdn.loom.com/assets/favicon.ico',
      siteName: 'Loom',
      favicon: 'https://cdn.loom.com/assets/favicon.ico',
      isVideo: true,
      videoId: loomId,
      type: 'video',
    }
  }

  return {
    url: pageUrl,
    title,
    description,
    image,
    siteName,
    favicon,
    isVideo: false,
    videoId: null,
    type: 'link',
  }
}

// ---------------------------------------------------------------------------
// 4. Directives Formatters & Helpers
// ---------------------------------------------------------------------------

export function formatFileSize(bytes: number): string {
  if (bytes <= 0) return '0 B'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function formatAttachmentDirective(name: string, size: string, url: string): string {
  const cleanName = encodeURIComponent(name.trim())
  const cleanSize = encodeURIComponent(size.trim())
  return `[attachment:${cleanName}:${cleanSize}](${url.trim()})`
}

export function parseAttachmentDirective(directiveInside: string, url: string): AttachmentData | null {
  // Format: attachment:name:size
  const parts = directiveInside.split(':')
  if (parts.length < 3 || parts[0] !== 'attachment') return null
  const rawName = parts[1]
  const rawSize = parts.slice(2).join(':') // handle size having colons if any
  try {
    const name = decodeURIComponent(rawName)
    const size = decodeURIComponent(rawSize)
    return { name, size, url }
  } catch {
    return { name: rawName, size: rawSize, url }
  }
}

export function formatLinkPreviewDirective(data: {
  title: string
  description?: string
  image?: string
  domain?: string
  url: string
}): string {
  const title = encodeURIComponent(data.title || '')
  const desc = encodeURIComponent(data.description || '')
  const image = encodeURIComponent(data.image || '')
  const domain = encodeURIComponent(data.domain || '')
  return `[link-preview:${title}:${desc}:${image}:${domain}](${data.url.trim()})`
}

export function parseLinkPreviewDirective(directiveInside: string, url: string): LinkPreviewBlockData | null {
  // Format: link-preview:title:desc:image:domain
  const parts = directiveInside.split(':')
  if (parts.length < 2 || parts[0] !== 'link-preview') return null
  const rawTitle = parts[1] || ''
  const rawDesc = parts[2] || ''
  const rawImg = parts[3] || ''
  const rawDomain = parts[4] || ''
  try {
    return {
      url,
      title: decodeURIComponent(rawTitle),
      description: decodeURIComponent(rawDesc),
      image: decodeURIComponent(rawImg),
      domain: decodeURIComponent(rawDomain),
    }
  } catch {
    return {
      url,
      title: rawTitle,
      description: rawDesc,
      image: rawImg,
      domain: rawDomain,
    }
  }
}

// ---------------------------------------------------------------------------
// 5. Portable Markdown Tokenizer
// ---------------------------------------------------------------------------

/**
 * Tokenizes markdown content into structured blocks for rendering.
 */
export function parseRichContent(markdown: string): RichBlock[] {
  if (!markdown || typeof markdown !== 'string') return []

  const rawLines = markdown.replace(/\r\n/g, '\n').split('\n')
  const blocks: RichBlock[] = []
  let i = 0

  while (i < rawLines.length) {
    const line = rawLines[i]
    const trimmed = line.trim()

    // Empty line -> skip
    if (!trimmed) {
      i++
      continue
    }

    // 1. Horizontal Divider: --- or ***
    if (/^(\-{3,}|\*{3,})$/.test(trimmed)) {
      blocks.push({ type: 'divider' })
      i++
      continue
    }

    // 2. Callout alert banner: > [!NOTE], > [!WARNING], > [!SUCCESS], etc.
    const calloutMatch = trimmed.match(/^>\s*\[!(NOTE|INFO|WARNING|IMPORTANT|CAUTION|ALERT|SUCCESS|CELEBRATE|TIP|EVENT)\](?:\s+(.*))?$/i)
    if (calloutMatch) {
      const tag = calloutMatch[1].toUpperCase()
      const title = calloutMatch[2]?.trim() || undefined
      let kind: CalloutKind = 'info'
      if (['WARNING', 'IMPORTANT', 'CAUTION', 'ALERT'].includes(tag)) {
        kind = 'warning'
      } else if (['SUCCESS', 'CELEBRATE', 'TIP', 'EVENT'].includes(tag)) {
        kind = 'celebrate'
      }

      // Collect subsequent callout lines (lines starting with > or indented)
      const calloutLines: string[] = []
      i++
      while (i < rawLines.length) {
        const next = rawLines[i]
        const nextTrim = next.trim()
        if (nextTrim.startsWith('>')) {
          // If a new callout header begins, stop collecting for current callout
          if (/^>\s*\[!(NOTE|INFO|WARNING|IMPORTANT|CAUTION|ALERT|SUCCESS|CELEBRATE|TIP|EVENT)\]/i.test(nextTrim)) {
            break
          }
          calloutLines.push(nextTrim.replace(/^>\s?/, ''))
          i++
        } else if (nextTrim === '') {
          // If followed by another > line that is not a new callout header, preserve empty line; otherwise stop
          if (
            i + 1 < rawLines.length &&
            rawLines[i + 1].trim().startsWith('>') &&
            !/^>\s*\[!(NOTE|INFO|WARNING|IMPORTANT|CAUTION|ALERT|SUCCESS|CELEBRATE|TIP|EVENT)\]/i.test(rawLines[i + 1].trim())
          ) {
            calloutLines.push('')
            i++
          } else {
            i++
            break
          }
        } else {
          break
        }
      }

      blocks.push({
        type: 'callout',
        kind,
        title,
        content: calloutLines.join('\n').trim(),
      })
      continue
    }

    // 3. YouTube Embed directive: [embed:youtube](url) or [youtube](url) or bare YouTube URL
    const ytDirective = trimmed.match(/^\[(?:embed:)?youtube\]\((https?:\/\/[^\s)]+)\)$/i)
    if (ytDirective) {
      const ytId = extractYouTubeId(ytDirective[1])
      if (ytId) {
        blocks.push({ type: 'youtube', videoId: ytId, url: ytDirective[1] })
        i++
        continue
      }
    }

    // Bare YouTube URL on its own line
    const ytBareId = extractYouTubeId(trimmed)
    if (
      ytBareId &&
      /^https?:\/\/(?:[a-zA-Z0-9_-]+\.)?(?:youtube(?:-nocookie)?\.com|youtu\.be)\/[^\s]+$/i.test(trimmed)
    ) {
      blocks.push({ type: 'youtube', videoId: ytBareId, url: trimmed })
      i++
      continue
    }

    // 4. Loom Embed directive: [embed:loom](url) or [loom](url) or bare Loom URL
    const loomDirective = trimmed.match(/^\[(?:embed:)?loom\]\((https?:\/\/[^\s)]+)\)$/i)
    if (loomDirective) {
      const loomId = extractLoomId(loomDirective[1])
      if (loomId) {
        blocks.push({ type: 'loom', videoId: loomId, url: loomDirective[1] })
        i++
        continue
      }
    }

    const loomBareId = extractLoomId(trimmed)
    if (
      loomBareId &&
      /^https?:\/\/(?:[a-zA-Z0-9_-]+\.)?loom\.com\/[^\s]+$/i.test(trimmed)
    ) {
      blocks.push({ type: 'loom', videoId: loomBareId, url: trimmed })
      i++
      continue
    }

    // 5. Attachment directive: [attachment:name:size](url)
    const attachMatch = trimmed.match(/^\[(attachment:[^\]]+)\]\((https?:\/\/[^\s)]+|data:[^\s)]+)\)$/)
    if (attachMatch) {
      const parsedAttach = parseAttachmentDirective(attachMatch[1], attachMatch[2])
      if (parsedAttach) {
        blocks.push({ type: 'attachment', data: parsedAttach })
        i++
        continue
      }
    }

    // 6. Link Preview card directive: [link-preview:title:desc:image:domain](url) or [preview:card](url)
    const previewMatch = trimmed.match(/^\[(link-preview:[^\]]*)\]\((https?:\/\/[^\s)]+)\)$/)
    if (previewMatch) {
      const parsedPreview = parseLinkPreviewDirective(previewMatch[1], previewMatch[2])
      if (parsedPreview) {
        blocks.push({ type: 'link-preview', data: parsedPreview })
        i++
        continue
      }
    }

    // 7. Image: ![alt](url)
    const imgMatch = trimmed.match(/^!\[([^\]]*)\]\((https?:\/\/[^\s)]+|data:image\/[^\s)]+)\)$/)
    if (imgMatch) {
      blocks.push({ type: 'image', alt: imgMatch[1], url: imgMatch[2] })
      i++
      continue
    }

    // 8. Headings: ## Heading 2, ### Heading 3
    const h3Match = trimmed.match(/^###\s+(.+)$/)
    if (h3Match) {
      blocks.push({ type: 'heading', level: 3, text: h3Match[1].trim() })
      i++
      continue
    }

    const h2Match = trimmed.match(/^##\s+(.+)$/)
    if (h2Match) {
      blocks.push({ type: 'heading', level: 2, text: h2Match[1].trim() })
      i++
      continue
    }

    // 9. Unordered list: starts with - or *
    if (/^[-*]\s+/.test(trimmed)) {
      const items: string[] = []
      while (i < rawLines.length && /^[-*]\s+/.test(rawLines[i].trim())) {
        items.push(rawLines[i].trim().replace(/^[-*]\s+/, ''))
        i++
      }
      blocks.push({ type: 'list', ordered: false, items })
      continue
    }

    // 10. Ordered list: starts with 1. 2. etc.
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = []
      while (i < rawLines.length && /^\d+\.\s+/.test(rawLines[i].trim())) {
        items.push(rawLines[i].trim().replace(/^\d+\.\s+/, ''))
        i++
      }
      blocks.push({ type: 'list', ordered: true, items })
      continue
    }

    // 11. Normal paragraph (collect lines until empty line or special block)
    const paraLines: string[] = [line]
    i++
    while (i < rawLines.length) {
      const next = rawLines[i]
      const nextTrim = next.trim()
      if (
        !nextTrim ||
        /^(\-{3,}|\*{3,})$/.test(nextTrim) ||
        /^>\s*\[!/.test(nextTrim) ||
        /^###?\s+/.test(nextTrim) ||
        /^[-*]\s+/.test(nextTrim) ||
        /^\d+\.\s+/.test(nextTrim) ||
        /^\[(?:embed:)?(?:youtube|loom)\]/i.test(nextTrim) ||
        /^\[attachment:/i.test(nextTrim) ||
        /^\[link-preview:/i.test(nextTrim) ||
        /^!\[/.test(nextTrim) ||
        (extractYouTubeId(nextTrim) && /^https?:\/\/(?:[a-zA-Z0-9_-]+\.)?(?:youtube(?:-nocookie)?\.com|youtu\.be)\/[^\s]+$/i.test(nextTrim)) ||
        (extractLoomId(nextTrim) && /^https?:\/\/(?:[a-zA-Z0-9_-]+\.)?loom\.com\/[^\s]+$/i.test(nextTrim))
      ) {
        break
      }
      paraLines.push(next)
      i++
    }

    blocks.push({ type: 'paragraph', text: paraLines.join('\n') })
  }

  return blocks
}

// ---------------------------------------------------------------------------
// 6. Safe Inline Formatter
// ---------------------------------------------------------------------------

/**
 * Sanitizes URLs to prevent javascript: and dangerous schemes.
 */
export function sanitizeLinkUrl(url: string): string {
  if (!url) return '#'
  const trimmed = url.trim()
  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('mailto:') ||
    trimmed.startsWith('tel:') ||
    trimmed.startsWith('/')
  ) {
    return trimmed
  }
  return '#'
}

/**
 * Parses inline formatting (bold, italic, underline, strikethrough, code, links)
 * into typed tokens, escaping any raw HTML tags to prevent XSS.
 */
export function parseInlineTokens(text: string): InlineToken[] {
  if (!text) return []

  // Token regex for:
  // - Code: `code`
  // - Bold: **bold**
  // - Underline: <u>text</u> or __text__
  // - Strikethrough: ~~text~~
  // - Italic: *italic* or _italic_
  // - Link: [text](url)
  const tokenRegex =
    /(`([^`]+)`)|(\*\*([^*]+)\*\*)|(<u>([^<]+)<\/u>)|(__([^_]+)__)|(~~([^~]+)~~)|(\*([^*]+)\*)|(_([^_]+)_)|(\[([^\]]+)\]\(([^)]+)\))/g

  const tokens: InlineToken[] = []
  let lastIndex = 0
  let match: RegExpExecArray | null

  while ((match = tokenRegex.exec(text)) !== null) {
    // Plain text before match
    if (match.index > lastIndex) {
      tokens.push({ type: 'text', value: text.slice(lastIndex, match.index) })
    }

    if (match[1]) {
      // Code: `code`
      tokens.push({ type: 'code', value: match[2] })
    } else if (match[3]) {
      // Bold: **bold**
      tokens.push({ type: 'bold', value: match[4] })
    } else if (match[5]) {
      // Underline: <u>text</u>
      tokens.push({ type: 'underline', value: match[6] })
    } else if (match[7]) {
      // Underline: __text__
      tokens.push({ type: 'underline', value: match[8] })
    } else if (match[9]) {
      // Strikethrough: ~~text~~
      tokens.push({ type: 'strikethrough', value: match[10] })
    } else if (match[11]) {
      // Italic: *italic*
      tokens.push({ type: 'italic', value: match[12] })
    } else if (match[13]) {
      // Italic: _italic_
      tokens.push({ type: 'italic', value: match[14] })
    } else if (match[15]) {
      // Link: [text](url)
      tokens.push({
        type: 'link',
        text: match[16],
        url: sanitizeLinkUrl(match[17]),
      })
    }

    lastIndex = match.index + match[0].length
  }

  if (lastIndex < text.length) {
    tokens.push({ type: 'text', value: text.slice(lastIndex) })
  }

  return tokens
}

// ---------------------------------------------------------------------------
// 7. Email Safe HTML Renderer
// ---------------------------------------------------------------------------

export const escapeHtml = (value: string): string =>
  (value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')

export function renderInlineToEmailHtml(text: string): string {
  if (!text) return ''
  const tokens = parseInlineTokens(text)
  return tokens
    .map((token) => {
      switch (token.type) {
        case 'bold':
          return `<strong>${escapeHtml(token.value)}</strong>`
        case 'italic':
          return `<em>${escapeHtml(token.value)}</em>`
        case 'underline':
          return `<u>${escapeHtml(token.value)}</u>`
        case 'strikethrough':
          return `<del>${escapeHtml(token.value)}</del>`
        case 'code':
          return `<code style="background:#f1f5f9;padding:2px 5px;border-radius:4px;font-size:13px;font-family:monospace;color:#0f172a">${escapeHtml(token.value)}</code>`
        case 'link':
          return `<a href="${escapeHtml(token.url)}" target="_blank" rel="noopener noreferrer" style="color:#0284c7;text-decoration:underline">${escapeHtml(token.text)}</a>`
        case 'text':
        default:
          return escapeHtml(token.value)
      }
    })
    .join('')
}

export function renderRichContentToEmailHtml(content: string): string {
  if (!content || !content.trim()) return ''

  const blocks = parseRichContent(content)
  if (blocks.length === 0) return ''

  const renderedBlocks: string[] = []

  for (const block of blocks) {
    switch (block.type) {
      case 'heading': {
        if (block.level === 2) {
          renderedBlocks.push(
            `<h2 style="margin:20px 0 8px;font-size:18px;line-height:26px;font-weight:700;color:#0b1f3a">${renderInlineToEmailHtml(block.text)}</h2>`,
          )
        } else {
          renderedBlocks.push(
            `<h3 style="margin:16px 0 6px;font-size:16px;line-height:24px;font-weight:600;color:#0b1f3a">${renderInlineToEmailHtml(block.text)}</h3>`,
          )
        }
        break
      }
      case 'paragraph': {
        renderedBlocks.push(
          `<p style="margin:0 0 16px;font-size:15px;line-height:24px;color:#334155;white-space:pre-line">${renderInlineToEmailHtml(block.text)}</p>`,
        )
        break
      }
      case 'list': {
        const tag = block.ordered ? 'ol' : 'ul'
        const itemsHtml = block.items
          .map((item) => `<li style="margin-bottom:6px">${renderInlineToEmailHtml(item)}</li>`)
          .join('\n')
        renderedBlocks.push(
          `<${tag} style="margin:0 0 16px;padding-left:24px;font-size:15px;line-height:24px;color:#334155">\n${itemsHtml}\n</${tag}>`,
        )
        break
      }
      case 'divider': {
        renderedBlocks.push(
          `<hr style="margin:24px 0;border:none;border-top:1px solid #e2e8f0" />`,
        )
        break
      }
      case 'callout': {
        const colors = {
          info: { bg: '#f0f9ff', border: '#0284c7', text: '#0369a1', label: 'Note' },
          warning: { bg: '#fffbeb', border: '#f59e0b', text: '#b45309', label: 'Important' },
          celebrate: { bg: '#f0fdf4', border: '#16a34a', text: '#15803d', label: 'Celebrate' },
        }[block.kind] || { bg: '#f8fafc', border: '#64748b', text: '#334155', label: 'Note' }
        const title = block.title ? escapeHtml(block.title) : colors.label
        const contentHtml = renderInlineToEmailHtml(block.content)
        renderedBlocks.push(
          `<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="margin:16px 0;background:${colors.bg};border-left:4px solid ${colors.border};border-radius:0 8px 8px 0"><tr><td style="padding:12px 16px;font-size:14px;line-height:22px;color:#0f172a"><div style="font-weight:700;font-size:12px;text-transform:uppercase;letter-spacing:0.05em;color:${colors.text};margin-bottom:4px">${title}</div><div style="white-space:pre-line">${contentHtml}</div></td></tr></table>`,
        )
        break
      }
      case 'youtube': {
        const thumbUrl = getYouTubeThumbnailUrl(block.videoId)
        renderedBlocks.push(
          `<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:440px;margin:16px 0;background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden"><tr><td><a href="${escapeHtml(block.url)}" target="_blank" rel="noopener noreferrer" style="text-decoration:none;display:block"><img src="${escapeHtml(thumbUrl)}" alt="Watch on YouTube" width="440" style="width:100%;max-width:440px;height:auto;display:block;border-bottom:1px solid #e2e8f0" /><div style="padding:10px 14px;font-size:14px;font-weight:600;color:#0b1f3a">▶ Watch on YouTube</div></a></td></tr></table>`,
        )
        break
      }
      case 'loom': {
        renderedBlocks.push(
          `<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:440px;margin:16px 0;background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px"><tr><td style="padding:12px 16px"><a href="${escapeHtml(block.url)}" target="_blank" rel="noopener noreferrer" style="text-decoration:none;font-size:14px;font-weight:600;color:#0284c7">▶ Watch video on Loom</a></td></tr></table>`,
        )
        break
      }
      case 'attachment': {
        renderedBlocks.push(
          `<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="margin:14px 0;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px"><tr><td style="padding:12px 16px"><div style="font-weight:600;font-size:14px;color:#0f172a;line-height:20px">📎 ${escapeHtml(block.data.name)}</div><div style="font-size:12px;color:#64748b;margin-top:2px">${escapeHtml(block.data.size)}</div></td><td align="right" style="padding:12px 16px"><a href="${escapeHtml(block.data.url)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:6px 14px;background:#0b1f3a;color:#ffffff;text-decoration:none;font-size:13px;font-weight:600;border-radius:6px">Download</a></td></tr></table>`,
        )
        break
      }
      case 'link-preview': {
        renderedBlocks.push(
          `<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="margin:14px 0;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;overflow:hidden"><tr><td style="padding:14px 16px"><a href="${escapeHtml(block.data.url)}" target="_blank" rel="noopener noreferrer" style="text-decoration:none;color:inherit;display:block">${block.data.domain ? `<div style="font-size:11px;font-weight:600;text-transform:uppercase;color:#64748b;margin-bottom:4px">${escapeHtml(block.data.domain)}</div>` : ''}<div style="font-weight:600;font-size:14px;color:#0b1f3a;margin-bottom:4px">${escapeHtml(block.data.title)}</div>${block.data.description ? `<div style="font-size:13px;color:#64748b;line-height:18px">${escapeHtml(block.data.description)}</div>` : ''}</a></td></tr></table>`,
        )
        break
      }
      case 'image': {
        renderedBlocks.push(
          `<img src="${escapeHtml(block.url)}" alt="${escapeHtml(block.alt)}" width="480" style="max-width:100%;height:auto;border-radius:8px;margin:12px 0;display:block" />`,
        )
        break
      }
    }
  }

  return renderedBlocks.join('\n')
}

// ---------------------------------------------------------------------------
// 8. Embedded Media Helpers & Extraction for Live Preview Fields
// ---------------------------------------------------------------------------

export interface EmbeddedMediaItem {
  type: 'youtube' | 'loom' | 'link-preview'
  url: string
  videoId?: string
  title: string
  description?: string
  thumbnail?: string
  badge: string
}

export function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\\/]/g, '\\$&')
}

export function extractEmbeddedMedia(content: string): EmbeddedMediaItem[] {
  if (!content) return []
  const blocks = parseRichContent(content)
  const items: EmbeddedMediaItem[] = []

  for (const block of blocks) {
    if (block.type === 'youtube') {
      items.push({
        type: 'youtube',
        url: block.url,
        videoId: block.videoId,
        title: 'YouTube Video',
        description: 'Watch video trailer on YouTube',
        thumbnail: getYouTubeThumbnailUrl(block.videoId),
        badge: 'YouTube',
      })
    } else if (block.type === 'loom') {
      items.push({
        type: 'loom',
        url: block.url,
        videoId: block.videoId,
        title: 'Loom Video',
        description: 'Watch video recording on Loom',
        thumbnail: '',
        badge: 'Loom',
      })
    } else if (block.type === 'link-preview') {
      items.push({
        type: 'link-preview',
        url: block.data.url,
        title: block.data.title || block.data.url,
        description: block.data.description,
        thumbnail: block.data.image,
        badge: block.data.domain || 'Link',
      })
    }
  }

  return items
}

export function removeEmbeddedItem(
  content: string,
  item: { type: 'youtube' | 'loom' | 'link-preview'; url: string; videoId?: string },
): string {
  if (!content) return ''
  const lines = content.replace(/\r\n/g, '\n').split('\n')
  const newLines: string[] = []
  let removed = false

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const trimmed = line.trim()

    if (!removed) {
      if (item.type === 'youtube') {
        const isEmbedDirective = new RegExp(
          `^\\[(?:embed:)?youtube\\]\\(${escapeRegex(item.url)}\\)$`,
          'i',
        ).test(trimmed)
        const isBareYt =
          (item.videoId && extractYouTubeId(trimmed) === item.videoId) ||
          trimmed === item.url
        if (isEmbedDirective || isBareYt) {
          removed = true
          continue
        }
      } else if (item.type === 'loom') {
        const isEmbedDirective = new RegExp(
          `^\\[(?:embed:)?loom\\]\\(${escapeRegex(item.url)}\\)$`,
          'i',
        ).test(trimmed)
        const isBareLoom =
          (item.videoId && extractLoomId(trimmed) === item.videoId) ||
          trimmed === item.url
        if (isEmbedDirective || isBareLoom) {
          removed = true
          continue
        }
      } else if (item.type === 'link-preview') {
        const isPreviewDirective =
          trimmed.startsWith('[link-preview:') &&
          trimmed.endsWith(`(${item.url})`)
        if (isPreviewDirective || trimmed === item.url) {
          removed = true
          continue
        }
      }
    }

    newLines.push(line)
  }

  return newLines.join('\n').replace(/\n{3,}/g, '\n\n').trim()
}


