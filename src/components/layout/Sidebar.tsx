'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  LayoutDashboard, BookOpen, Users, Calendar,
  MessageSquare, LogOut, GraduationCap, ClipboardList, CheckCircle2, Library, UsersRound, Settings
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'
import Image from 'next/image'
import type { UserRole } from '@/lib/auth/roles'

const navItems = [
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, roles: ['operator'] },
  { href: '/guide-home', label: 'Guide Home', icon: BookOpen, roles: ['teacher_guide'] },
  { href: '/lesson-planning', label: 'Lesson Planning', icon: BookOpen, roles: ['operator'] },
  { href: '/lesson-planning', label: 'Lesson Planning', icon: BookOpen, roles: ['teacher_guide'] },
  { href: '/courses', label: 'Courses', icon: Library, roles: ['operator', 'teacher_guide'] },
  { href: '/assignments', label: 'Assignments', icon: ClipboardList, roles: ['operator', 'teacher_guide'] },
  { href: '/quizzes', label: 'Exams & Quizzes', icon: CheckCircle2, roles: ['operator', 'teacher_guide'] },
  { href: '/students', label: 'Student Management', icon: Users, roles: ['operator'] },
  { href: '/staff', label: 'Staff', icon: UsersRound, roles: ['operator'] },
  { href: '/scheduling', label: 'Scheduling', icon: Calendar, roles: ['operator'] },
  { href: '/parents', label: 'Families & Billing', icon: MessageSquare, roles: ['operator'] },
  { href: '/settings', label: 'Settings', icon: Settings, roles: ['operator'] },
  { href: '/parents', label: 'Family Portal', icon: MessageSquare, roles: ['parent'] },
  { href: '/student-home', label: 'Student Home', icon: GraduationCap, roles: ['student'] },
  { href: '/student-routine', label: 'Class Routine', icon: Calendar, roles: ['student'] },
  { href: '/student-study', label: 'Study', icon: BookOpen, roles: ['student'] },
  { href: '/student-homework', label: 'Homework', icon: ClipboardList, roles: ['student'] },
  { href: '/student-exams', label: 'Exams', icon: CheckCircle2, roles: ['student'] },
  { href: '/student-courses', label: 'Courses', icon: Library, roles: ['student'] },
]

export function Sidebar({ role }: { role: UserRole }) {
  const pathname = usePathname()
  const router = useRouter()
  const visibleNavItems = navItems.filter((item) => item.roles.includes(role))
  const roleAccent = {
    operator: 'var(--role-operator)',
    parent: 'var(--role-parent)',
    student: 'var(--role-student)',
    teacher_guide: 'var(--role-guide)',
  }[role]

  const handleSignOut = async () => {
    const supabase = createClient()
    await supabase.auth.signOut()
    router.push('/login')
  }

  return (
    <aside className="fixed left-0 top-0 z-40 flex h-full w-60 flex-col bg-[var(--navy)]">
      {/* Logo */}
      <div className="flex items-center px-4 py-4 border-b border-white/10">
        <Image src="/logo.png" alt="Doodlepad" width={140} height={40} className="brightness-0 invert" />
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-4 space-y-1">
        {visibleNavItems.map((item) => {
          const Icon = item.icon
          const isActive = pathname === item.href || pathname.startsWith(item.href + '/')
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                'flex items-center gap-3 rounded-lg border-l-4 px-3 py-2.5 text-sm font-medium transition-colors',
                isActive
                  ? 'bg-[var(--emerald)] text-white'
                  : 'border-transparent text-[var(--slate-light)] hover:bg-white/10 hover:text-white'
              )}
              style={isActive ? { borderLeftColor: roleAccent } : undefined}
            >
              <Icon className="h-4 w-4 flex-shrink-0" />
              {item.label}
            </Link>
          )
        })}
      </nav>

      {/* Bottom actions */}
      <div className="px-3 pb-4 space-y-1 border-t border-white/10 pt-3">
        <button
          onClick={handleSignOut}
          className="flex w-full items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-white/60 hover:text-white hover:bg-white/10 transition-colors"
        >
          <LogOut className="h-4 w-4" />
          Sign Out
        </button>
      </div>
    </aside>
  )
}
