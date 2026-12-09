'use client'

import { useSidebar } from '@/components/layout/SidebarContext'

export function DashboardMain({ children }: { children: React.ReactNode }) {
  const { isCollapsed } = useSidebar()

  return (
    <main
      className={`min-w-0 flex-1 overflow-x-clip pt-[calc(3.5rem+env(safe-area-inset-top))] md:pt-0 min-h-dvh flex flex-col transition-[margin-left] duration-200 ease-in-out ${
        isCollapsed ? 'md:ml-16' : 'md:ml-60'
      }`}
    >
      {children}
    </main>
  )
}
