import { cookies } from 'next/headers'
import { PostgresClient } from '../db-query-builder'
import {
  SESSION_COOKIE,
  getAuthUserById,
  sessionCookieOptions,
  verifySessionToken,
} from '../auth/session'
import { createStorageAdapter } from './storage'

export async function createClient() {
  const cookieStore = await cookies()
  const ticket = cookieStore.get(SESSION_COOKIE)?.value

  const session = verifySessionToken(ticket)

  async function currentUser() {
    return session ? getAuthUserById(session.sub) : null
  }

  const client = new PostgresClient({
    role: session ? 'authenticated' : 'anon',
    userId: session?.sub ?? null,
  }) as any

  client.storage = createStorageAdapter()

  client.auth = {
    async getUser() {
      try {
        return { data: { user: await currentUser() }, error: null }
      } catch (error) {
        return { data: { user: null }, error }
      }
    },
    async getSession() {
      try {
        const user = await currentUser()
        return {
          data: {
            session: session && user
              ? { access_token: ticket, expires_at: session.exp, user }
              : null,
          },
          error: null,
        }
      } catch (error) {
        return { data: { session: null }, error }
      }
    },
    async refreshSession() {
      return this.getSession()
    },
    async signOut() {
      try {
        cookieStore.set(SESSION_COOKIE, '', sessionCookieOptions(0))
      } catch {}
      return { error: null }
    },
    async exchangeCodeForSession() {
      return {
        data: { session: null, user: null },
        error: new Error('Legacy Supabase auth codes are no longer accepted.'),
      }
    },
  }

  return client
}
