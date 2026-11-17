'use client'

import { useSyncExternalStore } from 'react'

/** True for Apple platforms, where the shortcut key is Command rather than Control. */
export function isApplePlatform(platform: string | undefined | null): boolean {
  return /mac|iphone|ipad|ipod/i.test(platform ?? '')
}

const subscribe = () => () => {}
const clientSnapshot = () => (isApplePlatform(typeof navigator === 'undefined' ? '' : navigator.platform) ? '⌘' : 'Ctrl')
// Server and first hydration render use the neutral label, then the client switches to the real one.
const serverSnapshot = () => 'Ctrl'

/** Label for the shortcut modifier key: "⌘" on Mac, "Ctrl" elsewhere. SSR-safe. */
export function useModifierKeyLabel(): string {
  return useSyncExternalStore(subscribe, clientSnapshot, serverSnapshot)
}

/** Formats a shortcut such as ("J") as "⌘J" or "Ctrl+J". */
export function formatShortcut(modifier: string, key: string): string {
  return modifier === '⌘' ? `⌘${key}` : `${modifier}+${key}`
}
