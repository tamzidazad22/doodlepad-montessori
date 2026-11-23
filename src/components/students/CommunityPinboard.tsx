'use client'

import React, { useState, useMemo } from 'react'
import {
  Globe,
  MapPin,
  Video,
  Camera,
  Search,
  ExternalLink,
  Filter,
  CheckCircle,
  Building,
  User,
  Calendar,
  Sparkles,
  Layers,
  LayoutGrid,
} from 'lucide-react'
import type { CommunityGalleryCard } from '@/types/assignments'

export type CommunityPinboardProps = {
  cards: CommunityGalleryCard[]
  title?: string
  description?: string
  assignmentTitle?: string
  currentStudentId?: string
}

export default function CommunityPinboard({
  cards,
  title = 'Global Community Pinboard',
  description = 'Comparative public accessibility audits and community investigation reflections from classmates worldwide.',
  assignmentTitle,
  currentStudentId,
}: CommunityPinboardProps) {
  const [selectedCity, setSelectedCity] = useState<string>('all')
  const [selectedBadge, setSelectedBadge] = useState<string>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [viewMode, setViewMode] = useState<'grid' | 'grouped'>('grid')

  // Extract unique cities
  const cities = useMemo(() => {
    const set = new Set<string>()
    cards.forEach((c) => {
      if (c.city_country) set.add(c.city_country)
    })
    return Array.from(set).sort()
  }, [cards])

  // Extract unique badges
  const allBadges = useMemo(() => {
    const set = new Set<string>()
    cards.forEach((c) => {
      c.badges?.forEach((b) => set.add(b))
    })
    return Array.from(set).sort()
  }, [cards])

  // Filtered cards
  const filteredCards = useMemo(() => {
    return cards.filter((card) => {
      if (selectedCity !== 'all' && card.city_country !== selectedCity) {
        return false
      }
      if (selectedBadge !== 'all' && !card.badges?.includes(selectedBadge)) {
        return false
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase()
        const matchStudent = card.student_name.toLowerCase().includes(q)
        const matchLocation = card.location_name.toLowerCase().includes(q)
        const matchCity = card.city_country.toLowerCase().includes(q)
        const matchReflection = card.reflection_text.toLowerCase().includes(q)
        if (!matchStudent && !matchLocation && !matchCity && !matchReflection) {
          return false
        }
      }
      return true
    })
  }, [cards, selectedCity, selectedBadge, searchQuery])

  // Grouped by city
  const groupedByCity = useMemo(() => {
    const groups: Record<string, CommunityGalleryCard[]> = {}
    filteredCards.forEach((card) => {
      const city = card.city_country || 'Global Community'
      if (!groups[city]) groups[city] = []
      groups[city].push(card)
    })
    return groups
  }, [filteredCards])

  const renderBadge = (badge: string) => {
    let colorClass = 'bg-blue-50 text-blue-700 border-blue-200'
    if (badge.includes('Wheelchair')) colorClass = 'bg-indigo-50 text-indigo-700 border-indigo-200'
    else if (badge.includes('Tactile')) colorClass = 'bg-amber-50 text-amber-800 border-amber-200'
    else if (badge.includes('Sensory')) colorClass = 'bg-emerald-50 text-emerald-800 border-emerald-200'
    else if (badge.includes('Multilingual')) colorClass = 'bg-purple-50 text-purple-700 border-purple-200'
    else if (badge.includes('Free')) colorClass = 'bg-teal-50 text-teal-800 border-teal-200'

    return (
      <span
        key={badge}
        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${colorClass}`}
      >
        <CheckCircle className="h-2.5 w-2.5" />
        {badge}
      </span>
    )
  }

  const renderCard = (card: CommunityGalleryCard) => {
    const isMe = currentStudentId && card.student_id === currentStudentId

    return (
      <div
        key={card.id}
        className={`flex flex-col justify-between rounded-[13px] border bg-white p-4 shadow-2xs transition-all hover:shadow-md ${
          isMe ? 'border-[var(--navy)] ring-1 ring-[var(--navy)]/20' : 'border-slate-200'
        }`}
      >
        <div>
          {/* Card Top: Student & City Tag */}
          <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--navy)] text-xs font-bold text-white uppercase shadow-2xs">
                {card.student_name ? card.student_name.slice(0, 2) : 'ST'}
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold text-slate-900">{card.student_name}</span>
                  {isMe && (
                    <span className="rounded-sm bg-slate-100 px-1.5 py-0.2 text-[10px] font-bold text-slate-600">
                      You
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1 text-[11px] font-medium text-slate-500">
                  <MapPin className="h-3 w-3 text-slate-400" />
                  <span>{card.city_country}</span>
                </div>
              </div>
            </div>

            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
              {new Date(card.submitted_at).toLocaleDateString(undefined, {
                month: 'short',
                day: 'numeric',
              })}
            </span>
          </div>

          {/* Location / Facility Name */}
          <div className="mt-3">
            <div className="flex items-center gap-1.5">
              <Building className="h-3.5 w-3.5 text-slate-400" />
              <h4 className="text-xs font-bold text-slate-800">{card.location_name}</h4>
            </div>
          </div>

          {/* Accessibility Badges */}
          {card.badges && card.badges.length > 0 && (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {card.badges.map((b) => renderBadge(b))}
            </div>
          )}

          {/* Photo Preview if present */}
          {card.photos && card.photos.length > 0 && (
            <div className="mt-3 overflow-hidden rounded-[10px] border border-slate-100 bg-slate-50">
              <div className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-slate-500">
                <Camera className="h-3 w-3 text-slate-400" />
                <span>Site Evidence Photo</span>
              </div>
              <a
                href={card.photos[0]}
                target="_blank"
                rel="noreferrer"
                className="group relative block aspect-video w-full overflow-hidden bg-slate-200"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={card.photos[0]}
                  alt={card.location_name}
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
                <div className="absolute inset-0 flex items-center justify-center bg-black/20 opacity-0 transition-opacity group-hover:opacity-100">
                  <span className="rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-bold text-slate-800 shadow-sm">
                    Open Photo ↗
                  </span>
                </div>
              </a>
            </div>
          )}

          {/* Reflection Text */}
          {card.reflection_text && (
            <div className="mt-3 rounded-[9px] bg-slate-50/80 p-2.5">
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                Student Reflection:
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-700 italic">
                &ldquo;{card.reflection_text}&rdquo;
              </p>
            </div>
          )}
        </div>

        {/* Card Footer: Video Walkthrough Link */}
        {card.video_url && (
          <div className="mt-3 border-t border-slate-100 pt-2.5">
            <a
              href={card.video_url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--navy)] hover:underline"
            >
              <Video className="h-3.5 w-3.5 text-indigo-600" />
              <span>Watch Video Walkthrough</span>
              <ExternalLink className="h-3 w-3 opacity-70" />
            </a>
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-[14px] border border-slate-200 bg-gradient-to-r from-slate-900 to-indigo-950 p-6 text-white shadow-md">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">
              <Globe className="h-3.5 w-3.5" /> Peer Showcase Gallery
            </div>
            <h2 className="mt-2 text-xl font-bold tracking-tight text-white">{title}</h2>
            {assignmentTitle && (
              <p className="text-xs font-semibold text-indigo-200">{assignmentTitle}</p>
            )}
            <p className="mt-1 text-xs text-slate-300 max-w-2xl">{description}</p>
          </div>

          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-white/10 px-4 py-2 text-center backdrop-blur-xs">
              <div className="text-lg font-bold text-white">{cards.length}</div>
              <div className="text-[10px] font-medium text-slate-300 uppercase">Submissions</div>
            </div>
            <div className="rounded-xl bg-white/10 px-4 py-2 text-center backdrop-blur-xs">
              <div className="text-lg font-bold text-white">{cities.length}</div>
              <div className="text-[10px] font-medium text-slate-300 uppercase">Cities</div>
            </div>
          </div>
        </div>
      </div>

      {/* Filter and View Bar */}
      <div className="flex flex-col gap-3 rounded-[12px] border border-slate-200 bg-white p-3.5 shadow-2xs md:flex-row md:items-center md:justify-between">
        {/* Search */}
        <div className="relative flex-1">
          <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <input
            type="text"
            placeholder="Search by student, location, city, or reflection..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full rounded-[9px] border border-slate-200 py-1.5 pr-3 pl-8 text-xs text-slate-800 placeholder-slate-400 focus:border-slate-400 focus:outline-hidden"
          />
        </div>

        {/* City Filter */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 text-xs font-semibold text-slate-500">
            <Filter className="h-3.5 w-3.5" />
            <span>City:</span>
          </div>
          <select
            value={selectedCity}
            onChange={(e) => setSelectedCity(e.target.value)}
            className="rounded-[9px] border border-slate-200 px-2.5 py-1.5 text-xs text-slate-800 focus:border-slate-400 focus:outline-hidden"
          >
            <option value="all">All Cities ({cards.length})</option>
            {cities.map((city) => (
              <option key={city} value={city}>
                {city}
              </option>
            ))}
          </select>

          {/* Badge Filter */}
          {allBadges.length > 0 && (
            <select
              value={selectedBadge}
              onChange={(e) => setSelectedBadge(e.target.value)}
              className="rounded-[9px] border border-slate-200 px-2.5 py-1.5 text-xs text-slate-800 focus:border-slate-400 focus:outline-hidden"
            >
              <option value="all">All Features</option>
              {allBadges.map((badge) => (
                <option key={badge} value={badge}>
                  {badge}
                </option>
              ))}
            </select>
          )}

          {/* View Mode Toggle */}
          <div className="flex items-center rounded-[9px] border border-slate-200 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`rounded-[7px] p-1 text-xs font-medium transition-colors ${
                viewMode === 'grid'
                  ? 'bg-[var(--navy)] text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
              title="Pinboard Grid"
            >
              <LayoutGrid className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('grouped')}
              className={`rounded-[7px] p-1 text-xs font-medium transition-colors ${
                viewMode === 'grouped'
                  ? 'bg-[var(--navy)] text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
              title="Group by City"
            >
              <Layers className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      {filteredCards.length === 0 ? (
        <div className="rounded-[13px] border border-dashed border-slate-300 p-10 text-center">
          <Building className="mx-auto h-8 w-8 text-slate-400" />
          <h3 className="mt-2 text-sm font-bold text-slate-800">No community audits match filters</h3>
          <p className="mt-1 text-xs text-slate-500">
            Try resetting your search query or city filters to view more student investigations.
          </p>
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredCards.map((card) => renderCard(card))}
        </div>
      ) : (
        <div className="space-y-6">
          {Object.entries(groupedByCity).map(([city, cityCards]) => (
            <div key={city} className="space-y-3">
              <div className="flex items-center gap-2 border-b border-slate-200 pb-1.5">
                <MapPin className="h-4 w-4 text-[var(--navy)]" />
                <h3 className="text-sm font-bold text-slate-900">{city}</h3>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                  {cityCards.length} {cityCards.length === 1 ? 'audit' : 'audits'}
                </span>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {cityCards.map((card) => renderCard(card))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
