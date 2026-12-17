import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { extractGoogleDriveFileId, detectTemplateType } from '@/lib/template-doctor'

export async function GET(request: NextRequest) {
  const urlParam = request.nextUrl.searchParams.get('url')
  if (!urlParam) {
    return NextResponse.json({ error: 'Missing url query parameter.' }, { status: 400 })
  }

  const rawUrl = urlParam.trim()
  const templateType = detectTemplateType(rawUrl)
  const fileId = extractGoogleDriveFileId(rawUrl)

  let exportUrl: string

  if (fileId && (templateType === 'google_slides' || rawUrl.includes('/presentation/d/'))) {
    exportUrl = `https://docs.google.com/presentation/d/${fileId}/export/pdf`
  } else if (fileId && (templateType === 'google_docs' || rawUrl.includes('/document/d/'))) {
    exportUrl = `https://docs.google.com/document/d/${fileId}/export?format=pdf`
  } else if (fileId && (templateType === 'google_sheets' || rawUrl.includes('/spreadsheets/d/'))) {
    exportUrl = `https://docs.google.com/spreadsheets/d/${fileId}/export?format=pdf`
  } else if (fileId && (templateType === 'google_drawings' || rawUrl.includes('/drawings/d/'))) {
    exportUrl = `https://docs.google.com/drawings/d/${fileId}/export/pdf`
  } else if (templateType === 'pdf' || /\.pdf(\b|\?|$)/i.test(rawUrl)) {
    exportUrl = rawUrl
  } else if (fileId) {
    // Default fallback for unrecognized Google Drive files with an ID: try docs export
    exportUrl = `https://docs.google.com/document/d/${fileId}/export?format=pdf`
  } else {
    return NextResponse.json(
      { error: 'Unsupported URL type for PDF conversion.' },
      { status: 400 },
    )
  }

  const headers: Record<string, string> = {
    'User-Agent': 'Doodlepad-Converter/1.0',
  }

  // Attempt Google OAuth Bearer Token if user has connected Google account
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (user) {
      const { data: integration } = await supabase
        .from('user_google_integrations')
        .select('access_token, refresh_token, expiry_date')
        .eq('user_id', user.id)
        .maybeSingle()

      if (integration?.access_token) {
        let accessToken = integration.access_token
        const clientId = process.env.GOOGLE_CLIENT_ID
        const clientSecret = process.env.GOOGLE_CLIENT_SECRET

        // If token expires in less than 60s and refresh token exists, refresh it
        if (
          clientId &&
          clientSecret &&
          integration.expiry_date &&
          integration.expiry_date < Date.now() + 60000 &&
          integration.refresh_token
        ) {
          try {
            const refreshRes = await fetch('https://oauth2.googleapis.com/token', {
              method: 'POST',
              headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
              body: new URLSearchParams({
                client_id: clientId,
                client_secret: clientSecret,
                refresh_token: integration.refresh_token,
                grant_type: 'refresh_token',
              }),
            })
            const refreshed = await refreshRes.json()
            if (refreshed.access_token) {
              accessToken = refreshed.access_token
              await supabase
                .from('user_google_integrations')
                .update({
                  access_token: accessToken,
                  expiry_date: refreshed.expires_in
                    ? Date.now() + refreshed.expires_in * 1000
                    : null,
                  updated_at: new Date().toISOString(),
                })
                .eq('user_id', user.id)
            }
          } catch {
            // Keep using existing accessToken if refresh failed
          }
        }

        headers['Authorization'] = `Bearer ${accessToken}`
      }
    }
  } catch {
    // If Supabase or auth fails, proceed with unauthenticated fetch for public files
  }

  try {
    const response = await fetch(exportUrl, {
      headers,
      redirect: 'follow',
    })

    if (response.status === 401 || response.status === 403) {
      return NextResponse.json(
        {
          error:
            'Google file is private. Please ensure the link is set to "Anyone with the link can view" in Google Drive share settings.',
        },
        { status: 403 },
      )
    }

    if (!response.ok) {
      return NextResponse.json(
        { error: `Failed to fetch file from source (status ${response.status}).` },
        { status: response.status >= 500 ? 502 : response.status },
      )
    }

    // Inspect content type and binary stream
    const contentType = response.headers.get('content-type') || ''
    const arrayBuffer = await response.arrayBuffer()
    const bytes = new Uint8Array(arrayBuffer)

    // Check for PDF magic bytes: %PDF (0x25, 0x50, 0x44, 0x46)
    const isPdfMagic =
      bytes.length >= 4 &&
      bytes[0] === 0x25 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x44 &&
      bytes[3] === 0x46

    const isPdfContentType = contentType.toLowerCase().includes('application/pdf')

    // If it's HTML (Google sign-in redirect or error page) or not a PDF
    if (!isPdfMagic && !isPdfContentType) {
      const textPreview = new TextDecoder().decode(bytes.slice(0, 500)).toLowerCase()
      if (
        textPreview.includes('<!doctype html') ||
        textPreview.includes('<html') ||
        textPreview.includes('accounts.google.com') ||
        textPreview.includes('sign in')
      ) {
        return NextResponse.json(
          {
            error:
              'Google file is private. Please ensure the link is set to "Anyone with the link can view" in Google Drive share settings.',
          },
          { status: 403 },
        )
      }

      return NextResponse.json(
        { error: 'Source did not return a valid PDF document.' },
        { status: 422 },
      )
    }

    return new Response(arrayBuffer, {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': 'inline; filename="document.pdf"',
        'Cache-Control': 'public, max-age=3600, s-maxage=3600',
      },
    })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown error during conversion'
    return NextResponse.json(
      { error: 'Error converting document to PDF.', details: message },
      { status: 502 },
    )
  }
}
