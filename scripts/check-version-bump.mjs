#!/usr/bin/env node
// Verifies a PR bumps package.json "version" above the base branch's version.
// Usage: node scripts/check-version-bump.mjs <base-package.json> [head-package.json] [package-lock.json]
// The lockfile argument is optional: pnpm-lock.yaml has no root version, so only a JSON lockfile is checked.
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/

export function parseSemver(v) {
  const m = SEMVER.exec(String(v ?? '').trim())
  if (!m) throw new Error(`Invalid semver: "${v}"`)
  return { major: +m[1], minor: +m[2], patch: +m[3], pre: m[4] ? m[4].split('.') : [] }
}

/** Returns -1, 0 or 1 following semver precedence (build metadata ignored). */
export function compareSemver(a, b) {
  const x = parseSemver(a)
  const y = parseSemver(b)
  for (const k of ['major', 'minor', 'patch']) {
    if (x[k] !== y[k]) return x[k] > y[k] ? 1 : -1
  }
  if (!x.pre.length && !y.pre.length) return 0
  if (!x.pre.length) return 1
  if (!y.pre.length) return -1
  for (let i = 0; i < Math.max(x.pre.length, y.pre.length); i++) {
    const p = x.pre[i]
    const q = y.pre[i]
    if (p === undefined) return -1
    if (q === undefined) return 1
    if (p === q) continue
    const pn = /^\d+$/.test(p)
    const qn = /^\d+$/.test(q)
    if (pn && qn) return +p > +q ? 1 : -1
    if (pn) return -1
    if (qn) return 1
    return p > q ? 1 : -1
  }
  return 0
}

/** Pure check. Returns { ok, message }. */
export function checkVersionBump({ baseVersion, headVersion, lockVersion, skip = false }) {
  if (skip) return { ok: true, message: 'Skipped: PR has the "no-release" label.' }
  try {
    if (compareSemver(headVersion, baseVersion) <= 0) {
      return { ok: false, message: `package.json version ${headVersion} must be strictly greater than base version ${baseVersion}. Bump "version" in the root package.json.` }
    }
  } catch (e) {
    return { ok: false, message: e.message }
  }
  if (lockVersion !== undefined && lockVersion !== headVersion) {
    return { ok: false, message: `package-lock.json root version ${lockVersion} does not match package.json version ${headVersion}.` }
  }
  return { ok: true, message: `Version bump OK: ${baseVersion} -> ${headVersion}` }
}

function main() {
  const [basePath, headPath = 'package.json', lockPath] = process.argv.slice(2)
  if (!basePath) {
    console.error('Usage: check-version-bump.mjs <base-package.json> [head-package.json] [package-lock.json]')
    process.exit(2)
  }
  const read = (p) => JSON.parse(readFileSync(p, 'utf8'))
  const lock = lockPath && lockPath.endsWith('.json') ? read(lockPath) : undefined
  const result = checkVersionBump({
    baseVersion: read(basePath).version,
    headVersion: read(headPath).version,
    lockVersion: lock === undefined ? undefined : lock.version === lock.packages?.['']?.version ? lock.version : `${lock.version} / ${lock.packages?.['']?.version}`,
    skip: process.env.SKIP_VERSION_CHECK === 'true',
  })
  console.log(result.message)
  if (!result.ok) {
    console.log(`::error::${result.message}`)
    process.exit(1)
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main()
