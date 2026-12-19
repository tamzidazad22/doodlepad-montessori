import { Pool, type PoolClient, type PoolConfig, type QueryResult, type QueryResultRow } from 'pg'

export type DatabaseRole = 'anon' | 'authenticated' | 'service_role'

export type DatabaseContext = {
  role?: DatabaseRole
  userId?: string | null
}

const GLOBAL_POOL_KEY = '__doodlepadCloudSqlPool'

type PoolGlobal = typeof globalThis & {
  [GLOBAL_POOL_KEY]?: ServerlessPool
}

function databaseConfig(): PoolConfig {
  const connectionString = process.env.DATABASE_URL?.trim()
  if (!connectionString) throw new Error('DATABASE_URL is required.')

  const sslMode = process.env.DATABASE_SSL?.trim().toLowerCase()
  const isLocal = connectionString.includes('localhost') || connectionString.includes('127.0.0.1')
  const ssl = sslMode === 'true' || sslMode === 'require' || (!process.env.DATABASE_SSL && !isLocal)
    ? { rejectUnauthorized: process.env.DATABASE_SSL_REJECT_UNAUTHORIZED === 'true' }
    : undefined

  return {
    connectionString,
    ssl,
    max: Number(process.env.DATABASE_POOL_MAX || 5),
    idleTimeoutMillis: Number(process.env.DATABASE_POOL_IDLE_MS || 30_000),
    connectionTimeoutMillis: Number(process.env.DATABASE_CONNECT_TIMEOUT_MS || 10_000),
    allowExitOnIdle: true,
    application_name: 'doodlepad-campus-web',
  }
}

/**
 * A small Cloud SQL-safe pool. Keeping the singleton on globalThis avoids opening a
 * fresh connection set for every Next.js hot reload or module evaluation.
 */
export class ServerlessPool extends Pool {
  constructor(config: PoolConfig = databaseConfig()) {
    super(config)
    this.on('error', (error) => {
      console.error('[database] idle client error', error instanceof Error ? error.message : error)
    })
  }
}

export function getPool(): ServerlessPool {
  const poolGlobal = globalThis as PoolGlobal
  if (!poolGlobal[GLOBAL_POOL_KEY]) poolGlobal[GLOBAL_POOL_KEY] = new ServerlessPool()
  return poolGlobal[GLOBAL_POOL_KEY]
}

export async function query<Row extends QueryResultRow = QueryResultRow>(
  text: string,
  values: readonly unknown[] = [],
): Promise<QueryResult<Row>> {
  return getPool().query<Row>(text, [...values])
}

/** Execute one operation with transaction-local role and Supabase-compatible claims. */
export async function withDatabaseContext<T>(
  context: DatabaseContext,
  operation: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const role = context.role ?? 'anon'
  const client = await getPool().connect()
  try {
    await client.query('BEGIN')
    // Role is deliberately selected from a closed union and never accepts user input.
    await client.query(`SET LOCAL ROLE ${role}`)
    await client.query(
      "SELECT set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claim.role', $2, true)",
      [context.userId ?? '', role],
    )
    const result = await operation(client)
    await client.query('COMMIT')
    return result
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined)
    throw error
  } finally {
    client.release()
  }
}
