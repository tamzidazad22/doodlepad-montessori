import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')

const readSource = (relPath) => fs.readFileSync(path.join(root, relPath), 'utf8')

test('BrandLoader component exports and prop defaults', () => {
  const source = readSource('src/components/brand/BrandLoader.tsx')

  // Exports
  assert.ok(source.includes('export function BrandLoader('), 'Must export BrandLoader component')
  assert.ok(source.includes('export const DoodlepadLoader = BrandLoader'), 'Must export DoodlepadLoader alias')
  assert.ok(source.includes('export default BrandLoader'), 'Must export default BrandLoader')
  assert.ok(source.includes('export interface BrandLoaderProps'), 'Must export BrandLoaderProps interface')

  // Prop defaults
  assert.ok(source.includes("size = 'md'"), 'Default size must be "md"')
  assert.ok(source.includes("variant = 'light'"), 'Default variant must be "light"')
  assert.ok(source.includes('fullPage = false'), 'Default fullPage must be false')
})

test('BrandLoader renders house and emerald book SVG elements with signature geometry', () => {
  const source = readSource('src/components/brand/BrandLoader.tsx')

  // SVG viewBox and structure
  assert.ok(source.includes('viewBox="0 0 180 160"'), 'Must have 180x160 viewBox matching brand logo')

  // Colors: navy/white house, emerald book
  assert.ok(source.includes('#0F172A'), 'Must use #0F172A navy for house in light variant')
  assert.ok(source.includes('#FFFFFF'), 'Must use #FFFFFF white for house in dark variant')
  assert.ok(source.includes('#10B981'), 'Must use #10B981 emerald for book')

  // House and book path geometry
  assert.ok(source.includes('M10 114V55Q10 44 20 37L69 4Q78-2 87 4L136 37Q146 44 146 55V88'), 'Must include house roof path')
  assert.ok(source.includes('M10 114Q10 130 27 130H63'), 'Must include house base path')
  assert.ok(source.includes('M79 106Q99 96 119 106V144Q99 134 79 144V106ZM119 106Q139 96 159 106V144Q139 134 119 144V106Z'), 'Must include emerald book pages path')
})

test('BrandLoader animation design: float, radiant emerald glow pulse, ripple rings, and reduced-motion', () => {
  const source = readSource('src/components/brand/BrandLoader.tsx')

  // Breathing float and scale on mark
  assert.ok(source.includes('@keyframes doodlepadFloat') || source.includes('doodlepadFloat'), 'Must include float keyframes')
  assert.ok(source.includes('brand-loader-mark'), 'Must have brand-loader-mark class for animated mark')

  // Radiant emerald glow pulse on book
  assert.ok(source.includes('drop-shadow(0 0 12px rgba(16, 185, 129, 0.45))'), 'Must include signature 12px emerald drop shadow glow')
  assert.ok(source.includes('brand-loader-book'), 'Must have brand-loader-book class')

  // Concentric ripple rings
  assert.ok(source.includes('brand-loader-ripple-1'), 'Must have first ripple ring')
  assert.ok(source.includes('brand-loader-ripple-2'), 'Must have second delayed concentric ripple ring')

  // Accessibility: prefers-reduced-motion
  assert.ok(source.includes('prefers-reduced-motion: reduce'), 'Must respect prefers-reduced-motion')
})

test('BrandLoader handles sm, md, and lg sizes with responsive typography and dimensions', () => {
  const source = readSource('src/components/brand/BrandLoader.tsx')

  // Sizes definition
  assert.ok(source.includes('sm:'), 'Must configure sm size')
  assert.ok(source.includes('md:'), 'Must configure md size')
  assert.ok(source.includes('lg:'), 'Must configure lg size')

  // Size props in interface
  assert.ok(source.includes("'sm' | 'md' | 'lg'"), 'BrandLoaderProps must support sm | md | lg')
})

test('BrandLoader handles message, submessage, and strict accessibility standards', () => {
  const source = readSource('src/components/brand/BrandLoader.tsx')

  // Accessibility attributes
  assert.ok(source.includes('role="status"'), 'Must have role="status"')
  assert.ok(source.includes('aria-live="polite"'), 'Must have aria-live="polite"')
  assert.ok(source.includes('aria-label={message || \'Loading Doodlepad\'}') || source.includes('aria-label='), 'Must have dynamic aria-label fallback to Loading Doodlepad')

  // Brand guidelines: wordmark compliance
  assert.equal(source.includes('DoodlePad'), false, 'Must never use DoodlePad (Brand Guidelines violation)')
  assert.ok(source.includes('Doodlepad'), 'Must use Doodlepad wordmark')

  // Rhythmic ellipsis / animated dots
  assert.ok(source.includes('brand-loader-dot-1'), 'Must render animated dot 1')
  assert.ok(source.includes('brand-loader-dot-2'), 'Must render animated dot 2')
  assert.ok(source.includes('brand-loader-dot-3'), 'Must render animated dot 3')
})

test('Next.js route loading files export valid default components using BrandLoader', () => {
  const adminLoading = readSource('src/app/admin/loading.tsx')
  const schoolsLoading = readSource('src/app/admin/schools/loading.tsx')

  // Admin loading file
  assert.ok(adminLoading.includes("export default function"), 'src/app/admin/loading.tsx must export default function')
  assert.ok(adminLoading.includes('BrandLoader'), 'src/app/admin/loading.tsx must use BrandLoader')
  assert.ok(adminLoading.includes('fullPage'), 'src/app/admin/loading.tsx must set fullPage')
  assert.ok(adminLoading.includes('message="Loading platform admin…"'), 'src/app/admin/loading.tsx must specify admin message')
  assert.ok(adminLoading.includes('submessage="Preparing system controls"'), 'src/app/admin/loading.tsx must specify submessage')

  // Schools loading file
  assert.ok(schoolsLoading.includes("export default function"), 'src/app/admin/schools/loading.tsx must export default function')
  assert.ok(schoolsLoading.includes('BrandLoader'), 'src/app/admin/schools/loading.tsx must use BrandLoader')
  assert.ok(schoolsLoading.includes('fullPage'), 'src/app/admin/schools/loading.tsx must set fullPage')
  assert.ok(schoolsLoading.includes('message="Loading schools…"'), 'src/app/admin/schools/loading.tsx must specify schools message')
  assert.ok(schoolsLoading.includes('submessage="Syncing campus directory and operational health"'), 'src/app/admin/schools/loading.tsx must specify submessage')
})

test('Admin page and schools page integrate BrandLoader across Suspense and checking fallbacks', () => {
  const adminPage = readSource('src/app/admin/page.tsx')
  const schoolsPage = readSource('src/app/admin/schools/page.tsx')

  // Admin page Suspense fallback
  assert.ok(adminPage.includes('<BrandLoader fullPage message="Loading platform admin…" submessage="Verifying credentials" />'), 'src/app/admin/page.tsx Suspense fallback must use BrandLoader')

  // Schools page Suspense fallback
  assert.ok(schoolsPage.includes('<BrandLoader fullPage message="Loading schools…" submessage="Syncing campus directory" />'), 'src/app/admin/schools/page.tsx Suspense fallback must use BrandLoader')

  // Schools page checking state
  assert.ok(schoolsPage.includes('<BrandLoader size="sm" message="Checking admin access…" />'), 'src/app/admin/schools/page.tsx checking state must use BrandLoader')
})
