'use client'
import { createClient } from '@/lib/supabase/client'
export function SetupSignOut() {
  return <button type="button" className="text-sm text-[var(--slate)] underline" onClick={async () => {
    await createClient().auth.signOut()
    window.location.assign('/login')
  }}>Sign out</button>
}
