import { NextRequest, NextResponse } from 'next/server'
import {
  isRestrictedOrPrivateUrl,
  extractYouTubeId,
  extractLoomId,
  getYouTubeThumbnailUrl,
  parseLinkPreviewFromHtml,
  type LinkPreviewData,
} from '@/lib/rich-content'

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}))
    const url = typeof body?.url === 'string' ? body.url.trim() : ''

    if (!url) {
      return NextResponse.json({ ok: false, error: 'A valid URL is required' }, { status: 400 })
    }

    // SSRF validation
    const ssrfCheck = isRestrictedOrPrivateUrl(url)
    if (ssrfCheck.restricted) {
      return NextResponse.json(
        { ok: false, error: ssrfCheck.reason || 'Restricted or invalid URL' },
        { status: 400 },
      )
    }

    // 1. YouTube instant resolution
    const ytId = extractYouTubeId(url)
    if (ytId) {
      const data: LinkPreviewData = {
        url,
        title: 'YouTube Video',
        description: 'Watch video on YouTube',
        image: getYouTubeThumbnailUrl(ytId),
        siteName: 'YouTube',
        favicon: 'https://www.youtube.com/s/desktop/favicon.ico',
        isVideo: true,
        videoId: ytId,
        type: 'video',
      }
      return NextResponse.json({ ok: true, data })
    }

    // 2. Loom instant resolution
    const loomId = extractLoomId(url)
    if (loomId) {
      const data: LinkPreviewData = {
        url,
        title: 'Loom Video',
        description: 'Watch video on Loom',
        image: 'https://cdn.loom.com/assets/favicon.ico',
        siteName: 'Loom',
        favicon: 'https://cdn.loom.com/assets/favicon.ico',
        isVideo: true,
        videoId: loomId,
        type: 'video',
      }
      return NextResponse.json({ ok: true, data })
    }

    // 3. Web URL Open Graph scraping with 4-second timeout
    let parsedUrl: URL
    try {
      parsedUrl = new URL(url)
    } catch {
      return NextResponse.json({ ok: false, error: 'Malformed URL' }, { status: 400 })
    }

    // Clean fallback if fetch fails or times out
    const hostname = parsedUrl.hostname.replace(/^www\./, '')
    const fallbackData: LinkPreviewData = {
      url,
      title: hostname,
      description: '',
      image: '',
      siteName: hostname,
      favicon: `${parsedUrl.origin}/favicon.ico`,
      isVideo: false,
      videoId: null,
      type: 'link',
    }

    try {
      const controller = new AbortController()
      const timeoutId = setTimeout(() => controller.abort(), 4000)

      const response = await fetch(url, {
        signal: controller.signal,
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; DoodlepadBot/1.0; +https://school.doodlepad.ai)',
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        },
        redirect: 'follow',
      })
      clearTimeout(timeoutId)

      // SSRF check on post-redirect URL
      if (response.url && response.url !== url) {
        const redirectCheck = isRestrictedOrPrivateUrl(response.url)
        if (redirectCheck.restricted) {
          return NextResponse.json(
            { ok: false, error: 'Redirect target is restricted' },
            { status: 400 },
          )
        }
      }

      const contentType = response.headers.get('content-type') || ''
      if (!contentType.includes('text/html') && !contentType.includes('application/xhtml+xml')) {
        return NextResponse.json({ ok: true, data: fallbackData })
      }

      // Read max 512KB to protect memory
      const htmlText = await response.text()
      const previewData = parseLinkPreviewFromHtml(htmlText.slice(0, 500000), url)

      return NextResponse.json({ ok: true, data: previewData })
    } catch {
      // Clean fallback so client never crashes
      return NextResponse.json({ ok: true, data: fallbackData })
    }
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : 'Internal error' },
      { status: 500 },
    )
  }
}
