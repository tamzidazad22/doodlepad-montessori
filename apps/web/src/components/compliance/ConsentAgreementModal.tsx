'use client'

import { X } from 'lucide-react'

type Props = {
  open: boolean
  onClose: () => void
}

export default function ConsentAgreementModal({ open, onClose }: Props) {
  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div
        className="flex w-full max-w-2xl flex-col rounded-[13px] border border-[var(--line)] bg-white px-7 py-7 shadow-lg"
        style={{ maxHeight: '85vh' }}
        role="dialog"
        aria-modal="true"
        aria-labelledby="consent-agreement-title"
      >
        {/* Top Header Row */}
        <div className="flex items-center justify-between pb-2">
          <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
            Platform Standard Policy · Read-Only Reference
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <h2 id="consent-agreement-title" className="shrink-0 text-lg font-extrabold text-[var(--navy)]">
          Doodlepad Student Privacy &amp; Educational Safety Notice
        </h2>
        <p className="mt-1 shrink-0 text-xs font-medium text-slate-500">
          Standard platform-wide agreement signed by enrolled parents and legal guardians.
        </p>
        <p className="mt-2 shrink-0 text-sm leading-6 text-[var(--slate)]">
          Welcome to Doodlepad. Your educational institution utilizes Doodlepad as a closed, secure
          digital learning platform for interactive whiteboards, supervised video sessions, curriculum
          delivery, and student progress portfolios. This notice informs you of Doodlepad&apos;s data
          privacy safeguards, compliance protections, and mutual terms of use.
        </p>

        {/* Scrollable Agreement Content */}
        <div className="mt-4 min-h-0 flex-1 overflow-y-auto rounded-lg border border-[var(--line)] bg-[var(--bg)] px-5 py-4 text-sm leading-relaxed">
          <h3 className="mb-2 mt-0 font-bold text-[var(--navy)]">
            1. Purpose-Limited Educational Use (No Commercialization or Ads)
          </h3>
          <ul className="ml-1 list-none space-y-1.5 text-[var(--slate)]">
            <li className="flex gap-2">
              <span className="mt-0.5 shrink-0">•</span>
              <span>
                Doodlepad collects and processes only data strictly necessary for school operations
                and classroom instruction (such as student first name/identifier, enrolled
                grade/cohort, attendance logs, and completed assignments).
              </span>
            </li>
            <li className="flex gap-2">
              <span className="mt-0.5 shrink-0">•</span>
              <span>
                Student personal information is never sold, rented, monetized, or disclosed to
                commercial entities.
              </span>
            </li>
            <li className="flex gap-2">
              <span className="mt-0.5 shrink-0">•</span>
              <span>
                Doodlepad does not display commercial advertising, track students across external
                websites, or build behavioral marketing profiles.
              </span>
            </li>
          </ul>

          <h3 className="mb-2 mt-5 font-bold text-[var(--navy)]">
            2. Children&apos;s Privacy Standards (COPPA &amp; FERPA Compliance)
          </h3>
          <ul className="ml-1 list-none space-y-1.5 text-[var(--slate)]">
            <li className="flex gap-2">
              <span className="mt-0.5 shrink-0">•</span>
              <span>
                In alignment with the Children&apos;s Online Privacy Protection Act (COPPA) and the
                Family Educational Rights and Privacy Act (FERPA), Doodlepad operates as an
                authorized educational service provider under the direct supervision and direction of
                your school.
              </span>
            </li>
            <li className="flex gap-2">
              <span className="mt-0.5 shrink-0">•</span>
              <span>
                All student records, whiteboard drawings, and assessment data are protected using
                industry-standard TLS encryption in transit and AES-256 encryption at rest.
              </span>
            </li>
            <li className="flex gap-2">
              <span className="mt-0.5 shrink-0">•</span>
              <span>
                Student information is accessible solely to authorized educators at your
                student&apos;s school, system administrators, and verified parents/guardians.
              </span>
            </li>
          </ul>

          <h3 className="mb-2 mt-5 font-bold text-[var(--navy)]">
            3. Interactive Whiteboards, Video Sessions &amp; Media Consent
          </h3>
          <ul className="ml-1 list-none space-y-1.5 text-[var(--slate)]">
            <li className="flex gap-2">
              <span className="mt-0.5 shrink-0">•</span>
              <span>
                <strong className="font-semibold text-[var(--navy)]">Teacher-Gated Live Sessions:</strong>{' '}
                All interactive whiteboards and virtual classrooms require active educator presence.
                Students cannot enter unmoderated virtual rooms, and sessions immediately terminate
                for all participants when the educator concludes the class.
              </span>
            </li>
            <li className="flex gap-2">
              <span className="mt-0.5 shrink-0">•</span>
              <span>
                <strong className="font-semibold text-[var(--navy)]">Audio, Video &amp; Screen Content:</strong>{' '}
                When participating in virtual classes or hands-on projects, students may transmit
                audio, video, camera snapshots, or canvas drawings. These feeds are transmitted
                securely solely for live instruction and teacher review.
              </span>
            </li>
            <li className="flex gap-2">
              <span className="mt-0.5 shrink-0">•</span>
              <span>
                <strong className="font-semibold text-[var(--navy)]">Artificial Intelligence Protection:</strong>{' '}
                Any instructional AI features provided on Doodlepad are constrained to educational
                prompts and lesson scaffolding. Student submissions, drawings, and personal work are
                NEVER used to train public or third-party commercial AI foundation models.
              </span>
            </li>
          </ul>

          <h3 className="mb-2 mt-5 font-bold text-[var(--navy)]">
            4. Student Code of Conduct &amp; Collaborative Etiquette
          </h3>
          <ul className="ml-1 list-none space-y-1.5 text-[var(--slate)]">
            <li className="flex gap-2">
              <span className="mt-0.5 shrink-0">•</span>
              <span>
                Doodlepad provides shared creative canvases for peer collaboration. Students are
                expected to adhere to their school&apos;s behavioral code of conduct.
              </span>
            </li>
            <li className="flex gap-2">
              <span className="mt-0.5 shrink-0">•</span>
              <span>
                Doodlepad and your school reserve the right to temporarily freeze canvas access,
                lock individual drawing desks, or remove session access if disruptive or
                inappropriate content is transmitted.
              </span>
            </li>
          </ul>

          <h3 className="mb-2 mt-5 font-bold text-[var(--navy)]">
            5. Account Security &amp; Guardian Responsibilities
          </h3>
          <ul className="ml-1 list-none space-y-1.5 text-[var(--slate)]">
            <li className="flex gap-2">
              <span className="mt-0.5 shrink-0">•</span>
              <span>
                Guardians are responsible for maintaining the confidentiality of their portal login
                credentials and supervising younger learners during home-based digital activities.
              </span>
            </li>
            <li className="flex gap-2">
              <span className="mt-0.5 shrink-0">•</span>
              <span>
                Please ensure your student accesses Doodlepad from a supported, secure browser and
                does not share quick-access codes or meeting links with unauthorized third parties.
              </span>
            </li>
          </ul>

          <h3 className="mb-2 mt-5 font-bold text-[var(--navy)]">
            6. Parental Rights, Inspection &amp; Revocation
          </h3>
          <ul className="ml-1 list-none space-y-1.5 text-[var(--slate)]">
            <li className="flex gap-2">
              <span className="mt-0.5 shrink-0">•</span>
              <span>
                As a parent or legal guardian, you maintain the right to inspect the digital work
                and educational records stored in your student&apos;s portfolio.
              </span>
            </li>
            <li className="flex gap-2">
              <span className="mt-0.5 shrink-0">•</span>
              <span>
                You may request corrections or revoke consent for digital platform participation at
                any time by contacting your school&apos;s administrator. Upon receiving a
                school-verified request, Doodlepad will securely archive or permanently purge the
                student&apos;s profile and associated media.
              </span>
            </li>
          </ul>

          <div className="mt-5 rounded-lg border border-[var(--line)] bg-white p-3.5 text-xs text-[var(--slate)]">
            <p className="mb-1 font-semibold text-[var(--navy)]">Guardian Acknowledgment</p>
            By signing this notice, guardians confirm they are the parent or legal guardian of an
            enrolled student and grant consent for participation on Doodlepad.
          </div>
        </div>

        {/* Footer */}
        <div className="mt-5 flex shrink-0 flex-col gap-3 border-t border-[var(--line)] pt-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-slate-500">
            This standard institutional agreement is managed at the platform level and cannot be modified by school operators.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="rounded-[9px] bg-[var(--navy)] px-4 py-2 text-xs font-bold text-white hover:bg-[var(--navy-hover)]"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  )
}
