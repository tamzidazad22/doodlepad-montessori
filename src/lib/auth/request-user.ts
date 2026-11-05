import 'server-only'
import { cache } from 'react'
import { createClient } from '@/lib/supabase/server'

/**
 * The signed-in user for the current request, validated once and memoized with
 * React cache(). Server components (layout + page) share a single
 * supabase.auth.getUser() round-trip per request instead of each making their own.
 */
export const getRequestUser = cache(async () => {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  return user
})
