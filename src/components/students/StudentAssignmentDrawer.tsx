'use client'

import React, { useState } from 'react'
import {
  X,
  MapPin,
  CheckCircle2,
  Video,
  Camera,
  FileText,
  Globe,
  ExternalLink,
  Sparkles,
  Eye,
  Building,
} from 'lucide-react'
import type { AuditChecklist } from '@/types/assignments'

export type AssignmentDrawerProps = {
  assignment: {
    id: string
    title: string
    className?: string
    subject?: string
    instructions?: string
    objectives?: string[]
    due_date?: string | null
    allow_peer_showcase?: boolean
    submission_types?: string[]
  }
  studentId?: string
  studentName?: string
  isOpen: boolean
  onClose: () => void
  onSubmitSuccess?: (submission: unknown) => void
  onOpenShowcase?: () => void
}

export default function StudentAssignmentDrawer({
  assignment,
  studentId,
  studentName,
  isOpen,
  onClose,
  onSubmitSuccess,
  onOpenShowcase,
}: AssignmentDrawerProps) {
  // Audit Checklist State
  const [locationName, setLocationName] = useState('')
  const [cityCountry, setCityCountry] = useState('')
  const [wheelchairAccess, setWheelchairAccess] = useState(false)
  const [tactilePaving, setTactilePaving] = useState(false)
  const [sensoryFriendly, setSensoryFriendly] = useState(false)
  const [multilingualSigns, setMultilingualSigns] = useState(false)
  const [freePublicAccess, setFreePublicAccess] = useState(false)

  // Media / Reflection State
  const [videoUrl, setVideoUrl] = useState('')
  const [photoUrl, setPhotoUrl] = useState('')
  const [reflectionText, setReflectionText] = useState('')

  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [submitSuccess, setSubmitSuccess] = useState(false)

  if (!isOpen) return null

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    setSubmitError(null)

    const auditChecklist: AuditChecklist = {
      location_name: locationName.trim(),
      city_country: cityCountry.trim(),
      wheelchair_access: Boolean(wheelchairAccess),
      tactile_paving: Boolean(tactilePaving),
      sensory_friendly: Boolean(sensoryFriendly),
      multilingual_signs: Boolean(multilingualSigns),
      free_public_access: Boolean(freePublicAccess),
    }

    const attachments = []
    if (photoUrl.trim()) {
      attachments.push({
        name: 'Community Site Photo',
        url: photoUrl.trim(),
        type: 'image/jpeg',
      })
    }
    if (videoUrl.trim()) {
      attachments.push({
        name: 'Accessibility Walkthrough Video',
        url: videoUrl.trim(),
        type: 'video',
      })
    }

    const payload = {
      submission_type: videoUrl ? 'recorded_video' : photoUrl ? 'photo_evidence' : 'text',
      content: reflectionText.trim(),
      attachments,
      video_url: videoUrl.trim() || undefined,
      audit_checklist: auditChecklist,
      studentId: studentId,
    }

    try {
      const res = await fetch(`/api/assignments/${assignment.id}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || 'Failed to submit community project.')
      }

      setSubmitSuccess(true)
      onSubmitSuccess?.(data.submission)
      setTimeout(() => {
        onClose()
      }, 1200)
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Submission failed.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className="relative flex max-h-[92vh] w-full max-w-2xl flex-col rounded-[14px] border border-slate-200 bg-white shadow-2xl">
        {/* Drawer Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                {assignment.className || 'Community Investigation'}
              </span>
              {assignment.allow_peer_showcase && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                  <Sparkles className="h-3 w-3" /> Peer Showcase Enabled
                </span>
              )}
            </div>
            <h2 className="text-base font-bold text-slate-900">{assignment.title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 space-y-5 overflow-y-auto p-6">
          {submitSuccess && (
            <div className="flex items-center gap-2 rounded-[11px] border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-800">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              Community audit submitted successfully! Your submission is saved to the Showcase.
            </div>
          )}

          {submitError && (
            <div className="rounded-[11px] border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-800">
              {submitError}
            </div>
          )}

          {/* Peer Showcase Banner */}
          {assignment.allow_peer_showcase && (
            <div className="flex items-center justify-between rounded-[11px] border border-emerald-100 bg-emerald-50/50 p-3">
              <div className="flex items-center gap-2 text-xs text-emerald-900">
                <Globe className="h-4 w-4 text-emerald-600" />
                <span>
                  This assignment is published to the <strong>Global Peer Showcase</strong>. Your classmates can see your audit and photos after submitting!
                </span>
              </div>
              {onOpenShowcase && (
                <button
                  type="button"
                  onClick={onOpenShowcase}
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-xs font-bold text-emerald-800 shadow-2xs hover:bg-emerald-50"
                >
                  <Eye className="h-3 w-3" /> View Gallery
                </button>
              )}
            </div>
          )}

          {/* Instructions */}
          {assignment.instructions && (
            <div className="rounded-[11px] border border-slate-100 bg-slate-50 p-3.5">
              <div className="text-[11px] font-bold text-slate-500 uppercase">Mission Prompt</div>
              <p className="mt-1 text-xs leading-relaxed text-slate-700">
                {assignment.instructions}
              </p>
            </div>
          )}

          {/* ----------------------------------------------------------------- */}
          {/* Interactive Community Accessibility Audit Template */}
          {/* ----------------------------------------------------------------- */}
          <div className="rounded-[12px] border border-slate-200 bg-white p-4 shadow-2xs">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-2.5">
              <Building className="h-4 w-4 text-[var(--navy)]" />
              <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                Community Accessibility Audit Checklist
              </h3>
            </div>

            <div className="mt-3.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Location / Public Facility Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Tokyo Metropolitan Central Library"
                  value={locationName}
                  onChange={(e) => setLocationName(e.target.value)}
                  className="mt-1 w-full rounded-[9px] border border-slate-200 px-3 py-1.5 text-xs text-slate-800 placeholder-slate-400 focus:border-slate-400 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  City & Country *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Tokyo, Japan or Toronto, Canada"
                  value={cityCountry}
                  onChange={(e) => setCityCountry(e.target.value)}
                  className="mt-1 w-full rounded-[9px] border border-slate-200 px-3 py-1.5 text-xs text-slate-800 placeholder-slate-400 focus:border-slate-400 focus:outline-hidden"
                />
              </div>
            </div>

            {/* Accessibility Checkboxes */}
            <div className="mt-4 space-y-2">
              <div className="text-[11px] font-bold text-slate-500 uppercase">
                Observed Accessibility Features:
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <label className="flex items-center gap-2 rounded-[9px] border border-slate-200 p-2 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={wheelchairAccess}
                    onChange={(e) => setWheelchairAccess(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-[var(--navy)] focus:ring-[var(--navy)]"
                  />
                  <span>Wheelchair Accessible Ramp / Entrance</span>
                </label>

                <label className="flex items-center gap-2 rounded-[9px] border border-slate-200 p-2 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tactilePaving}
                    onChange={(e) => setTactilePaving(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-[var(--navy)] focus:ring-[var(--navy)]"
                  />
                  <span>Tactile Ground Surface Paving</span>
                </label>

                <label className="flex items-center gap-2 rounded-[9px] border border-slate-200 p-2 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sensoryFriendly}
                    onChange={(e) => setSensoryFriendly(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-[var(--navy)] focus:ring-[var(--navy)]"
                  />
                  <span>Sensory-Friendly / Low-Stimulus Area</span>
                </label>

                <label className="flex items-center gap-2 rounded-[9px] border border-slate-200 p-2 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={multilingualSigns}
                    onChange={(e) => setMultilingualSigns(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-[var(--navy)] focus:ring-[var(--navy)]"
                  />
                  <span>Multilingual Signs / Wayfinding</span>
                </label>

                <label className="flex items-center gap-2 rounded-[9px] border border-slate-200 p-2 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer sm:col-span-2">
                  <input
                    type="checkbox"
                    checked={freePublicAccess}
                    onChange={(e) => setFreePublicAccess(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-[var(--navy)] focus:ring-[var(--navy)]"
                  />
                  <span>Free Public Access without Gating</span>
                </label>
              </div>
            </div>
          </div>

          {/* Media Links: Photo & Video Walkthrough */}
          <div className="space-y-3 rounded-[12px] border border-slate-200 bg-white p-4">
            <div className="text-xs font-bold text-slate-900 uppercase tracking-wider">
              Investigation Media & Evidence
            </div>

            <div>
              <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <Camera className="h-3.5 w-3.5 text-slate-500" /> Site Photo URL
              </label>
              <input
                type="url"
                placeholder="https://... (Image link of the entrance, ramps, or signs)"
                value={photoUrl}
                onChange={(e) => setPhotoUrl(e.target.value)}
                className="mt-1 w-full rounded-[9px] border border-slate-200 px-3 py-1.5 text-xs text-slate-800 placeholder-slate-400 focus:border-slate-400 focus:outline-hidden"
              />
            </div>

            <div>
              <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <Video className="h-3.5 w-3.5 text-slate-500" /> Video Walkthrough Link
              </label>
              <input
                type="url"
                placeholder="https://... (Loom, YouTube, Google Drive video walkthrough)"
                value={videoUrl}
                onChange={(e) => setVideoUrl(e.target.value)}
                className="mt-1 w-full rounded-[9px] border border-slate-200 px-3 py-1.5 text-xs text-slate-800 placeholder-slate-400 focus:border-slate-400 focus:outline-hidden"
              />
            </div>
          </div>

          {/* Reflection Text */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
              Student Reflection & Observations
            </label>
            <textarea
              rows={4}
              required
              placeholder="What surprised you about this facility's accessibility? How could the city or space improve access for elders, wheelchairs, or neurodivergent visitors?"
              value={reflectionText}
              onChange={(e) => setReflectionText(e.target.value)}
              className="mt-1.5 w-full rounded-[10px] border border-slate-200 p-3 text-xs leading-relaxed text-slate-800 placeholder-slate-400 focus:border-slate-400 focus:outline-hidden"
            />
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-[11px] border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-[11px] bg-[var(--navy)] px-6 py-2 text-xs font-bold text-white shadow-xs hover:bg-[var(--navy-hover)] disabled:opacity-50"
            >
              {submitting ? 'Submitting Audit...' : 'Submit Community Audit'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
