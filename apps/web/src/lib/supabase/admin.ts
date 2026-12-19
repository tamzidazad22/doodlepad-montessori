import { PostgresClient } from '../db-query-builder.ts'
import {
  createAuthUser,
  deleteAuthUser,
  getAuthUserById,
  listAuthUsers,
  updateAuthUser,
} from '../auth/session.ts'
import { createStorageAdapter } from './storage.ts'

export type SupabaseClient = any

function authError(error: unknown) {
  const value = error as { message?: string; code?: string }
  return { message: value?.message || 'Authentication operation failed.', code: value?.code || 'AUTH_ERROR' }
}

// Service-role client bypasses RLS. Callers must retain explicit school_id filters.
export function createAdminClient(): SupabaseClient {
  const client = new PostgresClient({ role: 'service_role', userId: null }) as any
  client.storage = createStorageAdapter()
  client.auth = {
    admin: {
      async listUsers(options: { page?: number; perPage?: number } = {}) {
        try {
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
    },
  }
  return client as SupabaseClient
}

// Only these emails can access the admin panel
export const ADMIN_EMAILS = ['tamzidazad1@gmail.com', 'tazad22@gmail.com']
