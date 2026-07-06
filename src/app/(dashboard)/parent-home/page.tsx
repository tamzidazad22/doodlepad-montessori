import Link from 'next/link'
import { CheckCircle2, CreditCard, MessageSquare, Users } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'

const parentActions = [
  { title: 'Read messages', description: 'View school announcements and family updates.', icon: MessageSquare, href: '/parents', state: 'Available' },
  { title: 'See progress', description: 'Review grades, attendance, and homework status.', icon: CheckCircle2, href: '/parents', state: 'Available' },
  { title: 'Pay bills', description: 'Review open invoices and payment history.', icon: CreditCard, href: '/parents', state: 'Available' },
]

export default function ParentHomePage() {
  return (
    <div className="p-8">
      <div className="mb-8">
        <p className="text-xs font-semibold uppercase tracking-[1.2px] text-[var(--role-parent)]">Parent portal</p>
        <h1 className="mt-2 text-3xl font-bold text-[var(--navy)]">Family dashboard</h1>
        <p className="mt-2 max-w-2xl text-[var(--slate)]">A focused parent view for progress, payments, and messages.</p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {parentActions.map((item) => {
          const Icon = item.icon
          const card = (
            <Card className={`h-full transition ${item.href ? 'hover:shadow-[var(--shadow-hover)]' : 'opacity-85'}`}>
              <CardContent className="p-5">
                <div className={`mb-5 flex h-11 w-11 items-center justify-center rounded-xl ${item.href ? 'bg-[var(--emerald-tint)] text-[var(--emerald-dark)]' : 'bg-[var(--bg-soft)] text-[var(--slate)]'}`}>
                  <Icon className="h-5 w-5" />
                </div>
                <div className="flex items-center justify-between gap-3">
                  <h2 className="font-bold text-[var(--navy)]">{item.title}</h2>
                  <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${item.href ? 'bg-[var(--emerald-tint)] text-[var(--emerald-dark)]' : 'bg-[var(--bg-soft)] text-[var(--slate)]'}`}>{item.state}</span>
                </div>
                <p className="mt-2 text-sm leading-6 text-[var(--slate)]">{item.description}</p>
              </CardContent>
            </Card>
          )

          if (!item.href) {
            return <div key={item.title}>{card}</div>
          }

          return (
            <Link key={item.title} href={item.href}>
              {card}
            </Link>
          )
        })}
      </div>

      <div className="mt-8 rounded-[13px] border border-[var(--role-parent)] bg-white p-6 shadow-[var(--shadow-rest)]">
        <Users className="h-6 w-6 text-[var(--role-parent)]" />
        <h2 className="mt-4 text-lg font-bold text-[var(--navy)]">Everything for your family</h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-[var(--slate)]">
          Read school updates, follow progress, and review payments from one parent-focused place.
        </p>
      </div>
    </div>
  )
}
