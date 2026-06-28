import Link from 'next/link'
import { CheckCircle2, CreditCard, MessageSquare, Users } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'

const parentActions = [
  { title: 'Read messages', description: 'View school announcements and family updates.', icon: MessageSquare, href: '/parents', state: 'Available' },
  { title: 'See progress', description: 'Student progress summaries will live here.', icon: CheckCircle2, href: null, state: 'Planned' },
  { title: 'Pay bills', description: 'Billing and tuition actions will live here.', icon: CreditCard, href: null, state: 'Planned' },
]

export default function ParentHomePage() {
  return (
    <div className="p-8">
      <div className="mb-8">
        <p className="text-sm font-bold uppercase tracking-wide text-[#0f7b72]">Parent Portal</p>
        <h1 className="mt-2 text-3xl font-black text-gray-900">Family dashboard</h1>
        <p className="mt-2 max-w-2xl text-gray-500">A focused parent view for progress, payments, and messages.</p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {parentActions.map((item) => {
          const Icon = item.icon
          const card = (
            <Card className={`h-full transition ${item.href ? 'hover:shadow-md' : 'opacity-80'}`}>
              <CardContent className="p-5">
                <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-xl bg-[#0f7b72]/10 text-[#0f7b72]">
                  <Icon className="h-5 w-5" />
                </div>
                <div className="flex items-center justify-between gap-3">
                  <h2 className="font-black text-gray-900">{item.title}</h2>
                  <span className="rounded-full bg-gray-100 px-2.5 py-1 text-xs font-bold text-gray-600">{item.state}</span>
                </div>
                <p className="mt-2 text-sm leading-6 text-gray-500">{item.description}</p>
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

      <div className="mt-8 rounded-2xl border border-[#0f7b72]/15 bg-[#0f7b72]/5 p-6">
        <Users className="h-6 w-6 text-[#0f7b72]" />
        <h2 className="mt-4 text-lg font-black text-gray-900">Parent access is separate now</h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-gray-600">
          Parent accounts no longer see operator student management, guide planning, or scheduling administration.
        </p>
      </div>
    </div>
  )
}
