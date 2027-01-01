import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')
const readSource = (relPath) => fs.readFileSync(path.join(root, relPath), 'utf8')

test('globals.css declares Tactile Editorial design system tokens', () => {
  const css = readSource('src/app/globals.css')

  assert.ok(css.includes('--radius-sm: 7px;'), 'Missing --radius-sm')
  assert.ok(css.includes('--radius-md: 12px;'), 'Missing --radius-md')
  assert.ok(css.includes('--radius-lg: 18px;'), 'Missing --radius-lg')
  assert.ok(css.includes('--shadow-graphic: 3px 3px 0 var(--navy);'), 'Missing --shadow-graphic')
  assert.ok(css.includes('--shadow-graphic-lg: 5px 5px 0 var(--navy);'), 'Missing --shadow-graphic-lg')
  assert.ok(css.includes('--shadow-card: 0 1px 3px rgba(15, 23, 42, 0.06);'), 'Missing --shadow-card')
  assert.ok(css.includes('--shadow-card-hover: 0 8px 22px rgba(15, 23, 42, 0.08);'), 'Missing --shadow-card-hover')
})

test('button.tsx implements tactile snappy styling and required variants', () => {
  const button = readSource('src/components/ui/button.tsx')

  assert.ok(button.includes('rounded-[7px]'), 'Button must use rounded-[7px] corner radius')
  assert.ok(button.includes('font-bold'), 'Button must use font-bold')
  assert.ok(button.includes('hover:shadow-[3px_3px_0_var(--navy)]'), 'Default/outline buttons must use 3px offset graphic shadow')
  assert.ok(button.includes('active:translate-x-0 active:translate-y-0 active:shadow-none'), 'Buttons must depress on active')
  assert.ok(button.includes('accent:'), 'Button must support accent variant')
  assert.ok(button.includes('emerald:'), 'Button must support emerald variant')
  assert.ok(button.includes('destructive:'), 'Button must support destructive variant')
})

test('card.tsx implements Tactile Editorial card radius and shadow tokens', () => {
  const card = readSource('src/components/ui/card.tsx')

  assert.ok(card.includes('rounded-[12px]'), 'Card must use rounded-[12px]')
  assert.ok(card.includes('shadow-[var(--shadow-card)]'), 'Card must use shadow-[var(--shadow-card)]')
  assert.ok(card.includes('hover:shadow-[var(--shadow-card-hover)]'), 'Card must use hover:shadow-[var(--shadow-card-hover)]')
  assert.ok(card.includes('hover:border-[var(--line-strong,#CBD5E1)]'), 'Card must have hover border transition')
})

test('badge.tsx implements micro-badge style and required variants', () => {
  const badge = readSource('src/components/ui/badge.tsx')

  assert.ok(badge.includes('min-h-[24px] rounded-[6px] border px-2.5 py-0.5 text-[11px] font-extrabold'), 'Badge micro-badge base styles')
  assert.ok(badge.includes('navy:'), 'Badge must support navy variant')
  assert.ok(badge.includes('success:'), 'Badge must support success variant')
  assert.ok(badge.includes('secondary:'), 'Badge must support secondary variant')
  assert.ok(badge.includes('warning:'), 'Badge must support warning variant')
  assert.ok(badge.includes('destructive:'), 'Badge must support destructive variant')
  assert.ok(badge.includes('outline:'), 'Badge must support outline variant')
})

test('input.tsx implements Tactile Editorial input styling and focus ring', () => {
  const input = readSource('src/components/ui/input.tsx')

  assert.ok(input.includes('min-h-[42px]'), 'Input must have min-h-[42px]')
  assert.ok(input.includes('rounded-[7px]'), 'Input must use rounded-[7px]')
  assert.ok(input.includes('focus-visible:border-2 focus-visible:border-[var(--navy)]'), 'Input must have navy border-2 focus')
  assert.ok(input.includes('focus-visible:ring-emerald-100'), 'Input must have emerald-100 focus ring')
})
