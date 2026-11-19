'use client'

import { useState } from 'react'
import { Printer, FileText, AlertTriangle, CheckCircle2, XCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import type { MaEecPacket, MaDesePacket } from '@/lib/licensing-report'
import { buildLicensingPacket, selectAgency } from '@/lib/licensing-report'
import type { CentralStudentRecord } from '@/lib/central-student-record'

// Isolates all app chrome during print so only the licensing packet is visible.
const PRINT_CSS = `
@media print {
  body * { visibility: hidden !important; }
  #licensing-packet-print, #licensing-packet-print * { visibility: visible !important; }
  #licensing-packet-print {
    position: absolute;
    left: 0;
    top: 0;
    width: 100%;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .licensing-page { break-after: page; page-break-after: always; }
  .licensing-page:last-child { break-after: auto; page-break-after: auto; }
  @page { size: letter portrait; margin: 16mm; }
}
`

function Row({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="grid grid-cols-[180px_1fr] gap-2 py-1.5 border-b border-[var(--line)] last:border-0">
      <dt className="text-[11px] font-semibold uppercase tracking-wide text-[var(--slate)] self-start pt-0.5">
        {label}
      </dt>
      <dd className="text-[13px] text-[var(--navy)]">{value?.trim() ? value : '—'}</dd>
    </div>
  )
}

function SectionHeader({ title }: { title: string }) {
  return (
    <h3 className="mt-5 mb-2 text-[11px] font-bold uppercase tracking-widest text-[var(--slate)] border-b-2 border-[var(--navy)] pb-1">
      {title}
    </h3>
  )
}

function EecPacketBody({ packet }: { packet: MaEecPacket }) {
  const s = packet.student
  const consent = packet.emergencyMedicalConsent
  const alert = packet.allergyMedicalAlert
  const dev = packet.developmentalRecord

  return (
    <div className="licensing-page space-y-1 text-sm">
      <div className="mb-4 rounded-[10px] bg-blue-50 border border-blue-200 px-4 py-2.5">
        <p className="text-[11px] font-bold uppercase tracking-wide text-blue-700">
          Massachusetts EEC — Early Education &amp; Care Compliance Packet
        </p>
        <p className="text-[11px] text-blue-600">
          Generated: {new Date(packet.generatedAt).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}
        </p>
      </div>

      <SectionHeader title="Student Information" />
      <dl>
        <Row label="Legal Name" value={s.legalName} />
        <Row label="Preferred Name" value={s.preferredName} />
        <Row label="Date of Birth" value={s.birthDate} />
        <Row label="Age" value={s.age !== null ? `${s.age} years` : null} />
        <Row label="Grade / Level" value={s.grade} />
        <Row label="Classroom" value={s.classroom} />
      </dl>

      <SectionHeader title={`Staff–Child Ratio (${packet.staffChildRatio.ageGroupLabel})`} />
      <dl>
        <Row label="Required Ratio" value={packet.staffChildRatio.requiredRatio} />
        <Row label="Regulation Ref." value={packet.staffChildRatio.regulationRef} />
      </dl>

      <SectionHeader title="Emergency Medical Consent" />
      <dl>
        <Row
          label="Emergency Care Authorized"
          value={consent.authorized ? 'Yes — authorized' : 'No — not authorized'}
        />
        <Row label="Signed By" value={consent.signedBy} />
        <Row label="Signed At" value={consent.signedAt ? new Date(consent.signedAt).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }) : null} />
        <Row label="Pediatrician" value={consent.pediatricianName} />
        <Row label="Pediatrician Phone" value={consent.pediatricianPhone} />
        <Row label="Hospital Preference" value={consent.hospitalPreference} />
      </dl>

      <SectionHeader title="Allergy / Medical Alert" />
      {alert.hasAlert && (
        <div className="mb-2 flex items-center gap-2 rounded-md border border-red-500 bg-red-50 px-3 py-2">
          <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" aria-hidden />
          <span className="text-[12px] font-semibold text-red-700">Medical alert on file</span>
        </div>
      )}
      <dl>
        <Row label="Allergies" value={alert.allergies} />
        <Row label="Dietary Restrictions" value={alert.dietaryRestrictions} />
        <Row label="Daily Medications" value={alert.dailyMedications} />
        <Row label="Medical Conditions" value={alert.medicalConditions} />
        <Row label="Carries EpiPen" value={alert.carriesEpipen ? 'Yes' : 'No'} />
        <Row label="EpiPen Location" value={alert.epipenLocation} />
      </dl>

      <SectionHeader title="Authorized Pickup List" />
      {packet.authorizedPickupList.length === 0 ? (
        <p className="text-[13px] text-[var(--slate)] italic">No authorized pickup contacts on file.</p>
      ) : (
        <dl>
          {packet.authorizedPickupList.map((p, i) => (
            <Row
              key={i}
              label={`${p.relationship || 'Contact'} ${i + 1}`}
              value={[p.name, p.phone].filter(Boolean).join(' · ')}
            />
          ))}
        </dl>
      )}

      <SectionHeader title="Developmental Record" />
      <dl>
        <Row label="Enrollment Date" value={dev.enrollmentDate} />
        <Row label="Primary Guardian" value={dev.primaryGuardianName} />
        <Row label="Guardian Phone" value={dev.primaryGuardianPhone} />
        <Row label="Guardian Email" value={dev.primaryGuardianEmail} />
        <Row label="Secondary Guardian" value={dev.secondaryGuardianName} />
        <Row label="Secondary Phone" value={dev.secondaryGuardianPhone} />
        <Row label="Notes" value={dev.notes} />
      </dl>
    </div>
  )
}

function DesePacketBody({ packet }: { packet: MaDesePacket }) {
  const s = packet.student
  const att = packet.attendanceEnrollment
  const acad = packet.academicProgressBaseline
  const health = packet.immunizationHealthVerification

  return (
    <div className="licensing-page space-y-1 text-sm">
      <div className="mb-4 rounded-[10px] bg-emerald-50 border border-emerald-200 px-4 py-2.5">
        <p className="text-[11px] font-bold uppercase tracking-wide text-emerald-700">
          Massachusetts DESE — Elementary &amp; Secondary Education Compliance Packet
        </p>
        <p className="text-[11px] text-emerald-600">
          Generated: {new Date(packet.generatedAt).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}
        </p>
      </div>

      <SectionHeader title="Student Information" />
      <dl>
        <Row label="Legal Name" value={s.legalName} />
        <Row label="Preferred Name" value={s.preferredName} />
        <Row label="Date of Birth" value={s.birthDate} />
        <Row label="Age" value={s.age !== null ? `${s.age} years` : null} />
        <Row label="Grade / Level" value={s.grade} />
        <Row label="Classroom" value={s.classroom} />
      </dl>

      <SectionHeader title={`Attendance & Enrollment (${att.regulationRef})`} />
      <dl>
        <Row label="Grade" value={att.grade} />
        <Row label="Enrollment Date" value={att.enrollmentDate} />
        <Row label="Primary Guardian" value={att.primaryGuardianName} />
        <Row label="Guardian Phone" value={att.primaryGuardianPhone} />
        <Row label="Guardian Email" value={att.primaryGuardianEmail} />
      </dl>

      <SectionHeader title={`Academic Progress Baseline (${acad.regulationRef})`} />
      <dl>
        <Row label="Grade Level" value={acad.grade} />
        <Row label="Notes" value={acad.notes} />
      </dl>

      <SectionHeader title={`Immunization & Health Verification (${health.regulationRef})`} />
      {health.hasAlert && (
        <div className="mb-2 flex items-center gap-2 rounded-md border border-red-500 bg-red-50 px-3 py-2">
          <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" aria-hidden />
          <span className="text-[12px] font-semibold text-red-700">Medical alert on file</span>
        </div>
      )}
      <dl>
        <Row label="Allergies" value={health.allergies} />
        <Row label="Medical Conditions" value={health.medicalConditions} />
        <Row label="Daily Medications" value={health.dailyMedications} />
        <Row label="Pediatrician" value={health.pediatricianName} />
        <Row label="Pediatrician Phone" value={health.pediatricianPhone} />
        <Row
          label="Emergency Care Authorized"
          value={health.consentAuthorized ? 'Yes — authorized' : 'No'}
        />
        <Row label="Consent Signed By" value={health.consentSignedBy} />
      </dl>
    </div>
  )
}

interface Props {
  record: CentralStudentRecord
  schoolToday: string
  studentName?: string
}

export default function StateLicensingPacket({ record, schoolToday, studentName }: Props) {
  const [open, setOpen] = useState(false)

  const agency = selectAgency(record.birthDate, schoolToday)
  const packet = buildLicensingPacket(record, schoolToday)

  const agencyLabel = agency === 'MA_EEC' ? 'MA EEC' : 'MA DESE'
  const agencyColor = agency === 'MA_EEC' ? 'text-blue-700' : 'text-emerald-700'

  const handlePrint = () => {
    window.print()
  }

  return (
    <>
      <Button
        size="sm"
        variant="outline"
        onClick={() => setOpen(true)}
        aria-label={`State licensing packet for ${studentName ?? 'student'}`}
      >
        <FileText className="mr-2 h-4 w-4" aria-hidden />
        State Licensing Packet
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5 text-[var(--navy)]" aria-hidden />
              State Licensing Packet
              <span className={`ml-1 text-sm font-semibold ${agencyColor}`}>({agencyLabel})</span>
            </DialogTitle>
          </DialogHeader>

          <style>{PRINT_CSS}</style>

          <div className="flex justify-between items-center border-b border-[var(--line)] pb-3 mb-2">
            <p className="text-sm text-[var(--slate)]">
              {studentName && <span className="font-medium text-[var(--navy)]">{studentName} · </span>}
              {agency === 'MA_EEC' ? 'Early Education & Care' : 'Elementary & Secondary Ed.'}
            </p>
            <Button size="sm" variant="outline" onClick={handlePrint} className="print:hidden">
              <Printer className="mr-2 h-4 w-4" aria-hidden />
              Print / Save PDF
            </Button>
          </div>

          <div id="licensing-packet-print">
            {packet.agency === 'MA_EEC' ? (
              <EecPacketBody packet={packet} />
            ) : (
              <DesePacketBody packet={packet} />
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}

/** Agency selector badge for the students list header. */
export function LicensingAgencyBadge({ birthDate, schoolToday }: { birthDate: string | null; schoolToday: string }) {
  const agency = selectAgency(birthDate, schoolToday)
  if (agency === 'MA_EEC') {
    return (
      <span className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700">
        <CheckCircle2 className="h-3 w-3" aria-hidden />
        MA EEC
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
      <CheckCircle2 className="h-3 w-3" aria-hidden />
      MA DESE
    </span>
  )
}
