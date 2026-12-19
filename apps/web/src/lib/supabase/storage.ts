import { createHmac, timingSafeEqual } from 'node:crypto'
import { query } from '../db.ts'

type StorageError = { message: string; statusCode?: string; error?: string }
type StorageResponse<T> = Promise<{ data: T | null; error: StorageError | null }>

function storageSecret() {
  return process.env.SESSION_SECRET || process.env.ADMIN_SECRET_TOKEN || 'doodlepad-local-storage-secret'
}

function normalizedPath(path: string) {
  return path.split('/').filter((part) => part && part !== '.' && part !== '..').join('/')
}

function signature(bucket: string, path: string, expires: number) {
  return createHmac('sha256', storageSecret()).update(`${bucket}\n${path}\n${expires}`).digest('base64url')
}

export function verifyStorageSignature(bucket: string, path: string, expires: number, supplied: string) {
  if (!Number.isFinite(expires) || expires <= Math.floor(Date.now() / 1000)) return false
  const expected = Buffer.from(signature(bucket, path, expires))
  const actual = Buffer.from(supplied)
  return expected.length === actual.length && timingSafeEqual(expected, actual)
}

function objectUrl(bucket: string, path: string, expires?: number) {
  const origin = (process.env.NEXT_PUBLIC_APP_URL || process.env.NEXT_PUBLIC_SITE_URL || '').replace(/\/$/, '')
  const url = `${origin}/api/storage/${encodeURIComponent(bucket)}/${path.split('/').map(encodeURIComponent).join('/')}`
  return expires ? `${url}?expires=${expires}&signature=${encodeURIComponent(signature(bucket, path, expires))}` : url
}

async function bytes(value: Blob | ArrayBuffer | ArrayBufferView | Buffer | string): Promise<Buffer> {
  if (typeof value === 'string') return Buffer.from(value)
  if (Buffer.isBuffer(value)) return value
  if (value instanceof Blob) return Buffer.from(await value.arrayBuffer())
  if (ArrayBuffer.isView(value)) return Buffer.from(value.buffer, value.byteOffset, value.byteLength)
  return Buffer.from(value)
}

function errorResult(error: unknown) {
  return { data: null, error: { message: error instanceof Error ? error.message : 'Storage operation failed.' } }
}

export function createStorageAdapter() {
  return {
    async getBucket(id: string): StorageResponse<any> {
      try {
        const result = await query('SELECT id,name,public,file_size_limit,allowed_mime_types FROM storage.buckets WHERE id=$1', [id])
        return { data: result.rows[0] ?? null, error: null }
      } catch (error) { return errorResult(error) }
    },
    async createBucket(id: string, options: { public?: boolean; fileSizeLimit?: number; allowedMimeTypes?: string[] } = {}): StorageResponse<any> {
      try {
        const result = await query(
          `INSERT INTO storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
           VALUES($1,$1,$2,$3,$4) ON CONFLICT(id) DO UPDATE SET
           public=EXCLUDED.public,file_size_limit=EXCLUDED.file_size_limit,allowed_mime_types=EXCLUDED.allowed_mime_types
           RETURNING id,name,public,file_size_limit,allowed_mime_types`,
          [id, Boolean(options.public), options.fileSizeLimit ?? null, options.allowedMimeTypes ?? null],
        )
        return { data: result.rows[0], error: null }
      } catch (error) { return errorResult(error) }
    },
    from(bucket: string) {
      return {
        async upload(pathValue: string, body: Blob | ArrayBuffer | ArrayBufferView | Buffer | string, options: { contentType?: string; upsert?: boolean } = {}): StorageResponse<any> {
          const path = normalizedPath(pathValue)
          try {
            const content = await bytes(body)
            const conflict = options.upsert
              ? `ON CONFLICT(bucket_id,name) DO UPDATE SET content=EXCLUDED.content,content_type=EXCLUDED.content_type,updated_at=now()`
              : ''
            const result = await query(
              `INSERT INTO storage.objects(bucket_id,name,content,content_type) VALUES($1,$2,$3,$4) ${conflict} RETURNING name`,
              [bucket, path, content, options.contentType ?? 'application/octet-stream'],
            )
            return { data: { path: result.rows[0].name, fullPath: `${bucket}/${result.rows[0].name}` }, error: null }
          } catch (error) { return errorResult(error) }
        },
        async download(pathValue: string): StorageResponse<Blob> {
          const path = normalizedPath(pathValue)
          try {
            const result = await query<{ content: Buffer; content_type: string | null }>('SELECT content,content_type FROM storage.objects WHERE bucket_id=$1 AND name=$2', [bucket, path])
            const row = result.rows[0]
            if (!row) return { data: null, error: { message: 'Object not found.', statusCode: '404' } }
            return { data: new Blob([new Uint8Array(row.content)], { type: row.content_type || 'application/octet-stream' }), error: null }
          } catch (error) { return errorResult(error) }
        },
        async remove(paths: string[]): StorageResponse<any> {
          try {
            const normalized = paths.map(normalizedPath)
            const result = await query<{ name: string }>('DELETE FROM storage.objects WHERE bucket_id=$1 AND name = ANY($2::text[]) RETURNING name', [bucket, normalized])
            return { data: result.rows, error: null }
          } catch (error) { return errorResult(error) }
        },
        async createSignedUrl(pathValue: string, expiresIn: number): StorageResponse<any> {
          const path = normalizedPath(pathValue)
          const expires = Math.floor(Date.now() / 1000) + Math.max(1, expiresIn)
          return { data: { signedUrl: objectUrl(bucket, path, expires), path }, error: null }
        },
        async createSignedUrls(paths: string[], expiresIn: number): StorageResponse<any> {
          const expires = Math.floor(Date.now() / 1000) + Math.max(1, expiresIn)
          return {
            data: paths.map((value) => {
              const path = normalizedPath(value)
              return { path, signedUrl: objectUrl(bucket, path, expires), error: null }
            }),
            error: null,
          }
        },
        getPublicUrl(pathValue: string) {
          const path = normalizedPath(pathValue)
          return { data: { publicUrl: objectUrl(bucket, path) } }
        },
      }
    },
  }
}
