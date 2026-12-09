import { CheckCircle2 } from 'lucide-react'
import { SUBMISSION_CONFIRMATION_LABEL } from '@/lib/student-wayfinding'

export default function SubmissionConfirmationBadge({
  className = '',
}: {
  className?: string
}) {
  return (
    <div
      role="status"
      aria-label={SUBMISSION_CONFIRMATION_LABEL}
      className={`inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-[var(--emerald-tint)] px-3 py-1 text-xs font-semibold text-[var(--emerald-dark)] shadow-sm ${className}`}
    >
      <CheckCircle2 className="h-4 w-4 text-[var(--emerald)] shrink-0" aria-hidden="true" />
      <span>{SUBMISSION_CONFIRMATION_LABEL}</span>
    </div>
  )
}
