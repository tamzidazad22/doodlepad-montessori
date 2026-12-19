'use client'

type QueryError = { message: string; code?: string; details?: string; hint?: string }
type User = {
  id: string
  email?: string
  app_metadata?: Record<string, unknown>
  user_metadata?: Record<string, unknown>
  [key: string]: unknown
}
type Session = { user: User }
type AuthResult = { data: { user: User | null; session?: Session | null }; error: QueryError | null }
type QueryResult<T = unknown> = { data: T | null; error: QueryError | null; count: number | null }

type Filter = {
  method: 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte' | 'like' | 'ilike' | 'is' | 'in' | 'contains' | 'overlaps' | 'not' | 'or'
  column?: string
  operator?: string
  value: unknown
}

type QueryPayload = {
  table: string
  action: 'select' | 'insert' | 'update' | 'delete' | 'upsert'
  columns?: string
  selectOptions?: { count?: 'exact' | 'planned' | 'estimated'; head?: boolean }
  values?: unknown
  upsertOptions?: { onConflict?: string; ignoreDuplicates?: boolean }
  filters: Filter[]
  order: Array<{ column: string; ascending?: boolean; nullsFirst?: boolean }>
  limit?: number
  range?: { from: number; to: number }
  resultMode?: 'single' | 'maybeSingle'
}

function errorFrom(value: unknown, fallback: string): QueryError {
  if (value && typeof value === 'object' && 'message' in value && typeof value.message === 'string') {
    return value as QueryError
  }
  return { message: fallback }
}

async function jsonRequest(url: string, init?: RequestInit) {
  try {
    const response = await fetch(url, {
      credentials: 'same-origin',
      cache: 'no-store',
      ...init,
      headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    })
    const body = await response.json().catch(() => ({}))
    if (!response.ok) {
      return { body, error: errorFrom(body?.error, 'The request could not be completed.') }
    }
    return { body, error: null }
  } catch (error) {
    return { body: {}, error: errorFrom(error, 'The server could not be reached.') }
  }
}

class BrowserQueryBuilder<T = unknown> implements PromiseLike<QueryResult<T>> {
  private payload: QueryPayload

  constructor(table: string) {
    this.payload = { table, action: 'select', filters: [], order: [] }
  }

  select(columns = '*', options?: QueryPayload['selectOptions']) {
    this.payload.columns = columns
    this.payload.selectOptions = options
    return this
  }
  insert(values: unknown | unknown[]) { this.payload.action = 'insert'; this.payload.values = values; return this }
  update(values: unknown) { this.payload.action = 'update'; this.payload.values = values; return this }
  delete() { this.payload.action = 'delete'; return this }
  upsert(values: unknown | unknown[], options?: QueryPayload['upsertOptions']) {
    this.payload.action = 'upsert'; this.payload.values = values; this.payload.upsertOptions = options; return this
  }
  private addFilter(filter: Filter) { this.payload.filters.push(filter); return this }
  eq(column: string, value: unknown) { return this.addFilter({ method: 'eq', column, value }) }
  neq(column: string, value: unknown) { return this.addFilter({ method: 'neq', column, value }) }
  gt(column: string, value: unknown) { return this.addFilter({ method: 'gt', column, value }) }
  gte(column: string, value: unknown) { return this.addFilter({ method: 'gte', column, value }) }
  lt(column: string, value: unknown) { return this.addFilter({ method: 'lt', column, value }) }
  lte(column: string, value: unknown) { return this.addFilter({ method: 'lte', column, value }) }
  like(column: string, value: unknown) { return this.addFilter({ method: 'like', column, value }) }
  ilike(column: string, value: unknown) { return this.addFilter({ method: 'ilike', column, value }) }
  is(column: string, value: unknown) { return this.addFilter({ method: 'is', column, value }) }
  in(column: string, value: unknown[]) { return this.addFilter({ method: 'in', column, value }) }
  contains(column: string, value: unknown) { return this.addFilter({ method: 'contains', column, value }) }
  overlaps(column: string, value: unknown) { return this.addFilter({ method: 'overlaps', column, value }) }
  not(column: string, operator: string, value: unknown) { return this.addFilter({ method: 'not', column, operator, value }) }
  or(value: string) { return this.addFilter({ method: 'or', value }) }
  order(column: string, options?: { ascending?: boolean; nullsFirst?: boolean }) {
    this.payload.order.push({ column, ...options }); return this
  }
  limit(count: number) { this.payload.limit = count; return this }
  range(from: number, to: number) { this.payload.range = { from, to }; return this }
  single() { this.payload.resultMode = 'single'; return this }
  maybeSingle() { this.payload.resultMode = 'maybeSingle'; return this }

  private async execute(): Promise<QueryResult<T>> {
    const { body, error } = await jsonRequest('/api/db/query', { method: 'POST', body: JSON.stringify(this.payload) })
    if (error) return { data: null, error, count: null }
    return {
      data: (body?.data ?? null) as T | null,
      error: body?.error ? errorFrom(body.error, 'The query failed.') : null,
      count: typeof body?.count === 'number' ? body.count : null,
    }
  }

  then<TResult1 = QueryResult<T>, TResult2 = never>(
    onfulfilled?: ((value: QueryResult<T>) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): PromiseLike<TResult1 | TResult2> {
    return this.execute().then(onfulfilled, onrejected)
  }
}

function normalizeAuth(body: Record<string, unknown>): AuthResult {
  const nested = body.data && typeof body.data === 'object' ? body.data as Record<string, unknown> : body
  const user = nested.user && typeof nested.user === 'object' ? nested.user as User : null
  return { data: { user, session: user ? { user } : null }, error: null }
}

export function createClient() {
  const listeners = new Set<(event: string, session: Session | null) => void>()
  const getUser = async (): Promise<AuthResult> => {
    const { body, error } = await jsonRequest('/api/auth/login', { method: 'GET' })
    return error ? { data: { user: null, session: null }, error } : normalizeAuth(body)
  }

  return {
    from<T = unknown>(table: string) { return new BrowserQueryBuilder<T>(table) },
    auth: {
      async signInWithPassword(credentials: { email: string; password: string }): Promise<AuthResult> {
        const { body, error } = await jsonRequest('/api/auth/login', { method: 'POST', body: JSON.stringify(credentials) })
        if (error) return { data: { user: null, session: null }, error }
        const result = normalizeAuth(body)
        for (const listener of listeners) listener('SIGNED_IN', result.data.session ?? null)
        return result
      },
      async signOut(_options?: { scope?: 'global' | 'local' | 'others' }) {
        void _options
        const { error } = await jsonRequest('/api/auth/logout', { method: 'POST', body: '{}' })
        if (!error) for (const listener of listeners) listener('SIGNED_OUT', null)
        return { error }
      },
      getUser,
      async getSession() {
        const result = await getUser()
        return { data: { session: result.data.session ?? null }, error: result.error }
      },
      async refreshSession() {
        const result = await getUser()
        return { data: { session: result.data.session ?? null, user: result.data.user }, error: result.error }
      },
      async updateUser(attributes: { email?: string; password?: string }) {
        const { body, error } = await jsonRequest('/api/auth/user', { method: 'PATCH', body: JSON.stringify(attributes) })
        return error ? { data: { user: null }, error } : normalizeAuth(body)
      },
      async resetPasswordForEmail(email: string, options?: { redirectTo?: string }) {
        const { error } = await jsonRequest('/api/auth/password-reset', {
          method: 'POST', body: JSON.stringify({ email, redirectTo: options?.redirectTo }),
        })
        return { data: {}, error }
      },
      async exchangeCodeForSession(code: string) {
        const { body, error } = await jsonRequest('/api/auth/exchange', { method: 'POST', body: JSON.stringify({ code }) })
        return error ? { data: { user: null, session: null }, error } : normalizeAuth(body)
      },
      onAuthStateChange(callback: (event: string, session: Session | null) => void) {
        listeners.add(callback)
        void getUser().then((result) => callback('INITIAL_SESSION', result.data.session ?? null))
        return { data: { subscription: { unsubscribe: () => listeners.delete(callback) } } }
      },
    },
  }
}
