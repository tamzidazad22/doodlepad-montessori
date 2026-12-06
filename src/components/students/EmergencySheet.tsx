'use client'

import { useState } from 'react'
import {
  Printer,
  X,
  AlertTriangle,
  ShieldCheck,
  Phone,
  HeartPulse,
  ClipboardList,
  MapPin,
  Mail,
} from 'lucide-react'
import {
  hasMedicalAlert,
  formatConsentTimestamp,
  type EmergencySheetData,
  type EmergencySheetGuardian,
  type EmergencySheetContact,
} from '@/lib/emergency-sheet'

// Prints the per-learner State Compliance Emergency Sheet, and (in binder mode) a full packet per
// active learner with a page break between each, so a class prints as a multi-page field-trip
// binder. The print CSS hides all app chrome and shows only the document region, matching the
// visibility approach used by FieldTripEmergencySheet.
const PRINT_CSS = `
@media print {
  body * { visibility: hidden !important; }
  #emergency-sheet-print, #emergency-sheet-print * { visibility: visible !important; }
  #emergency-sheet-print {
    position: absolute;
    left: 0;
    top: 0;
    width: 100%;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  /* Each learner is a full 8.5"x11" page; break to a new page after every sheet but the last. */
  .emergency-sheet-page { break-after: page; page-break-after: always; }
  .emergency-sheet-page:last-child { break-after: auto; page-break-after: auto; }
  .emergency-sheet-page { break-inside: avoid; }
  @page { size: letter portrait; margin: 14mm; }
}
`

export type EmergencySheetSchool = {
  name: string
  logoUrl: string | null
  phone: string | null
  email: string | null
  address: string | null
  website: string | null
}

function Field({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div>
      <dt className="text-[11px] font-semibold uppercase tracking-wide text-[var(--slate)]">
        {label}
      </dt>
      <dd className="text-[13px] text-[var(--navy)]">{value && value.trim() ? value : '—'}</dd>
    </div>
  )
}

function GuardianBlock({
  title,
  guardian,
}: {
  title: string
  guardian: EmergencySheetGuardian | null
}) {
  return (
    <div className="rounded-[10px] border border-[var(--line)] p-3">
      <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-[var(--slate)]">
        {title}
      </p>
      {guardian ? (
        <div className="space-y-1">
          <p className="text-sm font-semibold text-[var(--navy)]">
            {guardian.name}
            {guardian.relationship ? (
              <span className="font-normal text-[var(--slate)]"> · {guardian.relationship}</span>
            ) : null}
          </p>
          <p className="flex items-center gap-1.5 text-[13px] text-[var(--navy)]">
            <Phone className="h-3.5 w-3.5 text-[var(--slate)]" aria-hidden />
            {guardian.phone || 'No phone on file'}
          </p>
          {guardian.email && (
            <p className="flex items-center gap-1.5 text-[13px] text-[var(--navy)]">
              <Mail className="h-3.5 w-3.5 text-[var(--slate)]" aria-hidden />
              {guardian.email}
            </p>
          )}
          {guardian.address && (
            <p className="flex items-start gap-1.5 text-[13px] text-[var(--navy)]">
              <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--slate)]" aria-hidden />
              {guardian.address}
            </p>
          )}
        </div>
      ) : (
        <p className="text-[13px] text-[var(--slate)]">Not on file</p>
      )}
    </div>
  )
}

function ContactList({ people }: { people: EmergencySheetContact[] }) {
  if (!people.length) return <p className="text-[13px] text-[var(--slate)]">None on file</p>
  return (
    <ul className="space-y-1">
      {people.map((p, i) => (
        <li key={i} className="text-[13px] text-[var(--navy)]">
          <span className="font-semibold">{p.name}</span>
          {p.relationship ? <span className="text-[var(--slate)]"> · {p.relationship}</span> : null}
          {p.phone ? <span> · {p.phone}</span> : null}
        </li>
      ))}
    </ul>
  )
}

function SectionHeading({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="mb-2 border-b border-[var(--line)] pb-1 text-[12px] font-bold uppercase tracking-wide text-[var(--navy)]">
      {children}
    </h3>
  )
}

/** One full-page compliance sheet for a single learner. */
function Sheet({ data, school }: { data: EmergencySheetData; school: EmergencySheetSchool }) {
  const alert = hasMedicalAlert(data)
  const m = data.medical
  const signedOn = formatConsentTimestamp(data.consent.signedAt)
  const ageLabel = data.age !== null ? `${data.age} yr${data.age === 1 ? '' : 's'}` : '—'

  return (
    <div className="emergency-sheet-page bg-white p-1 text-[var(--navy)]">
      {/* School brand header */}
      <header className="mb-4 flex items-center justify-between gap-4 border-b-2 border-[var(--navy)] pb-3">
        <div className="flex items-center gap-3">
          {school.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={school.logoUrl}
              alt=""
              className="h-12 w-12 rounded-lg object-contain"
            />
          ) : null}
          <div>
            <p className="text-lg font-bold text-[var(--navy)]">{school.name || 'School'}</p>
            <p className="text-[11px] text-[var(--slate)]">
              {[school.phone, school.email, school.website].filter(Boolean).join(' · ')}
            </p>
            {school.address && <p className="text-[11px] text-[var(--slate)]">{school.address}</p>}
          </div>
        </div>
        <div className="text-right">
          <p className="text-[11px] font-bold uppercase tracking-wide text-[var(--emerald-dark)]">
            State compliance
          </p>
          <p className="text-sm font-bold text-[var(--navy)]">Emergency sheet</p>
        </div>
      </header>

      {/* Learner profile */}
      <section className="mb-4 flex items-center gap-4">
        <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[var(--bg-soft)] text-xl font-bold text-[var(--slate)]">
          {data.photoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={data.photoUrl} alt="" className="h-full w-full object-cover" />
          ) : (
            data.fullName
              .split(' ')
              .map((p) => p[0])
              .slice(0, 2)
              .join('')
          )}
        </div>
        <dl className="grid flex-1 grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">
          <div className="col-span-2">
            <dt className="text-[11px] font-semibold uppercase tracking-wide text-[var(--slate)]">
              Learner
            </dt>
            <dd className="text-lg font-bold text-[var(--navy)]">
              {data.fullName}
              {data.preferredName && data.preferredName !== data.fullName ? (
                <span className="text-sm font-normal text-[var(--slate)]">
                  {' '}
                  (&ldquo;{data.preferredName}&rdquo;)
                </span>
              ) : null}
            </dd>
          </div>
          <Field label="Date of birth" value={data.birthDate} />
          <Field label="Age" value={ageLabel} />
          <Field label="Grade" value={data.grade} />
          <Field label="Classroom" value={data.classroom} />
        </dl>
      </section>

      {/* Medical & allergy alerts — highlighted box */}
      <section className="mb-4">
        <SectionHeading>
          <span className="inline-flex items-center gap-1.5">
            <HeartPulse className="h-3.5 w-3.5 text-red-600" aria-hidden />
            Medical &amp; allergy alerts
          </span>
        </SectionHeading>
        {alert ? (
          <div className="mb-2 rounded-[10px] border-2 border-red-500 bg-red-50 p-3">
            <p className="mb-1 flex items-center gap-1.5 text-[12px] font-extrabold uppercase tracking-wide text-red-700">
              <AlertTriangle className="h-4 w-4" aria-hidden />
              Medical alert
            </p>
            <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {m.allergies && (
                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-wide text-red-700">
                    Allergies
                  </dt>
                  <dd className="text-[13px] font-semibold text-red-800">{m.allergies}</dd>
                </div>
              )}
              {m.carriesEpipen && (
                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-wide text-red-700">
                    EpiPen
                  </dt>
                  <dd className="text-[13px] font-semibold text-red-800">
                    Carried{m.epipenLocation ? ` · ${m.epipenLocation}` : ''}
                  </dd>
                </div>
              )}
              {m.dailyMedications && (
                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-wide text-red-700">
                    Daily medications
                  </dt>
                  <dd className="text-[13px] text-red-800">{m.dailyMedications}</dd>
                </div>
              )}
              {m.dietaryRestrictions && (
                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-wide text-red-700">
                    Dietary restrictions
                  </dt>
                  <dd className="text-[13px] text-red-800">{m.dietaryRestrictions}</dd>
                </div>
              )}
              {m.medicalConditions && (
                <div className="sm:col-span-2">
                  <dt className="text-[11px] font-semibold uppercase tracking-wide text-red-700">
                    Medical conditions
                  </dt>
                  <dd className="text-[13px] text-red-800">{m.medicalConditions}</dd>
                </div>
              )}
            </dl>
          </div>
        ) : (
          <p className="mb-2 rounded-[10px] border border-[var(--line)] bg-[var(--bg-soft)] p-2.5 text-[13px] text-[var(--slate)]">
            No allergies, medications or dietary restrictions on file.
          </p>
        )}
        <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <Field
            label="Pediatrician"
            value={[m.pediatricianName, m.pediatricianPhone].filter(Boolean).join(' · ') || null}
          />
          <Field label="Hospital preference" value={m.hospitalPreference} />
        </dl>
      </section>

      {/* Guardian contacts */}
      <section className="mb-4">
        <SectionHeading>Guardian contacts</SectionHeading>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <GuardianBlock title="Primary guardian" guardian={data.primaryGuardian} />
          <GuardianBlock title="Secondary guardian" guardian={data.secondaryGuardian} />
        </div>
      </section>

      {/* Emergency contacts + pickups */}
      <section className="mb-4">
        <SectionHeading>Emergency contacts &amp; authorized pickups</SectionHeading>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-[10px] border border-[var(--line)] p-3">
            <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-[var(--slate)]">
              Emergency contacts
            </p>
            <ContactList people={data.emergencyContacts} />
          </div>
          <div className="rounded-[10px] border border-[var(--line)] p-3">
            <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-[var(--slate)]">
              Authorized pickups
            </p>
            <ContactList people={data.pickupPeople} />
          </div>
        </div>
      </section>

      {/* Signed consent / waiver */}
      <section>
        <SectionHeading>
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-[var(--emerald-dark)]" aria-hidden />
            Emergency medical care consent
          </span>
        </SectionHeading>
        <div className="rounded-[10px] border border-[var(--line)] bg-[var(--bg-soft)] p-3 text-[13px]">
          <p className="text-[var(--navy)]">
            {data.consent.emergencyCareAuthorized
              ? 'Staff are authorized to arrange emergency medical care if the family cannot be reached.'
              : 'Emergency medical care authorization is not on file for this learner.'}
          </p>
          <p className="mt-1.5 text-[var(--slate)]">
            Signed by{' '}
            <span className="font-semibold text-[var(--navy)]">
              {data.consent.signedBy || 'Not signed'}
            </span>
            {signedOn ? ` · ${signedOn}` : ''}
          </p>
        </div>
      </section>
    </div>
  )
}

export default function EmergencySheet({
  sheets,
  school,
  binder = false,
  triggerLabel,
  triggerClassName,
  triggerVariant = 'outline',
  open: controlledOpen,
  onOpenChange,
  hideTrigger,
}: {
  sheets: EmergencySheetData[]
  school: EmergencySheetSchool
  binder?: boolean
  triggerLabel?: string
  triggerClassName?: string
  triggerVariant?: 'primary' | 'outline'
  open?: boolean
  onOpenChange?: (open: boolean) => void
  hideTrigger?: boolean
}) {
  const [internalOpen, setInternalOpen] = useState(false)
  const isOpen = controlledOpen !== undefined ? controlledOpen : internalOpen
  const setIsOpen = (v: boolean) => {
    setInternalOpen(v)
    onOpenChange?.(v)
  }
  const label = triggerLabel ?? (binder ? 'Print field trip emergency binder' : 'Print emergency sheet')
  const title = binder ? 'Field trip emergency binder' : 'State compliance emergency sheet'
  const disabled = sheets.length === 0

  const triggerClasses =
    triggerClassName ??
    (triggerVariant === 'primary'
      ? 'inline-flex items-center gap-1.5 rounded-lg bg-[var(--navy)] px-3.5 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[var(--navy-hover)] disabled:opacity-40'
      : 'inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-white px-3.5 py-2 text-sm font-semibold text-[var(--navy)] shadow-sm transition-colors hover:bg-[var(--bg-soft)] disabled:opacity-40')

  return (
    <>
      {!hideTrigger && (
        <button type="button" onClick={() => setIsOpen(true)} disabled={disabled} className={triggerClasses}>
          {binder ? (
            <ClipboardList className="h-4 w-4 text-[var(--emerald-dark)]" aria-hidden />
          ) : (
            <Printer className="h-4 w-4" aria-hidden />
          )}
          {label}
        </button>
      )}

      {isOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={title}
          className="fixed inset-0 z-50 flex items-start justify-center overflow-auto bg-slate-900/50 p-4 print:bg-white print:p-0"
          onClick={() => setIsOpen(false)}
        >
          <div
            className="relative my-6 w-full max-w-3xl rounded-2xl bg-white p-6 shadow-2xl print:my-0 print:max-w-none print:rounded-none print:p-0 print:shadow-none"
            onClick={(e) => e.stopPropagation()}
          >
            <style>{PRINT_CSS}</style>

            <div className="mb-4 flex items-center justify-between gap-3 print:hidden">
              <div>
                <h2 className="text-lg font-bold text-[var(--navy)]">{title}</h2>
                <p className="text-sm text-[var(--slate)]">
                  {sheets.length} learner{sheets.length === 1 ? '' : 's'} · confidential
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  disabled={disabled}
                  className="inline-flex items-center gap-2 rounded-lg bg-[var(--navy)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--navy-hover)] disabled:opacity-40"
                >
                  <Printer className="h-4 w-4" aria-hidden />
                  Print
                </button>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  aria-label="Close"
                  className="rounded-md p-1.5 text-[var(--slate)] hover:bg-[var(--bg-soft)]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div id="emergency-sheet-print" className="space-y-8 print:space-y-0">
              {sheets.length === 0 ? (
                <p className="py-6 text-center text-[var(--slate)]">
                  No active learners to print yet.
                </p>
              ) : (
                sheets.map((data) => <Sheet key={data.id} data={data} school={school} />)
              )}
            </div>

            <p className="mt-4 text-[11px] text-[var(--slate)] print:hidden">
              Confidential — for emergency and supervision use only. Return to the school office after use.
            </p>
          </div>
        </div>
      )}
    </>
  )
}
