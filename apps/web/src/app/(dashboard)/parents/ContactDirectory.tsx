'use client'

import React, { useId, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  Search,
  X,
  Mail,
  Phone,
  MessageSquare,
  Users,
  GraduationCap,
  Briefcase,
  Layers,
  ChevronRight,
  Filter,
} from 'lucide-react'

export type DirectoryFamily = {
  id: string
  studentId: string
  studentName: string
  gradeLevel?: string | null
  className?: string | null
  classId?: string | null
  programId?: string | null
  programName?: string | null
  parentName: string
  email: string
  phone?: string | null
  secondaryParentName?: string | null
  secondaryEmail?: string | null
  secondaryPhone?: string | null
  emergencyContactName?: string | null
  emergencyContactPhone?: string | null
  userId?: string | null
}

export type DirectoryStaff = {
  id: string
  name: string
  email: string
  phone?: string | null
  role: string
  title?: string | null
  status: string
  classes: Array<{ id: string; name: string; programId?: string | null; programName?: string | null }>
  userId?: string | null
}

export type DirectoryProgram = {
  id: string
  name: string
}

interface Props {
  families: DirectoryFamily[]
  staff: DirectoryStaff[]
  programs: DirectoryProgram[]
  isMultiProgramEnabled: boolean
}

type SegmentTab = 'all' | 'families' | 'staff'

export default function ContactDirectory({
  families,
  staff,
  programs,
  isMultiProgramEnabled,
}: Props) {
  const uid = useId()
  const [search, setSearch] = useState('')
  const [selectedProgramId, setSelectedProgramId] = useState<string>('all')
  const [activeTab, setActiveTab] = useState<SegmentTab>('all')

  // Normalise search query
  const query = search.trim().toLowerCase()

  // Filter families by program and search
  const filteredFamilies = useMemo(() => {
    return families.filter((f) => {
      // Program filter
      if (selectedProgramId !== 'all') {
        if (f.programId !== selectedProgramId) return false
      }

      // Search filter
      if (!query) return true

      const studentMatch = f.studentName.toLowerCase().includes(query)
      const parentMatch = f.parentName.toLowerCase().includes(query)
      const secondaryParentMatch = (f.secondaryParentName || '').toLowerCase().includes(query)
      const emailMatch = f.email.toLowerCase().includes(query)
      const secondaryEmailMatch = (f.secondaryEmail || '').toLowerCase().includes(query)
      const phoneMatch = (f.phone || '').replace(/\D/g, '').includes(query.replace(/\D/g, ''))
      const secondaryPhoneMatch = (f.secondaryPhone || '').replace(/\D/g, '').includes(query.replace(/\D/g, ''))
      const emergencyMatch =
        (f.emergencyContactName || '').toLowerCase().includes(query) ||
        (f.emergencyContactPhone || '').replace(/\D/g, '').includes(query.replace(/\D/g, ''))
      const classMatch = (f.className || '').toLowerCase().includes(query)
      const gradeMatch = (f.gradeLevel || '').toLowerCase().includes(query)
      const programMatch = (f.programName || '').toLowerCase().includes(query)

      return (
        studentMatch ||
        parentMatch ||
        secondaryParentMatch ||
        emailMatch ||
        secondaryEmailMatch ||
        phoneMatch ||
        secondaryPhoneMatch ||
        emergencyMatch ||
        classMatch ||
        gradeMatch ||
        programMatch
      )
    })
  }, [families, selectedProgramId, query])

  // Filter staff by program and search
  const filteredStaff = useMemo(() => {
    return staff.filter((s) => {
      // Program filter
      if (selectedProgramId !== 'all') {
        const hasProgramClass = s.classes.some((c) => c.programId === selectedProgramId)
        if (!hasProgramClass) return false
      }

      // Search filter
      if (!query) return true

      const nameMatch = s.name.toLowerCase().includes(query)
      const emailMatch = s.email.toLowerCase().includes(query)
      const phoneMatch = (s.phone || '').replace(/\D/g, '').includes(query.replace(/\D/g, ''))
      const titleMatch = (s.title || '').toLowerCase().includes(query)
      const roleMatch = s.role.toLowerCase().includes(query)
      const classMatch = s.classes.some(
        (c) =>
          c.name.toLowerCase().includes(query) ||
          (c.programName || '').toLowerCase().includes(query)
      )

      return nameMatch || emailMatch || phoneMatch || titleMatch || roleMatch || classMatch
    })
  }, [staff, selectedProgramId, query])

  const totalFilteredCount = filteredFamilies.length + filteredStaff.length
  const hasFiltersActive = query.length > 0 || selectedProgramId !== 'all'

  return (
    <div className="space-y-5 font-[var(--font-jakarta)]">
      {/* Search and Filters Bar */}
      <div className="flex flex-col gap-3 rounded-[12px] border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        {/* Search Input */}
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            id={`${uid}-search`}
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search students, parents, guides, emails, phones..."
            aria-label="Search directory"
            className="w-full rounded-[7px] border border-[#CBD5E1] bg-white py-2 pl-9 pr-8 text-sm text-[#0F172A] placeholder:text-slate-400 focus-visible:border-[#0F172A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#0F172A]"
              aria-label="Clear search"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Multi-Program Filter Dropdown (ONLY shown when multi-program is enabled) */}
        {isMultiProgramEnabled && (
          <div className="flex items-center gap-2 sm:w-auto">
            <Filter className="h-4 w-4 text-slate-400 shrink-0" aria-hidden="true" />
            <label htmlFor={`${uid}-program-select`} className="sr-only">
              Filter by program
            </label>
            <select
              id={`${uid}-program-select`}
              value={selectedProgramId}
              onChange={(e) => setSelectedProgramId(e.target.value)}
              className="w-full sm:w-48 rounded-[7px] border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] focus-visible:border-[#0F172A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]"
            >
              <option value="all">All Programs</option>
              {programs.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Segment Filter Tabs */}
      <div role="tablist" aria-label="Directory segments" className="relative flex gap-1 border-b border-[#E2E8F0]">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'all'}
          onClick={() => setActiveTab('all')}
          className={`-mb-px inline-flex items-center gap-2 rounded-t-[6px] border-b-2 px-4 py-3 text-sm transition-all ${
            activeTab === 'all'
              ? 'border-[#10B981] bg-transparent font-bold text-[#0F172A]'
              : 'border-transparent font-semibold text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
          }`}
        >
          <Users className="h-4 w-4" aria-hidden="true" />
          <span>All contacts</span>
          <span
            className={`inline-flex items-center justify-center rounded-[4px] px-1.5 py-0.5 text-[11px] font-bold ${
              activeTab === 'all' ? 'bg-[#ECFDF5] text-[#0E9E72]' : 'bg-[#F1F5F9] text-[#64748B]'
            }`}
          >
            {totalFilteredCount}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'families'}
          onClick={() => setActiveTab('families')}
          className={`-mb-px inline-flex items-center gap-2 rounded-t-[6px] border-b-2 px-4 py-3 text-sm transition-all ${
            activeTab === 'families'
              ? 'border-[#10B981] bg-transparent font-bold text-[#0F172A]'
              : 'border-transparent font-semibold text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
          }`}
        >
          <GraduationCap className="h-4 w-4" aria-hidden="true" />
          <span>Enrolled Families</span>
          <span
            className={`inline-flex items-center justify-center rounded-[4px] px-1.5 py-0.5 text-[11px] font-bold ${
              activeTab === 'families' ? 'bg-[#ECFDF5] text-[#0E9E72]' : 'bg-[#F1F5F9] text-[#64748B]'
            }`}
          >
            {filteredFamilies.length}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'staff'}
          onClick={() => setActiveTab('staff')}
          className={`-mb-px inline-flex items-center gap-2 rounded-t-[6px] border-b-2 px-4 py-3 text-sm transition-all ${
            activeTab === 'staff'
              ? 'border-[#10B981] bg-transparent font-bold text-[#0F172A]'
              : 'border-transparent font-semibold text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
          }`}
        >
          <Briefcase className="h-4 w-4" aria-hidden="true" />
          <span>Staff &amp; Guides</span>
          <span
            className={`inline-flex items-center justify-center rounded-[4px] px-1.5 py-0.5 text-[11px] font-bold ${
              activeTab === 'staff' ? 'bg-[#ECFDF5] text-[#0E9E72]' : 'bg-[#F1F5F9] text-[#64748B]'
            }`}
          >
            {filteredStaff.length}
          </span>
        </button>
      </div>

      {/* Empty State */}
      {((activeTab === 'all' && totalFilteredCount === 0) ||
        (activeTab === 'families' && filteredFamilies.length === 0) ||
        (activeTab === 'staff' && filteredStaff.length === 0)) && (
        <div className="rounded-[12px] border border-slate-200 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
            <Users className="h-6 w-6" />
          </div>
          <h3 className="mt-3 text-base font-bold text-[#0F172A]">No contacts found</h3>
          <p className="mt-1 text-sm text-[#64748B]">
            {hasFiltersActive
              ? 'No contacts match your current search criteria or program filter.'
              : 'There are no active contacts in this directory segment.'}
          </p>
          {hasFiltersActive && (
            <button
              type="button"
              onClick={() => {
                setSearch('')
                setSelectedProgramId('all')
              }}
              className="mt-4 inline-flex items-center gap-1.5 rounded-[7px] border border-[#0F172A] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] hover:bg-slate-50"
            >
              <X className="h-3.5 w-3.5" />
              Reset filters
            </button>
          )}
        </div>
      )}

      {/* Directory Content List */}
      <div className="space-y-6">
        {/* Enrolled Families Section */}
        {(activeTab === 'all' || activeTab === 'families') && filteredFamilies.length > 0 && (
          <div className="space-y-3">
            {activeTab === 'all' && (
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
                  Enrolled Families ({filteredFamilies.length})
                </h3>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {filteredFamilies.map((family) => {
                const messageHref = `/parents?to=${encodeURIComponent(family.userId || family.id)}`

                return (
                  <div
                    key={`${family.id}-${family.studentId}`}
                    className="flex flex-col justify-between rounded-[12px] border border-slate-200 bg-white p-4 shadow-sm transition-all hover:border-slate-300 hover:shadow-md"
                  >
                    <div className="space-y-3">
                      {/* Student Header */}
                      <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-2.5">
                        <div className="min-w-0">
                          <h4 className="truncate text-base font-bold text-[#0F172A]">
                            {family.studentName}
                          </h4>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-[#64748B]">
                            {family.gradeLevel && <span>{family.gradeLevel}</span>}
                            {family.gradeLevel && family.className && <span>•</span>}
                            {family.className && (
                              <span className="truncate font-medium text-slate-700">
                                {family.className}
                              </span>
                            )}
                          </div>
                        </div>

                        {family.programName && (
                          <span className="shrink-0 rounded-[5px] border border-[#10B981]/30 bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#0E9E72]">
                            {family.programName}
                          </span>
                        )}
                      </div>

                      {/* Parent / Guardian Contact Details */}
                      <div className="space-y-2 text-xs">
                        {/* Primary Parent */}
                        <div className="space-y-1">
                          <p className="font-semibold text-[#0F172A]">{family.parentName}</p>
                          <div className="space-y-1">
                            {family.email && (
                              <a
                                href={`mailto:${family.email}`}
                                className="flex items-center gap-1.5 text-slate-600 hover:text-[#10B981]"
                              >
                                <Mail className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                                <span className="truncate">{family.email}</span>
                              </a>
                            )}
                            {family.phone && (
                              <a
                                href={`tel:${family.phone}`}
                                className="flex items-center gap-1.5 text-slate-600 hover:text-[#10B981]"
                              >
                                <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                                <span>{family.phone}</span>
                              </a>
                            )}
                          </div>
                        </div>

                        {/* Secondary Parent / Guardian (if present) */}
                        {family.secondaryParentName && (
                          <div className="border-t border-dashed border-slate-100 pt-2 space-y-1">
                            <p className="font-semibold text-[#0F172A]">{family.secondaryParentName}</p>
                            <div className="space-y-1">
                              {family.secondaryEmail && (
                                <a
                                  href={`mailto:${family.secondaryEmail}`}
                                  className="flex items-center gap-1.5 text-slate-600 hover:text-[#10B981]"
                                >
                                  <Mail className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                                  <span className="truncate">{family.secondaryEmail}</span>
                                </a>
                              )}
                              {family.secondaryPhone && (
                                <a
                                  href={`tel:${family.secondaryPhone}`}
                                  className="flex items-center gap-1.5 text-slate-600 hover:text-[#10B981]"
                                >
                                  <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                                  <span>{family.secondaryPhone}</span>
                                </a>
                              )}
                            </div>
                          </div>
                        )}

                        {/* Emergency Contact Note */}
                        {family.emergencyContactName && (
                          <p className="border-t border-dashed border-slate-100 pt-1.5 text-[11px] text-slate-500">
                            Emergency:{' '}
                            <span className="font-medium text-[#0F172A]">
                              {family.emergencyContactName}
                            </span>
                            {family.emergencyContactPhone && ` (${family.emergencyContactPhone})`}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Action Bar */}
                    <div className="mt-4 border-t border-slate-100 pt-3">
                      <Link
                        href={messageHref}
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-[7px] border border-slate-200 bg-white py-1.5 text-xs font-semibold text-[#0F172A] transition-colors hover:border-[#0F172A] hover:bg-slate-50"
                      >
                        <MessageSquare className="h-3.5 w-3.5 text-[#10B981]" />
                        Message
                      </Link>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* Staff & Guides Section */}
        {(activeTab === 'all' || activeTab === 'staff') && filteredStaff.length > 0 && (
          <div className="space-y-3">
            {activeTab === 'all' && (
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
                  Staff &amp; Guides ({filteredStaff.length})
                </h3>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {filteredStaff.map((member) => {
                const messageHref = `/parents?to=${encodeURIComponent(member.userId || member.id)}`

                return (
                  <div
                    key={member.id}
                    className="flex flex-col justify-between rounded-[12px] border border-slate-200 bg-white p-4 shadow-sm transition-all hover:border-slate-300 hover:shadow-md"
                  >
                    <div className="space-y-3">
                      {/* Staff Header */}
                      <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-2.5">
                        <div className="min-w-0">
                          <h4 className="truncate text-base font-bold text-[#0F172A]">
                            {member.name}
                          </h4>
                          <p className="mt-0.5 text-xs font-medium text-[#64748B]">
                            {member.title || (member.role === 'teacher_guide' ? 'Guide / Educator' : member.role)}
                          </p>
                        </div>

                        <span className="shrink-0 rounded-[5px] border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-blue-700">
                          Staff
                        </span>
                      </div>

                      {/* Contact Info */}
                      <div className="space-y-1.5 text-xs">
                        {member.email && (
                          <a
                            href={`mailto:${member.email}`}
                            className="flex items-center gap-1.5 text-slate-600 hover:text-[#10B981]"
                          >
                            <Mail className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                            <span className="truncate">{member.email}</span>
                          </a>
                        )}
                        {member.phone && (
                          <a
                            href={`tel:${member.phone}`}
                            className="flex items-center gap-1.5 text-slate-600 hover:text-[#10B981]"
                          >
                            <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                            <span>{member.phone}</span>
                          </a>
                        )}
                      </div>

                      {/* Assigned Classrooms / Programs */}
                      {member.classes.length > 0 && (
                        <div className="border-t border-dashed border-slate-100 pt-2">
                          <p className="text-[11px] font-semibold text-slate-500 mb-1">
                            Classrooms / Cohorts:
                          </p>
                          <div className="flex flex-wrap gap-1">
                            {member.classes.map((cls) => (
                              <span
                                key={cls.id}
                                className="inline-flex items-center gap-1 rounded-[4px] border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px] font-medium text-[#0F172A]"
                              >
                                {cls.name}
                                {cls.programName && (
                                  <span className="text-[10px] text-slate-400">
                                    ({cls.programName})
                                  </span>
                                )}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Action Bar */}
                    <div className="mt-4 border-t border-slate-100 pt-3">
                      <Link
                        href={messageHref}
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-[7px] border border-slate-200 bg-white py-1.5 text-xs font-semibold text-[#0F172A] transition-colors hover:border-[#0F172A] hover:bg-slate-50"
                      >
                        <MessageSquare className="h-3.5 w-3.5 text-[#10B981]" />
                        Message
                      </Link>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
