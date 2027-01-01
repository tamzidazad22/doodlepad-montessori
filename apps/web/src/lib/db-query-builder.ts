import type { PoolClient, QueryResultRow } from 'pg'
import { withDatabaseContext, type DatabaseContext } from './db.ts'

type JsonRecord = Record<string, any>
type QueryMode = 'select' | 'insert' | 'upsert' | 'update' | 'delete'

export type PostgrestError = {
  message: string
  details: string | null
  hint: string | null
  code: string
}

export type PostgrestResponse<T = any> = {
  data: T | null
  error: PostgrestError | null
  count: number | null
  status: number
  statusText: string
}

type Filter = { sql: string; values: unknown[] }
type Order = { column: string; ascending: boolean; nullsFirst?: boolean }
type SelectOptions = { count?: 'exact' | 'planned' | 'estimated'; head?: boolean }
type UpsertOptions = { onConflict?: string; ignoreDuplicates?: boolean; defaultToNull?: boolean }

const IDENTIFIER = /^[a-z_][a-z0-9_]*$/i

function identifier(value: string): string {
  if (!IDENTIFIER.test(value)) throw new Error(`Invalid database identifier: ${value}`)
  return `"${value}"`
}

function columnIdentifier(value: string, alias?: string): string {
  const parts = value.split('.')
  if (!parts.every((part) => IDENTIFIER.test(part))) throw new Error(`Invalid column: ${value}`)
  if (parts.length > 1) return parts.map(identifier).join('.')
  return alias ? `${identifier(alias)}.${identifier(value)}` : identifier(value)
}

function splitTopLevel(value: string, separator = ','): string[] {
  const parts: string[] = []
  let depth = 0
  let quoted = false
  let start = 0
  for (let index = 0; index < value.length; index += 1) {
    const char = value[index]
    if (char === '"' && value[index - 1] !== '\\') quoted = !quoted
    if (quoted) continue
    if (char === '(' || char === '{' || char === '[') depth += 1
    if (char === ')' || char === '}' || char === ']') depth -= 1
    if (char === separator && depth === 0) {
      parts.push(value.slice(start, index).trim())
      start = index + 1
    }
  }
  parts.push(value.slice(start).trim())
  return parts.filter(Boolean)
}

function asError(error: unknown): PostgrestError {
  const value = error as { message?: string; detail?: string; hint?: string; code?: string }
  return {
    message: value?.message || 'Database query failed.',
    details: value?.detail ?? null,
    hint: value?.hint ?? null,
    code: value?.code || 'DATABASE_ERROR',
  }
}

function statusForError(error: PostgrestError): number {
  if (error.code === '23505') return 409
  if (error.code === '23503' || error.code === '23514' || error.code === '22P02') return 400
  if (error.code === '42501') return 403
  if (error.code === '42P01' || error.code === '42703' || error.code === '42883') return 404
  return 500
}

function parseLiteral(raw: string): unknown {
  const value = raw.trim()
  if (value === 'null') return null
  if (value === 'true') return true
  if (value === 'false') return false
  if (/^-?\d+(?:\.\d+)?$/.test(value)) return Number(value)
  if ((value.startsWith('{') && value.endsWith('}')) || (value.startsWith('[') && value.endsWith(']'))) {
    try {
      return JSON.parse(value)
    } catch {
      return value
    }
  }
  return value.replace(/^"|"$/g, '')
}

function compileOrExpression(expression: string, alias: string, startingIndex: number): Filter {
  const values: unknown[] = []
  const parameter = (value: unknown) => {
    values.push(value)
    return `$${startingIndex + values.length - 1}`
  }

  const compile = (part: string): string => {
    const trimmed = part.trim()
    const group = trimmed.match(/^(and|or)\((.*)\)$/s)
    if (group) {
      const items = splitTopLevel(group[2]).map(compile)
      return `(${items.join(group[1] === 'and' ? ' AND ' : ' OR ')})`
    }

    const containsFunction = trimmed.match(/^contains\(([a-z_][a-z0-9_]*),(.*)\)$/is)
    if (containsFunction) {
      return `${columnIdentifier(containsFunction[1], alias)} @> ${parameter(parseLiteral(containsFunction[2]))}`
    }

    const match = trimmed.match(/^([a-z_][a-z0-9_]*)\.(eq|neq|gt|gte|lt|lte|like|ilike|is|in|cs|cd|ov)\.(.*)$/is)
    if (!match) throw new Error(`Unsupported or() filter: ${trimmed}`)
    const [, column, operator, rawValue] = match
    const sqlColumn = columnIdentifier(column, alias)
    if (operator === 'is') {
      const literal = rawValue.toLowerCase()
      if (!['null', 'true', 'false', 'unknown'].includes(literal)) throw new Error(`Unsupported is filter: ${rawValue}`)
      return `${sqlColumn} IS ${literal.toUpperCase()}`
    }
    if (operator === 'in') {
      const body = rawValue.replace(/^\(|\)$/g, '')
      const items = splitTopLevel(body).map(parseLiteral)
      if (!items.length) return 'FALSE'
      return `${sqlColumn} IN (${items.map(parameter).join(', ')})`
    }
    const sqlOperator: Record<string, string> = {
      eq: '=', neq: '<>', gt: '>', gte: '>=', lt: '<', lte: '<=', like: 'LIKE', ilike: 'ILIKE',
      cs: '@>', cd: '<@', ov: '&&',
    }
    return `${sqlColumn} ${sqlOperator[operator]} ${parameter(parseLiteral(rawValue))}`
  }

  const sql = splitTopLevel(expression).map(compile).join(' OR ')
  return { sql: `(${sql})`, values }
}

type Relation = {
  local: string
  remote: string
  many?: boolean
}

const RELATIONS: Record<string, Record<string, Relation>> = {
  attendance: { students: { local: 'student_id', remote: 'id' } },
  attendance_records: { students: { local: 'student_id', remote: 'id' } },
  invoices: { students: { local: 'student_id', remote: 'id' } },
  schedules: { courses: { local: 'course_id', remote: 'id' } },
  staff_time_entries: { staff_members: { local: 'staff_member_id', remote: 'id' } },
  forms: { form_responses: { local: 'id', remote: 'form_id', many: true } },
  school_operators: { schools: { local: 'school_id', remote: 'id' } },
  staff_members: { schools: { local: 'school_id', remote: 'id' } },
  families: { schools: { local: 'school_id', remote: 'id' } },
}

function simpleProjection(columns: string, alias: string): string {
  const selected = splitTopLevel(columns)
  if (!selected.length || selected.includes('*')) return `${identifier(alias)}.*`
  return selected.map((column) => {
    const aliasMatch = column.match(/^([a-z_][a-z0-9_]*):([a-z_][a-z0-9_]*)$/i)
    if (aliasMatch) return `${columnIdentifier(aliasMatch[2], alias)} AS ${identifier(aliasMatch[1])}`
    return columnIdentifier(column, alias)
  }).join(', ')
}

function selectProjection(table: string, columns: string): string {
  const alias = 'base'
  const selected = splitTopLevel(columns || '*')
  const projection: string[] = []
  for (const item of selected.length ? selected : ['*']) {
    if (item === '*') {
      projection.push(`${identifier(alias)}.*`)
      continue
    }
    const relationMatch = item.match(/^(?:([a-z_][a-z0-9_]*):)?([a-z_][a-z0-9_]*)(?:![a-z_][a-z0-9_]*)?\((.*)\)$/is)
    if (relationMatch) {
      const outputName = relationMatch[1] || relationMatch[2]
      const relationTable = relationMatch[2]
      const relation = RELATIONS[table]?.[relationTable]
      if (!relation) throw new Error(`Unsupported relation ${table}.${relationTable}`)
      const relationAlias = 'related'
      const fields = simpleProjection(relationMatch[3], relationAlias)
      const where = `${columnIdentifier(relation.remote, relationAlias)} = ${columnIdentifier(relation.local, alias)}`
      const inner = `SELECT ${fields} FROM ${identifier(relationTable)} AS ${identifier(relationAlias)} WHERE ${where}`
      projection.push(relation.many
        ? `(SELECT COALESCE(jsonb_agg(to_jsonb(relation_rows)), '[]'::jsonb) FROM (${inner}) AS relation_rows) AS ${identifier(outputName)}`
        : `(SELECT to_jsonb(relation_row) FROM (${inner} LIMIT 1) AS relation_row) AS ${identifier(outputName)}`)
      continue
    }
    const aliasMatch = item.match(/^([a-z_][a-z0-9_]*):([a-z_][a-z0-9_]*)$/i)
    if (aliasMatch) projection.push(`${columnIdentifier(aliasMatch[2], alias)} AS ${identifier(aliasMatch[1])}`)
    else projection.push(columnIdentifier(item, alias))
  }
  return projection.join(', ')
}

// node-postgres sends a JS array as a Postgres array literal ('{}', '{"a","b"}'), which a json/jsonb
// column rejects or, for [], silently stores as an empty object. Array values bound to json/jsonb
// columns are JSON-encoded instead; the column types are read from the catalog once per table.
const jsonColumnCache = new Map<string, Set<string>>()

async function jsonColumnsFor(client: PoolClient, schemaName: string, table: string): Promise<Set<string>> {
  const key = `${identifier(schemaName)}.${identifier(table)}`
  const cached = jsonColumnCache.get(key)
  if (cached) return cached
  const result = await client.query<{ name: string }>(
    `SELECT a.attname AS name FROM pg_catalog.pg_attribute AS a
      WHERE a.attrelid = to_regclass($1) AND a.attnum > 0 AND NOT a.attisdropped
        AND a.atttypid IN ('json'::regtype, 'jsonb'::regtype)`,
    [key],
  )
  const columns = new Set(result.rows.map((row) => row.name))
  jsonColumnCache.set(key, columns)
  return columns
}

export class PostgresQueryBuilder<T = any> implements PromiseLike<PostgrestResponse<T>> {
  private mode: QueryMode = 'select'
  private selected = '*'
  private selectOptions: SelectOptions = {}
  private payload: JsonRecord | JsonRecord[] | null = null
  private upsertOptions: UpsertOptions = {}
  private filters: Filter[] = []
  private orders: Order[] = []
  private rowLimit: number | null = null
  private rowOffset = 0
  private resultMode: 'many' | 'single' | 'maybeSingle' = 'many'
  private returning = false
  private execution?: Promise<PostgrestResponse<T>>

  private readonly table: string
  private readonly context: DatabaseContext
  private readonly schemaName: string

  constructor(
    table: string,
    context: DatabaseContext,
    schemaName = 'public',
  ) {
    this.table = table
    this.context = context
    this.schemaName = schemaName
    identifier(table)
    identifier(schemaName)
  }

  select(columns = '*', options: SelectOptions = {}): this {
    this.selected = columns || '*'
    this.selectOptions = options
    if (this.mode !== 'select') this.returning = true
    return this
  }

  insert(values: JsonRecord | JsonRecord[]): this {
    this.mode = 'insert'
    this.payload = values
    return this
  }

  upsert(values: JsonRecord | JsonRecord[], options: UpsertOptions = {}): this {
    this.mode = 'upsert'
    this.payload = values
    this.upsertOptions = options
    return this
  }

  update(values: JsonRecord): this {
    this.mode = 'update'
    this.payload = values
    return this
  }

  delete(): this {
    this.mode = 'delete'
    this.payload = null
    return this
  }

  private addComparison(column: string, operator: string, value: unknown): this {
    this.filters.push({ sql: `${columnIdentifier(column, 'base')} ${operator} ?`, values: [value] })
    return this
  }

  eq(column: string, value: unknown): this { return this.addComparison(column, '=', value) }
  neq(column: string, value: unknown): this { return this.addComparison(column, '<>', value) }
  gt(column: string, value: unknown): this { return this.addComparison(column, '>', value) }
  gte(column: string, value: unknown): this { return this.addComparison(column, '>=', value) }
  lt(column: string, value: unknown): this { return this.addComparison(column, '<', value) }
  lte(column: string, value: unknown): this { return this.addComparison(column, '<=', value) }
  like(column: string, value: string): this { return this.addComparison(column, 'LIKE', value) }
  ilike(column: string, value: string): this { return this.addComparison(column, 'ILIKE', value) }
  contains(column: string, value: unknown): this { return this.addComparison(column, '@>', value) }
  containedBy(column: string, value: unknown): this { return this.addComparison(column, '<@', value) }
  overlaps(column: string, value: unknown): this { return this.addComparison(column, '&&', value) }

  is(column: string, value: null | boolean): this {
    const literal = value === null ? 'NULL' : value ? 'TRUE' : 'FALSE'
    this.filters.push({ sql: `${columnIdentifier(column, 'base')} IS ${literal}`, values: [] })
    return this
  }

  not(column: string, operator: string, value: unknown): this {
    if (operator === 'is') {
      const literal = value === null ? 'NULL' : String(value).toUpperCase()
      this.filters.push({ sql: `${columnIdentifier(column, 'base')} IS NOT ${literal}`, values: [] })
      return this
    }
    const operators: Record<string, string> = { eq: '=', neq: '<>', gt: '>', gte: '>=', lt: '<', lte: '<=', like: 'LIKE', ilike: 'ILIKE', cs: '@>', cd: '<@', ov: '&&' }
    if (!operators[operator]) throw new Error(`Unsupported not() operator: ${operator}`)
    this.filters.push({ sql: `NOT (${columnIdentifier(column, 'base')} ${operators[operator]} ?)`, values: [value] })
    return this
  }

  in(column: string, values: readonly unknown[]): this {
    if (!values.length) this.filters.push({ sql: 'FALSE', values: [] })
    else this.filters.push({ sql: `${columnIdentifier(column, 'base')} IN (${values.map(() => '?').join(', ')})`, values: [...values] })
    return this
  }

  match(values: JsonRecord): this {
    for (const [column, value] of Object.entries(values)) this.eq(column, value)
    return this
  }

  filter(column: string, operator: string, value: unknown): this {
    if (operator === 'is') return this.is(column, value as null | boolean)
    const operators: Record<string, string> = { eq: '=', neq: '<>', gt: '>', gte: '>=', lt: '<', lte: '<=', like: 'LIKE', ilike: 'ILIKE', cs: '@>', cd: '<@', ov: '&&' }
    if (!operators[operator]) throw new Error(`Unsupported filter operator: ${operator}`)
    return this.addComparison(column, operators[operator], value)
  }

  or(expression: string): this {
    this.filters.push({ sql: `__OR__${expression}`, values: [] })
    return this
  }

  order(column: string, options: { ascending?: boolean; nullsFirst?: boolean } = {}): this {
    this.orders.push({ column, ascending: options.ascending !== false, nullsFirst: options.nullsFirst })
    return this
  }

  limit(count: number): this {
    this.rowLimit = Math.max(0, count)
    return this
  }

  range(from: number, to: number): this {
    this.rowOffset = Math.max(0, from)
    this.rowLimit = Math.max(0, to - from + 1)
    return this
  }

  single(): this { this.resultMode = 'single'; this.rowLimit = 2; return this }
  maybeSingle(): this { this.resultMode = 'maybeSingle'; this.rowLimit = 2; return this }

  private compileFilters(values: unknown[]): string {
    const clauses: string[] = []
    for (const filter of this.filters) {
      if (filter.sql.startsWith('__OR__')) {
        const compiled = compileOrExpression(filter.sql.slice('__OR__'.length), 'base', values.length + 1)
        clauses.push(compiled.sql)
        values.push(...compiled.values)
        continue
      }
      let cursor = 0
      clauses.push(filter.sql.replace(/\?/g, () => {
        values.push(filter.values[cursor++])
        return `$${values.length}`
      }))
    }
    return clauses.length ? ` WHERE ${clauses.join(' AND ')}` : ''
  }

  private compileSelect(): { text: string; values: unknown[]; countText?: string; countValues?: unknown[] } {
    const values: unknown[] = []
    const table = `${identifier(this.schemaName)}.${identifier(this.table)}`
    const where = this.compileFilters(values)
    const countText = this.selectOptions.count
      ? `SELECT count(*)::int AS count FROM ${table} AS ${identifier('base')}${where}`
      : undefined
    const countValues = countText ? [...values] : undefined
    const order = this.orders.length
      ? ` ORDER BY ${this.orders.map((entry) => `${columnIdentifier(entry.column, 'base')} ${entry.ascending ? 'ASC' : 'DESC'}${entry.nullsFirst === undefined ? '' : entry.nullsFirst ? ' NULLS FIRST' : ' NULLS LAST'}`).join(', ')}`
      : ''
    const limit = this.rowLimit === null ? '' : ` LIMIT ${Math.trunc(this.rowLimit)}`
    const offset = this.rowOffset ? ` OFFSET ${Math.trunc(this.rowOffset)}` : ''
    return {
      text: `SELECT ${selectProjection(this.table, this.selected)} FROM ${table} AS ${identifier('base')}${where}${order}${limit}${offset}`,
      values,
      countText,
      countValues,
    }
  }

  private payloadHasArrays(): boolean {
    const rows = Array.isArray(this.payload) ? this.payload : this.payload ? [this.payload] : []
    return rows.some((row) => Object.values(row).some(Array.isArray))
  }

  private compileMutation(jsonColumns: ReadonlySet<string> = new Set()): { text: string; values: unknown[] } {
    const values: unknown[] = []
    const bind = (column: string, value: unknown) => values.push(Array.isArray(value) && jsonColumns.has(column) ? JSON.stringify(value) : value)
    const table = `${identifier(this.schemaName)}.${identifier(this.table)}`
    const returning = this.returning ? ` RETURNING ${selectProjection(this.table, this.selected)}` : ''

    if (this.mode === 'delete') {
      const where = this.compileFilters(values)
      return { text: `DELETE FROM ${table} AS ${identifier('base')}${where}${returning}`, values }
    }

    const rows = Array.isArray(this.payload) ? this.payload : this.payload ? [this.payload] : []
    if ((this.mode === 'insert' || this.mode === 'upsert') && !rows.length) {
      return { text: `SELECT NULL WHERE FALSE`, values }
    }

    if (this.mode === 'insert' || this.mode === 'upsert') {
      const columns = Array.from(new Set(rows.flatMap((row) => Object.keys(row))))
      columns.forEach(identifier)
      const tuples = rows.map((row) => `(${columns.map((column) => {
        bind(column, Object.hasOwn(row, column) ? row[column] : null)
        return `$${values.length}`
      }).join(', ')})`).join(', ')
      let conflict = ''
      if (this.mode === 'upsert') {
        const conflictColumns = (this.upsertOptions.onConflict || '').split(',').map((item) => item.trim()).filter(Boolean)
        conflictColumns.forEach(identifier)
        const target = conflictColumns.length ? ` (${conflictColumns.map(identifier).join(', ')})` : ''
        if (this.upsertOptions.ignoreDuplicates) conflict = ` ON CONFLICT${target} DO NOTHING`
        else {
          const updates = columns.filter((column) => !conflictColumns.includes(column))
          conflict = updates.length
            ? ` ON CONFLICT${target} DO UPDATE SET ${updates.map((column) => `${identifier(column)} = EXCLUDED.${identifier(column)}`).join(', ')}`
            : ` ON CONFLICT${target} DO NOTHING`
        }
      }
      return {
        text: `INSERT INTO ${table} AS ${identifier('base')} (${columns.map(identifier).join(', ')}) VALUES ${tuples}${conflict}${returning}`,
        values,
      }
    }

    const payload = rows[0] || {}
    const assignments = Object.entries(payload).map(([column, value]) => {
      bind(column, value)
      return `${identifier(column)} = $${values.length}`
    })
    if (!assignments.length) throw new Error('update() requires at least one column.')
    const where = this.compileFilters(values)
    return { text: `UPDATE ${table} AS ${identifier('base')} SET ${assignments.join(', ')}${where}${returning}`, values }
  }

  private shape(rows: QueryResultRow[]): PostgrestResponse<any> {
    if (this.resultMode === 'single' && rows.length !== 1) {
      const error = { message: 'JSON object requested, multiple (or no) rows returned', details: null, hint: null, code: 'PGRST116' }
      return { data: null, error, count: null, status: 406, statusText: 'Not Acceptable' }
    }
    if (this.resultMode === 'maybeSingle' && rows.length > 1) {
      const error = { message: 'JSON object requested, multiple rows returned', details: null, hint: null, code: 'PGRST116' }
      return { data: null, error, count: null, status: 406, statusText: 'Not Acceptable' }
    }
    const data = this.resultMode === 'many' ? rows : rows[0] ?? null
    return { data, error: null, count: null, status: 200, statusText: 'OK' }
  }

  private async run(): Promise<PostgrestResponse<T>> {
    try {
      return await withDatabaseContext(this.context, async (client) => {
        if (this.mode === 'select') {
          const compiled = this.compileSelect()
          let count: number | null = null
          if (compiled.countText) {
            const counted = await client.query<{ count: number }>(compiled.countText, compiled.countValues)
            count = Number(counted.rows[0]?.count ?? 0)
          }
          if (this.selectOptions.head) return { data: null, error: null, count, status: 200, statusText: 'OK' } as PostgrestResponse<T>
          const result = await client.query(compiled.text, compiled.values)
          return { ...this.shape(result.rows), count } as PostgrestResponse<T>
        }

        const jsonColumns = this.mode !== 'delete' && this.payloadHasArrays()
          ? await jsonColumnsFor(client, this.schemaName, this.table)
          : undefined
        const compiled = this.compileMutation(jsonColumns)
        const result = await client.query(compiled.text, compiled.values)
        if (!this.returning) return { data: null, error: null, count: null, status: 201, statusText: 'Created' } as PostgrestResponse<T>
        return this.shape(result.rows) as PostgrestResponse<T>
      })
    } catch (caught) {
      const error = asError(caught)
      const status = statusForError(error)
      return { data: null, error, count: null, status, statusText: status === 409 ? 'Conflict' : 'Error' }
    }
  }

  then<TResult1 = PostgrestResponse<T>, TResult2 = never>(
    onfulfilled?: ((value: PostgrestResponse<T>) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | null,
  ): PromiseLike<TResult1 | TResult2> {
    this.execution ??= this.run()
    return this.execution.then(onfulfilled, onrejected)
  }

  catch<TResult = never>(onrejected?: ((reason: any) => TResult | PromiseLike<TResult>) | null): Promise<PostgrestResponse<T> | TResult> {
    this.execution ??= this.run()
    return this.execution.catch(onrejected)
  }

  finally(onfinally?: (() => void) | null): Promise<PostgrestResponse<T>> {
    this.execution ??= this.run()
    return this.execution.finally(onfinally ?? undefined)
  }
}

export class PostgresClient {
  readonly context: DatabaseContext
  readonly schemaName: string

  constructor(
    context: DatabaseContext,
    schemaName = 'public',
  ) {
    this.context = context
    this.schemaName = schemaName
  }

  from<T = any>(table: string): PostgresQueryBuilder<T> {
    return new PostgresQueryBuilder<T>(table, this.context, this.schemaName)
  }

  schema(name: string): PostgresClient {
    return new PostgresClient(this.context, name)
  }

  async rpc<T = any>(name: string, args: JsonRecord = {}): Promise<PostgrestResponse<T>> {
    try {
      identifier(name)
      const entries = Object.entries(args)
      const values = entries.map(([, value]) => value)
      const parameters = entries.map(([key], index) => `${identifier(key)} => $${index + 1}`).join(', ')
      return await withDatabaseContext(this.context, async (client: PoolClient) => {
        const result = await client.query(`SELECT * FROM ${identifier(this.schemaName)}.${identifier(name)}(${parameters})`, values)
        if (result.rows.length === 1 && Object.keys(result.rows[0]).length === 1 && Object.hasOwn(result.rows[0], name)) {
          return { data: result.rows[0][name] as T, error: null, count: null, status: 200, statusText: 'OK' }
        }
        return { data: result.rows as T, error: null, count: null, status: 200, statusText: 'OK' }
      })
    } catch (caught) {
      const error = asError(caught)
      const status = statusForError(error)
      return { data: null, error, count: null, status, statusText: 'Error' }
    }
  }
}

export function createPostgresClient(context: DatabaseContext = { role: 'authenticated', userId: null }): PostgresClient {
  return new PostgresClient(context)
}

export function createPostgresAdminClient(): PostgresClient {
  return new PostgresClient({ role: 'service_role', userId: null })
}
