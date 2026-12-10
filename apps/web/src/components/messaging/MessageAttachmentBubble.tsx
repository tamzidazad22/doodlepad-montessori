'use client'

import React from 'react'
import {
  FileText,
  FileSpreadsheet,
  FileArchive,
  File,
  Music,
  Download,
  ExternalLink,
} from 'lucide-react'
import type { MessageAttachment } from '@/lib/messaging'
import { formatFileSize } from '@/lib/rich-content'

export interface MessageAttachmentBubbleProps {
  attachment: MessageAttachment
  outgoing: boolean
}

export default function MessageAttachmentBubble({
  attachment,
  outgoing,
}: MessageAttachmentBubbleProps) {
  const name = attachment.name || 'Attachment'
  const type = (attachment.type || '').toLowerCase()
  const lowerName = name.toLowerCase()

  const isAudio =
    type.startsWith('audio/') ||
    /\.(mp3|m4a|wav|ogg|webm)$/i.test(lowerName)

  const isVideo =
    type.startsWith('video/') ||
    /\.(mp4|webm|mov)$/i.test(lowerName)

  const isImage =
    type.startsWith('image/') ||
    /\.(png|jpe?g|webp|gif|svg)$/i.test(lowerName)

  const formattedSize =
    attachment.formattedSize ||
    (typeof attachment.size === 'number' && attachment.size > 0
      ? formatFileSize(attachment.size)
      : '')

  if (isAudio) {
    return (
      <div
        className={`my-1.5 w-full max-w-sm rounded-xl p-2.5 border transition-colors ${
          outgoing
            ? 'bg-white/80 border-emerald-200 text-[var(--navy)]'
            : 'bg-[var(--bg-soft)] border-[var(--line)] text-[var(--navy)]'
        }`}
      >
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <Music className={`h-4 w-4 shrink-0 ${outgoing ? 'text-[var(--navy)]' : 'text-[var(--navy)]'}`} />
            <span className="truncate text-xs font-semibold">{name}</span>
          </div>
          {formattedSize && (
            <span
              className={`shrink-0 text-[10px] font-medium ${
                outgoing ? 'text-[var(--slate)]' : 'text-[var(--slate)]'
              }`}
            >
              {formattedSize}
            </span>
          )}
        </div>
        <audio
          controls
          preload="metadata"
          src={attachment.url}
          className="h-8 w-full accent-[var(--navy)]"
        />
      </div>
    )
  }

  if (isVideo) {
    return (
      <div
        className={`my-1.5 w-full max-w-md overflow-hidden rounded-xl border p-2 ${
          outgoing
            ? 'bg-white/80 border-emerald-200 text-[var(--navy)]'
            : 'bg-[var(--bg-soft)] border-[var(--line)] text-[var(--navy)]'
        }`}
      >
        <video
          controls
          preload="metadata"
          src={attachment.url}
          className="max-h-60 w-full rounded-lg bg-black/20 object-contain"
        />
        <div className="mt-2 flex items-center justify-between gap-2 px-1 text-xs">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="truncate font-semibold">{name}</span>
            {formattedSize && (
              <span className={`shrink-0 text-[10px] ${outgoing ? 'text-white/80' : 'text-[var(--slate)]'}`}>
                ({formattedSize})
              </span>
            )}
          </div>
          <a
            href={attachment.url}
            download={name}
            target="_blank"
            rel="noopener noreferrer"
            className={`inline-flex items-center gap-1 text-[11px] font-medium hover:underline shrink-0 ${
              outgoing ? 'text-emerald-700 hover:text-emerald-800' : 'text-blue-600 hover:text-blue-800'
            }`}
          >
            <Download className="h-3 w-3" />
            Download
          </a>
        </div>
      </div>
    )
  }

  if (isImage) {
    return (
      <div className="my-1.5 max-w-sm">
        <a
          href={attachment.url}
          target="_blank"
          rel="noopener noreferrer"
          title={`View full image: ${name}`}
          className="group block overflow-hidden rounded-xl border border-black/10 bg-black/5"
        >
          <img
            src={attachment.url}
            alt={name}
            className="max-h-64 w-auto rounded-xl object-cover transition-opacity duration-150 group-hover:opacity-90"
          />
        </a>
        <div className="mt-1 flex items-center justify-between px-1 text-[11px]">
          <span
            className={`truncate max-w-[200px] ${
              outgoing ? 'text-[var(--navy)]/80' : 'text-[var(--slate)]'
            }`}
          >
            {name}
          </span>
          <div className="flex items-center gap-2 shrink-0">
            {formattedSize && (
              <span className={outgoing ? 'text-[var(--slate-light)]' : 'text-[var(--slate-light)]'}>
                {formattedSize}
              </span>
            )}
            <a
              href={attachment.url}
              download={name}
              target="_blank"
              rel="noopener noreferrer"
              className={`hover:underline ${
                outgoing ? 'text-emerald-700 hover:text-emerald-800' : 'text-blue-600 hover:text-blue-800'
              }`}
              title="Download image"
            >
              <Download className="h-3 w-3" />
            </a>
          </div>
        </div>
      </div>
    )
  }

  // Documents & Other Files
  const isSheet = /\.(xlsx?|csv)$/i.test(lowerName)
  const isArchive = /\.(zip|tar|gz|rar)$/i.test(lowerName)
  const isDoc = /\.(docx?|pdf|txt|rtf)$/i.test(lowerName)

  const IconComponent = isSheet
    ? FileSpreadsheet
    : isArchive
      ? FileArchive
      : isDoc
        ? FileText
        : File

  return (
    <a
      href={attachment.url}
      download={name}
      target="_blank"
      rel="noopener noreferrer"
      className={`group my-1.5 flex items-center justify-between gap-3 rounded-xl border p-2.5 transition-colors ${
        outgoing
          ? 'bg-white/80 border-emerald-200 text-[var(--navy)] hover:bg-emerald-50'
          : 'bg-[var(--bg-soft)] border-[var(--line)] text-[var(--navy)] hover:bg-gray-100'
      }`}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <div
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
            outgoing ? 'bg-emerald-50 text-emerald-700' : 'bg-white text-[var(--navy)] shadow-sm'
          }`}
        >
          <IconComponent className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <p className="truncate text-xs font-semibold leading-tight">{name}</p>
          {formattedSize && (
            <p
              className={`text-[10px] leading-normal ${
                outgoing ? 'text-[var(--slate)]' : 'text-[var(--slate)]'
              }`}
            >
              {formattedSize}
            </p>
          )}
        </div>
      </div>
      <div
        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md transition-transform group-hover:scale-105 ${
          outgoing ? 'text-[var(--slate)]' : 'text-[var(--slate)]'
        }`}
      >
        <Download className="h-3.5 w-3.5" />
      </div>
    </a>
  )
}
