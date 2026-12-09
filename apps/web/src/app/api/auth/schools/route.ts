import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getSchoolMembershipsForIdentity } from '@/lib/auth/school-memberships'

const MAX_EMAIL_LENGTH = 254

function normalizedEmail(value: unknown) {
  if (typeof value !== 'string') return null
  const email = value.trim().toLowerCase()
  if (!email || email.length > MAX_EMAIL_LENGTH || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return null
  }
  return email
}

async function findSchools(emailValue: unknown) {
  const email = normalizedEmail(emailValue)
  if (!email) {
    return NextResponse.json({ error: 'Enter a valid email address.' }, { status: 400 })
  }

  try {
    const schools = await getSchoolMembershipsForIdentity(createAdminClient(), { email })
    return NextResponse.json({ schools })
  } catch (error) {
    console.error('[api/auth/schools] Membership lookup failed', error)
    return NextResponse.json(
      { error: 'Your school memberships could not be loaded. Please try again.' },
      { status: 503 },
    )
  }
}

export async function GET(req: NextRequest) {
  return findSchools(req.nextUrl.searchParams.get('email'))
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null)
  return findSchools((body as { email?: unknown } | null)?.email)
}
