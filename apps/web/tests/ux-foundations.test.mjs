import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')

const readSource = (relPath) => fs.readFileSync(path.join(root, relPath), 'utf8')

test('GlobalCommandPalette exports expected components and triggers', () => {
  const source = readSource('src/components/layout/GlobalCommandPalette.tsx')

  assert.ok(source.includes('export function GlobalCommandPalette('), 'Must export GlobalCommandPalette component')
  assert.ok(source.includes('export function CommandPaletteTrigger('), 'Must export CommandPaletteTrigger component')
  assert.ok(source.includes('export { CommandPaletteTrigger as GlobalCommandPaletteTrigger }'), 'Must export GlobalCommandPaletteTrigger alias')
})

test('GlobalCommandPalette includes clear, elegant <kbd> keyboard shortcut chips in header, search box, and footer', () => {
  const source = readSource('src/components/layout/GlobalCommandPalette.tsx')

  // Search box / trigger shortcut chips
  assert.ok(source.includes("formatShortcut(modifier, 'K')"), 'Must feature platform-aware K shortcut chip')
  assert.ok(source.includes('Esc'), 'Must feature Esc shortcut chip in search bar/footer')

  // Footer navigation shortcut chips
  assert.ok(source.includes('↑↓'), 'Must feature ↑↓ navigation shortcut chip')
  assert.ok(source.includes('↵ Enter'), 'Must feature ↵ Enter selection shortcut chip')

  // Kbd element tags
  const kbdMatches = source.match(/<kbd[^>]*>/g) || []
  assert.ok(kbdMatches.length >= 4, `Expected at least 4 <kbd> chips, found ${kbdMatches.length}`)
})

test('GlobalCommandPalette renders categories, smooth active navigation indicator in emerald/navy, and shortcut hint chips', () => {
  const source = readSource('src/components/layout/GlobalCommandPalette.tsx')

  // Active navigation indicator in emerald
  assert.ok(
    source.includes('--emerald') || source.includes('bg-[var(--emerald,#10B981)]'),
    'Must use emerald token for active navigation indicator'
  )

  // Navy text token for active and primary text
  assert.ok(
    source.includes('--navy') || source.includes('text-[var(--navy,#0F172A)]'),
    'Must use navy token for primary command text'
  )

  // Shortcut hint chips on actionable items (e.g. ↵ to jump)
  assert.ok(source.includes('to jump'), 'Must provide shortcut hint chip with "to jump" on selected actionable item')
  assert.ok(source.includes('↵ Enter'), 'Actionable item must display ↵ Enter key badge')

  // Clean category rendering
  assert.ok(source.includes('group.category'), 'Must render category headers')
  assert.ok(source.includes('CATEGORY_ORDER'), 'Must follow predefined category order')
})

test('GlobalCommandPalette implements strict keyboard accessibility and dialog ARIA standards', () => {
  const source = readSource('src/components/layout/GlobalCommandPalette.tsx')

  // ARIA attributes
  assert.ok(source.includes('role="dialog"'), 'Must have role="dialog"')
  assert.ok(source.includes('aria-modal="true"'), 'Must have aria-modal="true"')
  assert.ok(source.includes('aria-label="Command Palette"'), 'Must have aria-label="Command Palette"')

  // Keyboard navigation logic
  assert.ok(source.includes("e.key === 'ArrowDown'"), 'Must handle ArrowDown key navigation')
  assert.ok(source.includes("e.key === 'ArrowUp'"), 'Must handle ArrowUp key navigation')
  assert.ok(source.includes("e.key === 'Enter'"), 'Must handle Enter key selection')
  assert.ok(source.includes("e.key === 'Escape'"), 'Must handle Escape key to close')
  assert.ok(source.includes("e.key.toLowerCase() === 'k'"), 'Must handle Cmd+K / Ctrl+K shortcut to toggle')
  assert.ok(source.includes('open-command-palette'), 'Must listen to open-command-palette custom event')
})

test('ToastProvider exports expected components, hooks, and types', () => {
  const source = readSource('src/components/ui/ToastProvider.tsx')

  assert.ok(source.includes('export function ToastProvider('), 'Must export ToastProvider')
  assert.ok(source.includes('export function useToast('), 'Must export useToast hook')
  assert.ok(source.includes('export function ToastCard('), 'Must export ToastCard component')
  assert.ok(source.includes('export type ToastType ='), 'Must export ToastType')
  assert.ok(source.includes('export interface ToastOptions'), 'Must export ToastOptions')
  assert.ok(source.includes('export interface ToastItem'), 'Must export ToastItem')
})

test('ToastProvider implements tactile icons for all toast variants', () => {
  const source = readSource('src/components/ui/ToastProvider.tsx')

  // Tactile icons
  assert.ok(source.includes('CheckCircle2'), 'Must use CheckCircle2 for success')
  assert.ok(source.includes('AlertCircle'), 'Must use AlertCircle for error')
  assert.ok(source.includes('Info'), 'Must use Info for informational')
  assert.ok(source.includes('AlertTriangle'), 'Must use AlertTriangle for warning')
})

test('ToastProvider adheres to brand tokens: --navy text, --emerald accent, --line border, and rounded-[13px] card radius', () => {
  const source = readSource('src/components/ui/ToastProvider.tsx')

  // Typography & Brand tokens
  assert.ok(source.includes('Plus_Jakarta_Sans'), 'Must declare Plus Jakarta Sans typography')
  assert.ok(source.includes('rounded-[13px]'), 'Must use rounded-[13px] card radius per BRAND_GUIDELINES.md')
  assert.ok(
    source.includes('--navy') || source.includes('var(--navy,#0F172A)'),
    'Must use --navy text token for toast title'
  )
  assert.ok(
    source.includes('--emerald') || source.includes('var(--emerald,#10B981)'),
    'Must use --emerald accent token for success variant'
  )
  assert.ok(
    source.includes('--line') || source.includes('var(--line,#E2E8F0)'),
    'Must use --line subtle border token'
  )
})

test('ToastProvider features snappy entrance and exit animations with polite ARIA announcements', () => {
  const source = readSource('src/components/ui/ToastProvider.tsx')

  // Entrance and exit animations
  assert.ok(source.includes('slide-in-from-bottom'), 'Must include slide-in entrance animation')
  assert.ok(source.includes('fade-in'), 'Must include fade-in entrance animation')
  assert.ok(source.includes('isExiting'), 'Must track exiting state for smooth exit animation')
  assert.ok(source.includes('opacity-0'), 'Must animate opacity out during dismissal')

  // ARIA accessibility
  assert.ok(source.includes('aria-live="polite"'), 'Notification container must have aria-live="polite"')
  assert.ok(source.includes('role="status"'), 'Toast card must have role="status"')
  assert.ok(source.includes('aria-label="Dismiss notification"'), 'Dismiss button must have aria-label')
})

test('Brand guidelines wordmark compliance: Doodlepad is used, never DoodlePad', () => {
  const paletteSource = readSource('src/components/layout/GlobalCommandPalette.tsx')
  const toastSource = readSource('src/components/ui/ToastProvider.tsx')

  assert.equal(paletteSource.includes('DoodlePad'), false, 'Never use DoodlePad in GlobalCommandPalette')
  assert.equal(toastSource.includes('DoodlePad'), false, 'Never use DoodlePad in ToastProvider')
  assert.ok(paletteSource.includes('Doodlepad'), 'Must use Doodlepad wordmark')
})
