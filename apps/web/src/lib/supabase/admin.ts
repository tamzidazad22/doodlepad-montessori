import { createClient as createSupabaseClient } from '@supabase/supabase-js'
import { PostgresClient } from '../db-query-builder.ts'
import {
  createAuthUser,
  deleteAuthUser,
  getAuthUserById,
  listAuthUsers,
  updateAuthUser,
  upsertAuthUserMirror,
  type MirrorAuthUserInput,
} from '../auth/session.ts'
import { createStorageAdapter } from './storage.ts'

export type SupabaseClient = any

function authError(error: unknown) {
  const value = error as { message?: string; code?: string }
  return { message: value?.message || 'Authentication operation failed.', code: value?.code || 'AUTH_ERROR' }
}

/**
 * Ensure an account exists in the database's auth.users under the same id (see
 * upsertAuthUserMirror). Call it before writing rows that reference auth.users(id).
 */
async function syncUserToDatabase(input: MirrorAuthUserInput) {
  try {
    return { data: { user: await upsertAuthUserMirror(input) }, error: null }
  } catch (error) {
    return { data: { user: null }, error: authError(error) }
  }
}

function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  if (!url || !key) return null
  return createSupabaseClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
}

async function listAllSupabaseUsers(supabase: ReturnType<typeof createSupabaseClient>) {
  const allUsers: any[] = []
  let page = 1
  const perPage = 1000
  while (true) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage })
    if (error) throw error
    if (!data.users?.length) break
    allUsers.push(...data.users)
    if (data.users.length < perPage) break
    page++
  }
  return allUsers
}

// Service-role client bypasses RLS. Callers must retain explicit school_id filters.
export function createAdminClient(): SupabaseClient {
  const client = new PostgresClient({ role: 'service_role', userId: null }) as any
  client.storage = createStorageAdapter()

  const supabase = getSupabaseAdmin()

  if (supabase) {
    client.auth = {
      admin: {
        async listUsers(options: { page?: number; perPage?: number } = {}) {
          try {
            if (!options.page && !options.perPage) {
              return { data: { users: await listAllSupabaseUsers(supabase) }, error: null }
            }
            const { data, error } = await supabase.auth.admin.listUsers({
              page: options.page ?? 1,
              perPage: options.perPage ?? 50,
            })
            if (error) return { data: { users: [] }, error: authError(error) }
            return { data: { users: data.users }, error: null }
          } catch (error) {
            return { data: { users: [] }, error: authError(error) }
          }
        },
        async getUserById(id: string) {
          try {
            const { data, error } = await supabase.auth.admin.getUserById(id)
            if (error) return { data: { user: null }, error: authError(error) }
            return { data: { user: data.user }, error: null }
          } catch (error) {
            return { data: { user: null }, error: authError(error) }
          }
        },
        async createUser(attributes: Parameters<typeof createAuthUser>[0]) {
          try {
            const { data, error } = await supabase.auth.admin.createUser({
              email: attributes.email,
              password: attributes.password,
              email_confirm: attributes.email_confirm,
              app_metadata: attributes.app_metadata,
              user_metadata: attributes.user_metadata,
            })
            if (error) return { data: { user: null }, error: authError(error) }
            return { data: { user: data.user }, error: null }
          } catch (error) {
            return { data: { user: null }, error: authError(error) }
          }
        },
        async updateUserById(id: string, attributes: Parameters<typeof updateAuthUser>[1]) {
          try {
            const { data, error } = await supabase.auth.admin.updateUserById(id, {
              email: attributes.email,
              password: attributes.password,
              email_confirm: attributes.email_confirm,
              app_metadata: attributes.app_metadata,
              user_metadata: attributes.user_metadata,
            })
            if (error) return { data: { user: null }, error: authError(error) }
            return { data: { user: data.user }, error: null }
          } catch (error) {
            return { data: { user: null }, error: authError(error) }
          }
        },
        async deleteUser(id: string) {
          try {
            const { error } = await supabase.auth.admin.deleteUser(id)
            if (error) return { data: { user: null }, error: authError(error) }
            return { data: { user: null }, error: null }
          } catch (error) {
            return { data: { user: null }, error: authError(error) }
          }
        },
        syncUserToDatabase,
      },
    }
  } else {
    client.auth = {
      admin: {
        async listUsers(options: { page?: number; perPage?: number } = {}) {
          try {
            // Like the Supabase branch: no paging options means every user. Callers look accounts
            // up by email in this list, so stopping at the first page misses existing users.
            if (!options.page && !options.perPage) {
              const users: Awaited<ReturnType<typeof listAuthUsers>> = []
              for (let page = 1; ; page++) {
                const batch = await listAuthUsers(page, 1000)
                users.push(...batch)
                if (batch.length < 1000) break
              }
              return { data: { users }, error: null }
            }
            return { data: { users: await listAuthUsers(options.page, options.perPage) }, error: null }
          } catch (error) {
            return { data: { users: [] }, error: authError(error) }
          }
        },
        async getUserById(id: string) {
          try {
            const user = await getAuthUserById(id)
            return user ? { data: { user }, error: null } : { data: { user: null }, error: { message: 'User not found.', code: 'user_not_found' } }
          } catch (error) {
            return { data: { user: null }, error: authError(error) }
          }
        },
        async createUser(attributes: Parameters<typeof createAuthUser>[0]) {
          try {
            return { data: { user: await createAuthUser(attributes) }, error: null }
          } catch (error) {
            return { data: { user: null }, error: authError(error) }
          }
        },
        async updateUserById(id: string, attributes: Parameters<typeof updateAuthUser>[1]) {
          try {
            const user = await updateAuthUser(id, attributes)
            return user ? { data: { user }, error: null } : { data: { user: null }, error: { message: 'User not found.', code: 'user_not_found' } }
          } catch (error) {
            return { data: { user: null }, error: authError(error) }
          }
        },
        async deleteUser(id: string) {
          try {
            await deleteAuthUser(id)
            return { data: { user: null }, error: null }
          } catch (error) {
            return { data: { user: null }, error: authError(error) }
          }
        },
        // Users are written straight to the database here; this only confirms the row.
        syncUserToDatabase,
      },
    }
  }

  return client as SupabaseClient
}

// Only these emails can access the admin panel
export { ADMIN_EMAILS } from '@/lib/auth/constants'
