'use client'

import { useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import {
  Apple,
  Moon,
  Droplets,
  Palette,
  Camera,
  Award,
  Clock,
  CheckCircle2,
  Calendar,
  X,
  ExternalLink,
} from 'lucide-react'
import {
  type DailyFeedEntry,
  type DailySummary,
  filterDailyFeedForChild,
  aggregateDailySummary,
} from '@/lib/daily-feed'
import { childColor } from '@/components/portal/PortalPage'

interface Child {
  id: string
  first_name: string
  last_name: string
  grade_level: string | null
  className: string | null
  teachers: string[]
}

interface ParentFeedClientProps {
  childrenList: Child[]
  selectedChildId: string | null
  arrivalTimes: Record<string, { check_in_at: string | null; check_out_at: string | null }>
  initialEntries: DailyFeedEntry[]
  initialDate: string
}

export default function ParentFeedClient({
  childrenList,
  selectedChildId,
  arrivalTimes,
  initialEntries,
  initialDate,
}: ParentFeedClientProps) {
  const router = useRouter()
  const searchParams = useSearchParams()

  const [activeChildId, setActiveChildId] = useState<string>(selectedChildId || '')
  const [selectedDate, setSelectedDate] = useState<string>(initialDate)
  const [selectedPhoto, setSelectedPhoto] = useState<{ url: string; title: string } | null>(null)

  // Handle Child Dropdown Change
  const handleChildChange = (newId: string) => {
    setActiveChildId(newId)
    const params = new URLSearchParams(searchParams.toString())
    if (newId) {
      params.set('child', newId)
    } else {
      params.delete('child')
    }
    router.push(`/parents/feed?${params.toString()}`)
  }

  // Handle Date Dropdown Change
  const handleDateChange = (newDate: string) => {
    setSelectedDate(newDate)
    const params = new URLSearchParams(searchParams.toString())
    params.set('date', newDate)
    router.push(`/parents/feed?${params.toString()}`)
  }

  // Filter entries for selected child & selected date
  const childFiltered = filterDailyFeedForChild(
    initialEntries,
    activeChildId || null,
  )

  const dateFiltered = childFiltered.filter((e) => {
    if (!e.timestamp) return false
    return e.timestamp.slice(0, 10) === selectedDate
  })

  // Sort newest first for the feed
  dateFiltered.sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
  )

  // Aggregate summary
  const summary: DailySummary = aggregateDailySummary(
    initialEntries,
    activeChildId || null,
    selectedDate,
  )

  // Active child info
  const currentChild = childrenList.find((c) => c.id === activeChildId)
  const activeArrivalTime =
    activeChildId && arrivalTimes[activeChildId]?.check_in_at
      ? new Date(arrivalTimes[activeChildId].check_in_at!).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        })
      : null

  const isToday = selectedDate === new Date().toISOString().slice(0, 10)

  return (
    <div className="space-y-6">
      {/* Selector Toolbar: Child Dropdown & Date Dropdown — STRICT NO PILL FILTERS */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[13px] border border-[var(--line)] bg-white p-4 shadow-xs">
        {/* Child Selector */}
        {childrenList.length > 1 ? (
          <div className="flex items-center gap-2">
            <label htmlFor="parent-feed-child" className="text-xs font-bold uppercase tracking-wider text-[var(--navy)]">
              Child:
            </label>
            <select
              id="parent-feed-child"
              aria-label="Filter by child"
              value={activeChildId}
              onChange={(e) => handleChildChange(e.target.value)}
              className="h-9 rounded-lg border border-[var(--line)] bg-white px-3 text-sm font-semibold text-[var(--navy)] shadow-xs transition hover:border-[var(--navy)] focus:border-[var(--navy)] focus:outline-hidden"
            >
              <option value="">All Children</option>
              {childrenList.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.first_name} {c.last_name}
                </option>
              ))}
            </select>
          </div>
        ) : childrenList.length === 1 ? (
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--slate)]">
              Learner:
            </span>
            <span className="text-sm font-extrabold text-[var(--navy)]">
              {childrenList[0].first_name} {childrenList[0].last_name}
            </span>
          </div>
        ) : (
          <div />
        )}

        {/* Date Selector Dropdown */}
        <div className="flex items-center gap-2">
          <label htmlFor="parent-feed-date" className="text-xs font-bold uppercase tracking-wider text-[var(--navy)]">
            Date:
          </label>
          <select
            id="parent-feed-date"
            aria-label="Filter by date"
            value={selectedDate}
            onChange={(e) => handleDateChange(e.target.value)}
            className="h-9 rounded-lg border border-[var(--line)] bg-white px-3 text-sm font-semibold text-[var(--navy)] shadow-xs transition hover:border-[var(--navy)] focus:border-[var(--navy)] focus:outline-hidden"
          >
            <option value={new Date().toISOString().slice(0, 10)}>Today</option>
            <option value={new Date(Date.now() - 86400000).toISOString().slice(0, 10)}>
              Yesterday
            </option>
            <option value={new Date(Date.now() - 2 * 86400000).toISOString().slice(0, 10)}>
              2 days ago
            </option>
            <option value={new Date(Date.now() - 3 * 86400000).toISOString().slice(0, 10)}>
              3 days ago
            </option>
            <option value={new Date(Date.now() - 4 * 86400000).toISOString().slice(0, 10)}>
              4 days ago
            </option>
          </select>
        </div>
      </div>

      {/* "Today's Summary Card" */}
      <section
        aria-label="Today's daily sheet summary"
        className="overflow-hidden rounded-[13px] border border-[var(--line)] bg-white shadow-xs"
      >
        <div className="border-b border-[var(--line)] bg-[var(--bg-soft)] px-5 py-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-2.5 w-2.5 rounded-full bg-[var(--emerald)] animate-pulse" />
              <h2 className="text-sm font-extrabold uppercase tracking-wide text-[var(--navy)]">
                {isToday ? "Today's Daily Sheet & Care Highlights" : `Daily Sheet for ${selectedDate}`}
              </h2>
            </div>
            {currentChild && (
              <span className="text-xs font-bold text-[var(--slate)]">
                {currentChild.first_name}&apos;s Classroom Highlights
              </span>
            )}
          </div>
        </div>

        <div className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
          {/* 1. Arrival & Check-In */}
          <div className="rounded-[10px] border border-[var(--line)] bg-[var(--bg)] p-3.5">
            <div className="flex items-center justify-between text-emerald-700">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--slate)]">
                Arrival
              </span>
              <CheckCircle2 className="h-4 w-4" />
            </div>
            <p className="mt-2 text-lg font-bold text-[var(--navy)]">
              {activeArrivalTime ? `Arrived at ${activeArrivalTime}` : isToday ? 'Checked in at door' : 'Class session attended'}
            </p>
            <span className="text-xs text-[var(--slate)]">
              {currentChild?.className || 'Classroom active'}
            </span>
          </div>

          {/* 2. Total Nap & Rest Time */}
          <div className="rounded-[10px] border border-[var(--line)] bg-[var(--bg)] p-3.5">
            <div className="flex items-center justify-between text-indigo-600">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--slate)]">
                Rest &amp; Nap
              </span>
              <Moon className="h-4 w-4" />
            </div>
            <p className="mt-2 text-lg font-bold text-[var(--navy)]">
              {summary.totalNapMinutes > 0
                ? `${Math.floor(summary.totalNapMinutes / 60)}h ${summary.totalNapMinutes % 60}m rest`
                : summary.napCount > 0
                  ? 'Quiet rest completed'
                  : 'No naps logged'}
            </p>
            <span className="text-xs text-[var(--slate)]">
              {summary.napCount > 0
                ? `${summary.napCount} rest interval(s) logged`
                : 'Active afternoon work'}
            </span>
          </div>

          {/* 3. Meals Eaten */}
          <div className="rounded-[10px] border border-[var(--line)] bg-[var(--bg)] p-3.5">
            <div className="flex items-center justify-between text-amber-600">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--slate)]">
                Meals &amp; Nutrition
              </span>
              <Apple className="h-4 w-4" />
            </div>
            <p className="mt-2 text-lg font-bold text-[var(--navy)]">
              {summary.mealCount > 0 ? `${summary.mealCount} meal(s) logged` : 'Snacks on file'}
            </p>
            <span className="truncate text-xs text-[var(--slate)]">
              {summary.meals.length > 0
                ? summary.meals.map((m) => `${m.meal_type}: ${m.amount_consumed}`).join(' · ')
                : 'Balanced nutritional diet'}
            </span>
          </div>

          {/* 4. Milestones & Activities */}
          <div className="rounded-[10px] border border-[var(--line)] bg-[var(--bg)] p-3.5">
            <div className="flex items-center justify-between text-purple-600">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--slate)]">
                Learning &amp; Growth
              </span>
              <Award className="h-4 w-4" />
            </div>
            <p className="mt-2 text-lg font-bold text-[var(--navy)]">
              {summary.milestoneCount > 0
                ? `${summary.milestoneCount} milestone(s)`
                : `${summary.activityCount} group activit${summary.activityCount === 1 ? 'y' : 'ies'}`}
            </p>
            <span className="truncate text-xs text-[var(--slate)]">
              {summary.milestones.length > 0
                ? summary.milestones[0].standard_title
                : 'Practical life & exploration'}
            </span>
          </div>
        </div>
      </section>

      {/* Chronological Card Feed */}
      <section aria-label="Chronological daily moments feed" className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-[var(--navy)]">
            Classroom Moments ({dateFiltered.length})
          </h2>
          <span className="text-xs text-[var(--slate)]">
            Updated live throughout the school day
          </span>
        </div>

        {dateFiltered.length === 0 ? (
          <div className="rounded-[13px] border border-dashed border-[var(--line)] bg-white p-12 text-center shadow-xs">
            <Clock className="mx-auto h-8 w-8 text-slate-300" />
            <h3 className="mt-3 text-base font-bold text-[var(--navy)]">
              No daily moments posted yet for {isToday ? 'today' : selectedDate}
            </h3>
            <p className="mt-1 text-sm text-[var(--slate)]">
              Your child&apos;s guide posts updates, meals, rest times, and photos here throughout the day.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {dateFiltered.map((entry) => {
              const formattedTime = new Date(entry.timestamp).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              })

              return (
                <article
                  key={entry.id}
                  className="overflow-hidden rounded-[13px] border border-[var(--line)] bg-white shadow-xs transition hover:shadow-md"
                >
                  <div className="p-5">
                    {/* Header: Badge & Timestamp */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`flex h-8 w-8 items-center justify-center rounded-lg text-white ${
                            entry.entry_type === 'meal'
                              ? 'bg-amber-500'
                              : entry.entry_type === 'nap'
                                ? 'bg-indigo-600'
                                : entry.entry_type === 'potty'
                                  ? 'bg-cyan-600'
                                  : entry.entry_type === 'activity'
                                    ? 'bg-rose-500'
                                    : entry.entry_type === 'milestone'
                                      ? 'bg-purple-600'
                                      : 'bg-[var(--emerald)]'
                          }`}
                        >
                          {entry.entry_type === 'meal' && <Apple className="h-4 w-4" />}
                          {entry.entry_type === 'nap' && <Moon className="h-4 w-4" />}
                          {entry.entry_type === 'potty' && <Droplets className="h-4 w-4" />}
                          {entry.entry_type === 'activity' && <Palette className="h-4 w-4" />}
                          {entry.entry_type === 'milestone' && <Award className="h-4 w-4" />}
                          {entry.entry_type === 'photo' && <Camera className="h-4 w-4" />}
                        </span>
                        <div>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider ${
                              entry.entry_type === 'meal'
                                ? 'bg-amber-100 text-amber-900'
                                : entry.entry_type === 'nap'
                                  ? 'bg-indigo-100 text-indigo-900'
                                  : entry.entry_type === 'potty'
                                    ? 'bg-cyan-100 text-cyan-900'
                                    : entry.entry_type === 'activity'
                                      ? 'bg-rose-100 text-rose-900'
                                      : entry.entry_type === 'milestone'
                                        ? 'bg-purple-100 text-purple-900'
                                        : 'bg-[var(--emerald-tint)] text-[var(--emerald-dark)]'
                            }`}
                          >
                            {entry.entry_type}
                          </span>
                        </div>
                      </div>

                      <time className="text-xs font-semibold text-[var(--slate)]">
                        {formattedTime}
                      </time>
                    </div>

                    {/* Title and notes */}
                    <div className="mt-3.5 space-y-1.5">
                      <h3 className="text-base font-extrabold text-[var(--navy)]">{entry.title}</h3>
                      {entry.description && (
                        <p className="text-sm leading-relaxed text-[var(--slate)]">
                          {entry.description}
                        </p>
                      )}
                    </div>

                    {/* Rich Metadata Section */}
                    {entry.entry_type === 'meal' && entry.metadata && (
                      <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-amber-50/60 p-2.5 text-xs text-amber-950 border border-amber-100">
                        <span className="font-bold">Meal Type:</span>
                        <span className="capitalize">{entry.metadata.meal_type}</span>
                        <span>·</span>
                        <span className="font-bold">Amount Consumed:</span>
                        <span className="font-extrabold text-amber-900 underline underline-offset-2">
                          {entry.metadata.amount_consumed} (
                          {entry.metadata.amount_consumed === 'all'
                            ? '100%'
                            : entry.metadata.amount_consumed === 'most'
                              ? '75%'
                              : entry.metadata.amount_consumed === 'some'
                                ? '50%'
                                : '0%'}
                          )
                        </span>
                      </div>
                    )}

                    {entry.entry_type === 'nap' && entry.metadata && (
                      <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-indigo-50/60 p-2.5 text-xs text-indigo-950 border border-indigo-100">
                        <span className="font-bold">Rest Period:</span>
                        <span>
                          {entry.metadata.start_time} – {entry.metadata.end_time} (
                          {entry.metadata.duration_minutes} mins)
                        </span>
                        <span>·</span>
                        <span className="font-bold">Quality:</span>
                        <span className="font-semibold capitalize text-indigo-900">
                          {entry.metadata.quality}
                        </span>
                      </div>
                    )}

                    {entry.entry_type === 'potty' && entry.metadata && (
                      <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-cyan-50/60 p-2.5 text-xs text-cyan-950 border border-cyan-100">
                        <span className="font-bold">Check:</span>
                        <span className="capitalize">{entry.metadata.event_type}</span>
                        <span>·</span>
                        <span className="font-bold">Result:</span>
                        <span className="font-semibold capitalize">{entry.metadata.result}</span>
                      </div>
                    )}

                    {entry.entry_type === 'milestone' && entry.metadata && (
                      <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-purple-50/60 p-2.5 text-xs text-purple-950 border border-purple-100">
                        <span className="font-bold">Domain:</span>
                        <span className="capitalize">{entry.metadata.domain?.replace('_', ' ')}</span>
                        {entry.metadata.rating && (
                          <>
                            <span>·</span>
                            <span className="font-bold">Observation:</span>
                            <span className="font-semibold">{entry.metadata.rating}</span>
                          </>
                        )}
                      </div>
                    )}

                    {/* Photo Preview */}
                    {entry.media_url && (
                      <div className="mt-4">
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedPhoto({ url: entry.media_url!, title: entry.title })
                          }
                          className="group relative block w-full overflow-hidden rounded-xl border border-[var(--line)] bg-slate-50 transition hover:opacity-95"
                        >
                          <img
                            src={entry.media_url}
                            alt={entry.title}
                            className="max-h-80 w-full object-cover transition duration-300 group-hover:scale-101"
                          />
                          <div className="absolute bottom-2 right-2 rounded-lg bg-slate-900/60 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-xs">
                            Tap to expand
                          </div>
                        </button>
                      </div>
                    )}
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </section>

      {/* PHOTO LIGHTBOX MODAL */}
      {selectedPhoto && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
          onClick={() => setSelectedPhoto(null)}
        >
          <div
            className="relative max-h-[90vh] max-w-3xl overflow-hidden rounded-2xl bg-white p-2 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              aria-label="Close photo"
              onClick={() => setSelectedPhoto(null)}
              className="absolute right-4 top-4 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-slate-900/60 text-white backdrop-blur-xs hover:bg-slate-900"
            >
              <X className="h-5 w-5" />
            </button>
            <img
              src={selectedPhoto.url}
              alt={selectedPhoto.title}
              className="max-h-[80vh] w-auto rounded-xl object-contain"
            />
            <p className="p-3 text-center text-sm font-semibold text-[var(--navy)]">
              {selectedPhoto.title}
            </p>
          </div>
        </div>
      )}
    </div>
  )
}
