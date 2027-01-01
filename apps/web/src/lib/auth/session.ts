import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import type { User } from '@supabase/supabase-js'
import { query } from '../db.ts'

export const SESSION_COOKIE = 'doodlepad_session'
export const ADMIN_SESSION_COOKIE = 'dp_admin_token'
export const SESSION_MAX_AGE = 60 * 60 * 24 * 7

type SessionPayload = {
  v: 1
  sub: string
  email: string | null
  role: string | null
  schoolId: string | null
  iat: number
  exp: number
  nonce: string
}

type AuthUserRow = {
  id: string
  email: string | null
  email_confirmed_at: string | Date | null
  created_at: string | Date
  updated_at: string | Date | null
  last_sign_in_at: string | Date | null
  raw_app_meta_data: Record<string, unknown> | null
  raw_user_meta_data: Record<string, unknown> | null
}

function secret(): string {
  const configured = process.env.SESSION_SECRET || process.env.ADMIN_SECRET_TOKEN || process.env.INVITE_TOKEN_SECRET
  if (configured) return configured
  if (process.env.NODE_ENV === 'production') throw new Error('SESSION_SECRET or ADMIN_SECRET_TOKEN is required in production.')
  return 'doodlepad-local-session-secret-change-me'
}

function signature(encodedPayload: string): string {
  return createHmac('sha256', secret()).update(encodedPayload).digest('base64url')
}

function roleFrom(user: any): string | null {
  // Only server-controlled app_metadata; user_metadata is user-editable and never a trusted role.
  const role = user.app_metadata?.active_role ?? user.app_metadata?.role
  return typeof role === 'string' ? role : null
}

function schoolFrom(user: any): string | null {
  const schoolId = user.app_metadata?.school_id ?? user.school_id ?? user.schoolId
  return typeof schoolId === 'string' ? schoolId : null
}

export function signSessionToken(user: any, maxAge = SESSION_MAX_AGE): string {
  const now = Math.floor(Date.now() / 1000)
  const payload: SessionPayload = {
    v: 1,
    sub: user.id ?? user.sub,
    email: user.email ?? null,
    role: roleFrom(user),
    schoolId: schoolFrom(user),
    iat: now,
    exp: now + maxAge,
    nonce: randomBytes(12).toString('base64url'),
  }
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url')
  return `${encoded}.${signature(encoded)}`
}

export function verifySessionToken(token?: string | null): SessionPayload | null {
  if (!token) return null
  const [encoded, suppliedSignature, extra] = token.split('.')
  if (!encoded || !suppliedSignature || extra) return null
  const expectedBuffer = Buffer.from(signature(encoded))
  const suppliedBuffer = Buffer.from(suppliedSignature)
  if (suppliedBuffer.length !== expectedBuffer.length || !timingSafeEqual(suppliedBuffer, expectedBuffer)) return null
  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload
    if (payload.v !== 1 || !payload.sub || !payload.exp || payload.exp <= Math.floor(Date.now() / 1000)) return null
    return payload
  } catch {
    return null
  }
}

export function sessionClaims(token?: string | null) {
  const payload = verifySessionToken(token)
  return payload ? { userId: payload.sub, role: payload.role, schoolId: payload.schoolId } : null
}

function iso(value: string | Date | null | undefined): string | undefined {
  if (!value) return undefined
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString()
}

export function rowToUser(row: AuthUserRow): User {
  const appMetadata = row.raw_app_meta_data ?? {}
  const userMetadata = row.raw_user_meta_data ?? {}
  return {
    id: row.id,
    aud: 'authenticated',
    role: 'authenticated',
    email: row.email ?? undefined,
    email_confirmed_at: iso(row.email_confirmed_at),
    confirmed_at: iso(row.email_confirmed_at),
    last_sign_in_at: iso(row.last_sign_in_at),
    created_at: iso(row.created_at)!,
    updated_at: iso(row.updated_at),
    app_metadata: appMetadata,
    user_metadata: userMetadata,
    identities: [],
  } as User
}

const USER_COLUMNS = `
  id, email, email_confirmed_at, created_at, updated_at, last_sign_in_at,
  raw_app_meta_data, raw_user_meta_data
`

export async function getAuthUserById(id: string): Promise<User | null> {
  const result = await query<AuthUserRow>(`SELECT ${USER_COLUMNS} FROM auth.users WHERE id = $1 LIMIT 1`, [id])
  return result.rows[0] ? rowToUser(result.rows[0]) : null
}

export async function getAuthUserByEmail(email: string): Promise<User | null> {
  const result = await query<AuthUserRow>(`SELECT ${USER_COLUMNS} FROM auth.users WHERE lower(email) = lower($1) LIMIT 1`, [email.trim()])
  return result.rows[0] ? rowToUser(result.rows[0]) : null
}

export async function userFromSessionToken(token?: string | null): Promise<User | null> {
  const payload = verifySessionToken(token)
  return payload ? getAuthUserById(payload.sub) : null
}

export async function authenticatePassword(email: string, password: string): Promise<User | null> {
  const result = await query<AuthUserRow>(
    `UPDATE auth.users
       SET last_sign_in_at = now(), updated_at = now()
     WHERE lower(email) = lower($1)
       AND encrypted_password IS NOT NULL
       AND encrypted_password = crypt($2, encrypted_password)
     RETURNING ${USER_COLUMNS}`,
    [email.trim(), password],
  )
  return result.rows[0] ? rowToUser(result.rows[0]) : null
}

export function createSession(user: User, maxAge = SESSION_MAX_AGE) {
  const accessToken = signSessionToken(user, maxAge)
  return {
    access_token: accessToken,
    refresh_token: accessToken,
    expires_in: maxAge,
    expires_at: Math.floor(Date.now() / 1000) + maxAge,
    token_type: 'bearer',
    user,
  }
}

export function sessionCookieOptions(maxAge = SESSION_MAX_AGE) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    path: '/',
    maxAge,
    priority: 'high' as const,
  }
}

export async function listAuthUsers(page = 1, perPage = 50): Promise<User[]> {
  const safePage = Math.max(1, Math.trunc(page))
  const safePerPage = Math.min(1000, Math.max(1, Math.trunc(perPage)))
  const result = await query<AuthUserRow>(
    `SELECT ${USER_COLUMNS} FROM auth.users ORDER BY created_at ASC LIMIT $1 OFFSET $2`,
    [safePerPage, (safePage - 1) * safePerPage],
  )
  return result.rows.map(rowToUser)
}

export type CreateAuthUserInput = {
  email: string
  password?: string
  email_confirm?: boolean
  app_metadata?: Record<string, unknown>
  user_metadata?: Record<string, unknown>
}

export async function createAuthUser(input: CreateAuthUserInput): Promise<User> {
  const result = await query<AuthUserRow>(
    `INSERT INTO auth.users (
       email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data
     ) VALUES (
       lower($1), CASE WHEN $2::text IS NULL THEN NULL ELSE crypt($2, gen_salt('bf')) END,
       CASE WHEN $3 THEN now() ELSE NULL END, $4::jsonb, $5::jsonb
     ) RETURNING ${USER_COLUMNS}`,
    [input.email.trim(), input.password ?? null, Boolean(input.email_confirm), JSON.stringify(input.app_metadata ?? {}), JSON.stringify(input.user_metadata ?? {})],
  )
  return rowToUser(result.rows[0])
}

export type UpdateAuthUserInput = {
  email?: string
  password?: string
  email_confirm?: boolean
  app_metadata?: Record<string, unknown>
  user_metadata?: Record<string, unknown>
}

export async function updateAuthUser(id: string, input: UpdateAuthUserInput): Promise<User | null> {
  const assignments: string[] = []
  const values: unknown[] = []
  const set = (sql: string, value: unknown) => {
    values.push(value)
    assignments.push(sql.replace('?', `$${values.length}`))
  }
  if (input.email !== undefined) set('email = lower(?)', input.email.trim())
  if (input.password !== undefined) set("encrypted_password = crypt(?, gen_salt('bf'))", input.password)
  if (input.email_confirm) assignments.push('email_confirmed_at = COALESCE(email_confirmed_at, now())')
  if (input.app_metadata !== undefined) set('raw_app_meta_data = ?::jsonb', JSON.stringify(input.app_metadata))
  if (input.user_metadata !== undefined) set('raw_user_meta_data = ?::jsonb', JSON.stringify(input.user_metadata))
  if (!assignments.length) return getAuthUserById(id)
  values.push(id)
  const result = await query<AuthUserRow>(
    `UPDATE auth.users SET ${assignments.join(', ')}, updated_at = now() WHERE id = $${values.length} RETURNING ${USER_COLUMNS}`,
    values,
  )
  return result.rows[0] ? rowToUser(result.rows[0]) : null
}

export async function deleteAuthUser(id: string): Promise<boolean> {
  const result = await query('DELETE FROM auth.users WHERE id = $1', [id])
  return Boolean(result.rowCount)
}

export type MirrorAuthUserInput = {
  id: string
  email: string
  password?: string
  email_confirm?: boolean
  app_metadata?: Record<string, unknown>
  user_metadata?: Record<string, unknown>
}

export class AuthUserEmailConflictError extends Error {
  code = 'email_conflict' as const
  constructor(email: string) {
    super(`The school database already has a different account for ${email}.`)
  }
}

/**
 * Make sure the database's auth.users has this account under the same id. Accounts created in
 * Supabase Auth are otherwise missing from the database, so rows that reference auth.users(id)
 * (schools.operator_id, school_operators.user_id) fail their foreign key and the operator cannot
 * sign in. Existing rows are updated in place; a password is only replaced when one is given.
 */
export async function upsertAuthUserMirror(input: MirrorAuthUserInput): Promise<User> {
  const email = input.email.trim()
  const clash = await query<{ id: string }>(
    'SELECT id FROM auth.users WHERE lower(email) = lower($1) AND id <> $2 LIMIT 1',
    [email, input.id],
  )
  if (clash.rows[0]) throw new AuthUserEmailConflictError(email.toLowerCase())
  const result = await query<AuthUserRow>(
    `INSERT INTO auth.users (
       id, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data
     ) VALUES (
       $1, lower($2), CASE WHEN $3::text IS NULL THEN NULL ELSE crypt($3, gen_salt('bf')) END,
       CASE WHEN $4 THEN now() ELSE NULL END, $5::jsonb, $6::jsonb
     )
     ON CONFLICT (id) DO UPDATE SET
       email = EXCLUDED.email,
       encrypted_password = COALESCE(EXCLUDED.encrypted_password, auth.users.encrypted_password),
       email_confirmed_at = COALESCE(auth.users.email_confirmed_at, EXCLUDED.email_confirmed_at),
       raw_app_meta_data = EXCLUDED.raw_app_meta_data,
       raw_user_meta_data = EXCLUDED.raw_user_meta_data,
       updated_at = now()
     RETURNING ${USER_COLUMNS}`,
    [
      input.id,
      email,
      input.password ?? null,
      Boolean(input.email_confirm),
      JSON.stringify(input.app_metadata ?? {}),
      JSON.stringify(input.user_metadata ?? {}),
    ],
  )
  return rowToUser(result.rows[0])
}
