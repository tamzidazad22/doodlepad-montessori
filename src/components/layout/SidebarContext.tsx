'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'

type SidebarContextValue = {
  isCollapsed: boolean
  toggleSidebar: () => void
  setIsCollapsed: (val: boolean) => void
}

export const SidebarContext = createContext<SidebarContextValue | null>(null)

const STORAGE_KEY = 'doodlepad:sidebar-collapsed'

function persistCollapsedState(collapsed: boolean) {
  try {
    localStorage.setItem(STORAGE_KEY, String(collapsed))
  } catch {
    // Storage can be unavailable in privacy-restricted browsing contexts.
  }

  window.dispatchEvent(
    new CustomEvent('doodlepad:sidebar-collapse', {
      detail: { collapsed },
    }),
  )
}

export function SidebarProvider({ children }: { children: React.ReactNode }) {
  const [isCollapsed, setCollapsedState] = useState(false)

  useEffect(() => {
    try {
      setCollapsedState(localStorage.getItem(STORAGE_KEY) === 'true')
    } catch {
      // Keep the hydration-safe expanded default when storage is unavailable.
    }
  }, [])

  const setIsCollapsed = useCallback((val: boolean) => {
    setCollapsedState(val)
    persistCollapsedState(val)
  }, [])

  const toggleSidebar = useCallback(() => {
    setCollapsedState((current) => {
      const nextState = !current
      persistCollapsedState(nextState)
      return nextState
    })
  }, [])

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 'b') return

      const activeElement = document.activeElement
      const tagName = activeElement?.tagName.toLowerCase()
      const isEditable =
        tagName === 'input' ||
        tagName === 'textarea' ||
        tagName === 'select' ||
        (activeElement instanceof HTMLElement && activeElement.isContentEditable)

      if (isEditable) return

      event.preventDefault()
      toggleSidebar()
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [toggleSidebar])

  const value = useMemo(
    () => ({ isCollapsed, toggleSidebar, setIsCollapsed }),
    [isCollapsed, setIsCollapsed, toggleSidebar],
  )

  return <SidebarContext.Provider value={value}>{children}</SidebarContext.Provider>
}

export function useSidebar() {
  const context = useContext(SidebarContext)

  if (!context) {
    throw new Error('useSidebar must be used within a SidebarProvider')
  }

  return context
}
