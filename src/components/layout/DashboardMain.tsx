'use client'

import { useSidebar } from '@/components/layout/SidebarContext'

export function DashboardMain({ children }: { children: React.ReactNode }) {
  const { isCollapsed } = useSidebar()

  return (
    <main
      className={`min-w-0 flex-1 pt-14 md:pt-0 min-h-screen flex flex-col transition-[margin-left] duration-200 ease-in-out ${
        isCollapsed ? 'md:ml-16' : 'md:ml-60'
      }`}
    >
      {children}
    </main>
  )
}
