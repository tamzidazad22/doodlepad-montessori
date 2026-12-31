import Link from 'next/link'
import { PortalPage, ChildAvatar, EmptyNote } from '@/components/portal/PortalPage'
import {
  countUnansweredForms,
  getParentBase,
  isPolicyConsentRequired,
  loadAnnouncements,
  loadAttendance,
  loadInvoices,
} from '@/lib/parent-portal-server'
import ParentConsentGate from './ParentConsentGate'
import {
  attendanceSummary,
  attentionItems,
  greeting,
} from '@/lib/parent-view'
import { dayString } from '@/lib/billing'
import { formatMoney } from '@/lib/grades'
import { RichContentRenderer } from '@/components/ui/RichContentRenderer'

function Fact({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-0.5 sm:grid-cols-[110px_1fr] sm:gap-3">
      <dt className="text-xs font-bold uppercase tracking-[0.08em] text-[var(--slate-light)] sm:pt-0.5">
        {name}
      </dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </div>
  )
}

/** The parent's home: what needs doing, then a short card for each child. */
export default async function ParentHome() {
  const base = await getParentBase()
  const requiresConsent = isPolicyConsentRequired(base.schoolIds[0] ?? '', base.moduleVisibility)
  const needsConsent = requiresConsent && !base.policiesConsentedAt
  const now = new Date()
  const showBilling =
    base.moduleVisibility.billing !== false &&
    base.moduleVisibility['billing.tuition_invoicing'] !== false
  const [attendance, unansweredForms, invoices, announcements] =
    await Promise.all([
      loadAttendance(base),
      countUnansweredForms(base),
      showBilling || base.awaiting.length > 0 ? loadInvoices(base) : Promise.resolve([]),
      loadAnnouncements(base, 5),
    ])
  const todo = attentionItems({ unansweredForms, invoices: showBilling ? invoices : [], today: dayString(now) })
  const note = announcements[0]

  const showFeed =
    base.moduleVisibility.feed !== false &&
    base.moduleVisibility['feed.classroom_moments'] !== false
  const showCommunication =
    base.moduleVisibility.communication !== false &&
    base.moduleVisibility['communication.broadcast_alerts'] !== false
  const showAttendance =
    base.moduleVisibility.attendance !== false &&
    base.moduleVisibility['attendance.student_roster'] !== false &&
    base.moduleVisibility['attendance.daily_roster'] !== false

  return (
    <ParentConsentGate needsConsent={needsConsent} schoolName={base.schoolName}>
    <PortalPage
      title={greeting(now.getHours())}
      subtitle={now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}
    >
      {base.awaiting.length > 0 && (
        <section aria-label="Complete admission" className="mb-9">
          <h2 className="mb-1 text-lg font-extrabold text-[var(--navy)]">Complete admission</h2>
          <p className="mb-4 max-w-2xl text-sm leading-6 text-[var(--slate)]">
            {base.awaiting.length === 1 ? `${base.awaiting[0].first_name} joins` : 'Your children join'} {base.school.name || 'the school'} once
            the one-time admission fee is paid. Their updates and login open right after.
          </p>
          <div className="grid gap-3">
            {base.awaiting.map((child) => (
              <article
                key={child.id}
                className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-[13px] border border-[var(--line)] bg-white px-5 py-4 shadow-sm"
              >
                <div className="min-w-0 flex-1 basis-48">
                  <h3 className="font-extrabold text-[var(--navy)]">
                    {child.first_name} {child.last_name}
                  </h3>
                  <p className="text-sm text-[var(--slate)]">
                    {child.grade_level ? `${child.grade_level} · ` : ''}
                    {child.invoice
                      ? `Admission fee ${formatMoney(child.invoice.amount, child.invoice.currency)}${child.invoice.due_date ? ` · due ${new Date(`${child.invoice.due_date}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}` : ''}`
                      : 'The school has not sent the admission invoice yet. Contact them if you were expecting it.'}
                  </p>
                </div>
                {child.invoice && (
                  <Link
                    href="/parents/billing"
                    className="rounded-[10px] bg-[var(--navy)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--navy-hover)]"
                  >
                    Pay admission fee
                  </Link>
                )}
              </article>
            ))}
          </div>
        </section>
      )}
      {todo.length > 0 && (
        <section
          aria-label="Needs your attention"
          className="mb-9 rounded-[13px] bg-amber-50 px-5 py-1 ring-1 ring-amber-200"
        >
          {todo.map((item, i) => (
            <div
              key={item.key}
              className={`flex flex-wrap items-center gap-x-4 gap-y-2 py-3.5 ${i > 0 ? 'border-t border-amber-200' : ''}`}
            >
              <p className="min-w-0 flex-1 text-sm font-semibold text-[var(--navy)]">
                {item.text}
                <span className="font-medium text-[var(--slate)]"> · {item.note}</span>
              </p>
              <Link
                href={item.href}
                className={`rounded-[10px] px-3.5 py-2 text-sm font-semibold ${item.primary ? 'bg-[var(--navy)] text-white hover:bg-[var(--navy-hover)]' : 'border border-[var(--line)] bg-white text-[var(--navy)] hover:bg-[var(--bg-soft)]'}`}
              >
                {item.action}
              </Link>
            </div>
          ))}
        </section>
      )}
      {todo.length === 0 && base.children.length > 0 && base.awaiting.length === 0 && (
        <p className="mb-9 flex items-center gap-2 text-sm font-semibold text-[var(--emerald-dark)]">
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.6">
            <path d="M20 6L9 17l-5-5" />
          </svg>
          You’re all caught up.
        </p>
      )}

      {base.children.length === 0 && base.awaiting.length > 0 ? null : base.children.length === 0 ? (
        <EmptyNote>
          <b className="mb-1 block text-[var(--navy)]">No children added yet</b>
          Add your children to see their attendance and updates here.
          <div className="mt-4">
            <Link
              href="/parents/family"
              className="rounded-[10px] bg-[var(--navy)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--navy-hover)]"
            >
              Add a child
            </Link>
          </div>
        </EmptyNote>
      ) : (
        <section aria-label="Your children" className="grid gap-4">
          {base.children.map((child, index) => {
            const att = attendanceSummary(attendance, child.id)
            return (
              <article
                key={child.id}
                className="rounded-[13px] border border-[var(--line)] bg-white p-4 shadow-sm sm:p-5 md:px-6 md:py-5"
              >
                <div className="flex items-center gap-3.5">
                  <ChildAvatar first={child.first_name} last={child.last_name} index={index} />
                  <div className="min-w-0">
                    <h2 className="text-lg font-extrabold text-[var(--navy)]">{child.first_name}</h2>
                    <p className="truncate text-sm text-[var(--slate)]">
                      {[child.grade_level, child.teachers.length ? child.teachers.join(', ') : null]
                        .filter(Boolean)
                        .join(' · ') ||
                        child.className ||
                        'Learner'}
                    </p>
                  </div>
                </div>
                <dl className="mt-5 grid gap-4 text-sm">
                  {showAttendance && (
                    <Fact name="Attendance">
                      {att.total ? (
                        <>
                          <b>
                            {att.attended} of {att.total}
                          </b>{' '}
                          recent days
                        </>
                      ) : (
                        <span className="text-[var(--slate)]">Not recorded yet</span>
                      )}
                    </Fact>
                  )}
                </dl>
                {showFeed && (
                  <div className="mt-5 border-t border-[var(--line)] pt-3.5 flex flex-wrap gap-2.5">
                    {showFeed && (
                      <Link
                        href={`/parents/feed?child=${child.id}`}
                        className="inline-flex items-center gap-1.5 rounded-[10px] bg-[var(--navy)] px-3.5 py-2 text-sm font-semibold text-white hover:bg-[var(--navy-hover)] shadow-xs"
                      >
                        View daily feed &amp; moments
                        <span aria-hidden="true">→</span>
                      </Link>
                    )}
                  </div>
                )}
              </article>
            )
          })}
        </section>
      )}

      {note && showCommunication && (
        <div className="mt-8 rounded-[13px] border border-[var(--line)] bg-white p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-sm mb-2">
            <span>
              <b>From the school:</b> <span className="font-semibold text-[var(--navy)]">{note.title}</span>
            </span>
            <Link
              href="/parents/messages"
              className="text-[13px] font-semibold text-[var(--slate)] hover:text-[var(--navy)] hover:underline"
            >
              All messages
            </Link>
          </div>
          <RichContentRenderer content={note.body} compact />
        </div>
      )}
    </PortalPage>
    </ParentConsentGate>
  )
}
