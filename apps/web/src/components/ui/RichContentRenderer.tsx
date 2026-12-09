'use client'

import * as React from 'react'
import {
  ExternalLink,
  FileText,
  Download,
  Play,
  Video,
  AlertTriangle,
  Info,
  PartyPopper,
} from 'lucide-react'
import {
  parseRichContent,
  parseInlineTokens,
  getYouTubeEmbedUrl,
  getLoomEmbedUrl,
  type RichBlock,
  type InlineToken,
} from '@/lib/rich-content'
import { cn } from '@/lib/utils'

export interface RichContentRendererProps {
  content: string
  className?: string
  compact?: boolean
}

function renderInlineToken(token: InlineToken, index: number) {
  switch (token.type) {
    case 'bold':
      return (
        <strong key={index} className="font-bold text-[var(--navy)]">
          {token.value}
        </strong>
      )
    case 'italic':
      return (
        <em key={index} className="italic">
          {token.value}
        </em>
      )
    case 'underline':
      return (
        <u key={index} className="underline decoration-1 underline-offset-2">
          {token.value}
        </u>
      )
    case 'strikethrough':
      return (
        <s key={index} className="line-through opacity-70">
          {token.value}
        </s>
      )
    case 'code':
      return (
        <code
          key={index}
          className="px-1.5 py-0.5 rounded text-xs bg-[var(--bg-soft)] text-[var(--navy)] border border-[var(--line)] font-mono"
        >
          {token.value}
        </code>
      )
    case 'link':
      return (
        <a
          key={index}
          href={token.url}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => {
            e.stopPropagation()
          }}
          className="inline-flex items-center gap-1 font-semibold text-[var(--navy)] underline underline-offset-2 decoration-[var(--emerald)] hover:text-[var(--emerald-dark)] transition-colors"
        >
          <span>{token.text}</span>
          <ExternalLink className="h-3 w-3 inline-block shrink-0 opacity-70" aria-hidden="true" />
        </a>
      )
    case 'text':
    default:
      return <React.Fragment key={index}>{token.value}</React.Fragment>
  }
}

function renderInline(text: string) {
  const tokens = parseInlineTokens(text)
  return tokens.map((token, idx) => renderInlineToken(token, idx))
}

function RichLinkPreviewCard({ data }: { data: RichBlock & { type: 'link-preview' } extends { data: infer D } ? D : never }) {
  const [imageError, setImageError] = React.useState(false)
  const hasImage = Boolean(data.image && !imageError)

  return (
    <a
      href={data.url}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(e) => {
        e.stopPropagation()
      }}
      className="group my-3.5 flex flex-col sm:flex-row items-stretch overflow-hidden rounded-xl border-2 border-[var(--line)] bg-white hover:border-[var(--navy)] hover:shadow-[3px_3px_0_var(--navy)] transition-all duration-150 no-underline"
    >
      {hasImage ? (
        <div className="sm:w-44 h-32 sm:h-auto shrink-0 relative bg-[var(--bg-soft)] overflow-hidden">
          <img
            src={data.image}
            alt={data.title || 'Link thumbnail'}
            onError={() => setImageError(true)}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
            loading="lazy"
          />
        </div>
      ) : null}
      <div className="flex-1 p-3.5 flex flex-col justify-between min-w-0">
        <div>
          {data.domain ? (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-[var(--bg-soft)] text-[var(--slate)] border border-[var(--line)] mb-1.5">
              {data.domain}
            </span>
          ) : null}
          <h4 className="font-bold text-sm text-[var(--navy)] group-hover:text-[var(--emerald-dark)] transition-colors line-clamp-1">
            {data.title || data.url}
          </h4>
          {data.description ? (
            <p className="text-xs text-[var(--slate)] mt-1 line-clamp-2 leading-relaxed">
              {data.description}
            </p>
          ) : null}
        </div>
        <div className="flex items-center gap-1 text-[11px] font-medium text-[var(--slate-light)] group-hover:text-[var(--navy)] mt-2">
          <span className="truncate">{data.url}</span>
          <ExternalLink className="h-3 w-3 opacity-70 ml-1 shrink-0" />
        </div>
      </div>
    </a>
  )
}

function renderBlock(block: RichBlock, index: number, compact?: boolean) {
  switch (block.type) {
    case 'heading': {
      if (block.level === 2) {
        return (
          <h2
            key={index}
            className="text-lg md:text-xl font-bold text-[var(--navy)] mt-4 mb-2 pb-1 border-b border-[var(--line)] first:mt-0"
          >
            {renderInline(block.text)}
          </h2>
        )
      }
      return (
        <h3 key={index} className="text-base md:text-lg font-bold text-[var(--navy)] mt-3 mb-1.5 first:mt-0">
          {renderInline(block.text)}
        </h3>
      )
    }

    case 'paragraph': {
      return (
        <p
          key={index}
          className="text-sm md:text-[15px] leading-relaxed text-[var(--navy)] my-2 whitespace-pre-wrap first:mt-0 last:mb-0"
        >
          {renderInline(block.text)}
        </p>
      )
    }

    case 'list': {
      if (block.ordered) {
        return (
          <ol
            key={index}
            className="list-decimal pl-6 my-2.5 space-y-1.5 text-sm md:text-[15px] text-[var(--navy)] leading-relaxed"
          >
            {block.items.map((item, idx) => (
              <li key={idx} className="pl-1">
                {renderInline(item)}
              </li>
            ))}
          </ol>
        )
      }
      return (
        <ul
          key={index}
          className="list-disc pl-6 my-2.5 space-y-1.5 text-sm md:text-[15px] text-[var(--navy)] leading-relaxed marker:text-[var(--emerald)]"
        >
          {block.items.map((item, idx) => (
            <li key={idx} className="pl-1">
              {renderInline(item)}
            </li>
          ))}
        </ul>
      )
    }

    case 'divider': {
      return <hr key={index} className="my-5 border-t-2 border-[var(--line)]" />
    }

    case 'callout': {
      let icon = <Info className="h-5 w-5 text-sky-600 shrink-0 mt-0.5" />
      let containerClass = 'border-l-4 border-l-sky-500 bg-sky-50/80 border border-sky-200 text-sky-950'
      let defaultTitle = 'Note / Reminder'

      if (block.kind === 'warning') {
        icon = <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
        containerClass = 'border-l-4 border-l-amber-500 bg-amber-50/90 border border-amber-200 text-amber-950'
        defaultTitle = 'Important Notice'
      } else if (block.kind === 'celebrate') {
        icon = <PartyPopper className="h-5 w-5 text-[var(--emerald-dark)] shrink-0 mt-0.5" />
        containerClass = 'border-l-4 border-l-[var(--emerald)] bg-emerald-50/80 border border-emerald-200 text-emerald-950'
        defaultTitle = 'Celebration'
      }

      return (
        <div
          key={index}
          className={cn(
            'rounded-r-xl rounded-l-sm p-4 my-3.5 shadow-xs flex items-start gap-3',
            containerClass,
          )}
        >
          {icon}
          <div className="flex-1 min-w-0 text-sm">
            <div className="font-bold mb-1 tracking-tight">
              {block.title || defaultTitle}
            </div>
            <div className="leading-relaxed whitespace-pre-wrap opacity-95">
              {renderInline(block.content)}
            </div>
          </div>
        </div>
      )
    }

    case 'youtube': {
      return (
        <div
          key={index}
          className="my-4 overflow-hidden rounded-xl border-2 border-[var(--navy)] bg-slate-950 shadow-[3px_3px_0_var(--navy)]"
        >
          <div className="relative aspect-video w-full bg-slate-900">
            <iframe
              src={getYouTubeEmbedUrl(block.videoId)}
              title="YouTube video player"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              sandbox="allow-scripts allow-same-origin allow-presentation"
              allowFullScreen
              className="absolute inset-0 h-full w-full border-0"
            />
          </div>
          <div className="flex items-center justify-between px-3.5 py-2 bg-slate-900 text-white text-xs border-t border-slate-800">
            <span className="flex items-center gap-1.5 font-medium text-slate-200">
              <Play className="h-3.5 w-3.5 text-red-500 fill-red-500" /> YouTube Video
            </span>
            <a
              href={block.url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => {
                e.stopPropagation()
              }}
              className="inline-flex items-center gap-1 text-slate-300 hover:text-white transition-colors underline"
            >
              Open in YouTube <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>
      )
    }

    case 'loom': {
      return (
        <div
          key={index}
          className="my-4 overflow-hidden rounded-xl border-2 border-[var(--navy)] bg-slate-950 shadow-[3px_3px_0_var(--navy)]"
        >
          <div className="relative aspect-video w-full bg-slate-900">
            <iframe
              src={getLoomEmbedUrl(block.videoId)}
              title="Loom video player"
              allow="fullscreen"
              sandbox="allow-scripts allow-same-origin allow-presentation"
              allowFullScreen
              className="absolute inset-0 h-full w-full border-0"
            />
          </div>
          <div className="flex items-center justify-between px-3.5 py-2 bg-slate-900 text-white text-xs border-t border-slate-800">
            <span className="flex items-center gap-1.5 font-medium text-slate-200">
              <Video className="h-3.5 w-3.5 text-indigo-400" /> Loom Video
            </span>
            <a
              href={block.url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => {
                e.stopPropagation()
              }}
              className="inline-flex items-center gap-1 text-slate-300 hover:text-white transition-colors underline"
            >
              Open in Loom <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>
      )
    }

    case 'link-preview': {
      return <RichLinkPreviewCard key={index} data={block.data} />
    }

    case 'image': {
      return (
        <figure key={index} className="my-4">
          <div className="overflow-hidden rounded-xl border-2 border-[var(--navy)] bg-white shadow-[3px_3px_0_var(--navy)]">
            <img
              src={block.url}
              alt={block.alt || 'Announcement image'}
              className="w-full max-h-[500px] object-cover"
              loading="lazy"
              onError={(e) => {
                ;(e.currentTarget as HTMLElement).style.display = 'none'
              }}
            />
          </div>
          {block.alt ? (
            <figcaption className="mt-1.5 text-center text-xs text-[var(--slate)] italic font-medium">
              {block.alt}
            </figcaption>
          ) : null}
        </figure>
      )
    }

    case 'attachment': {
      const data = block.data
      return (
        <div
          key={index}
          className="my-2.5 flex items-center justify-between gap-3 p-3 rounded-xl border-2 border-[var(--line)] bg-[var(--bg)] hover:bg-white hover:border-[var(--navy)] hover:shadow-[3px_3px_0_var(--navy)] transition-all"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-9 w-9 rounded-lg bg-[var(--bg-soft)] border border-[var(--line)] flex items-center justify-center shrink-0 text-[var(--navy)]">
              <FileText className="h-5 w-5 text-[var(--navy)]" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-[var(--navy)] truncate" title={data.name}>
                {data.name}
              </p>
              <div className="flex items-center gap-2 mt-0.5">
                <span className="inline-block px-1.5 py-0.5 rounded text-[11px] font-semibold bg-[var(--bg-soft)] text-[var(--slate)] border border-[var(--line)]">
                  {data.size}
                </span>
              </div>
            </div>
          </div>
          <a
            href={data.url}
            download={data.name}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => {
              e.stopPropagation()
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[7px] text-xs font-bold bg-[var(--navy)] text-white hover:bg-[var(--navy-hover)] hover:shadow-[2px_2px_0_var(--navy)] transition-all shrink-0 no-underline"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Download</span>
          </a>
        </div>
      )
    }

    default:
      return null
  }
}

export function RichContentRenderer({ content, className, compact }: RichContentRendererProps) {
  const blocks = React.useMemo(() => {
    return parseRichContent(content || '')
  }, [content])

  if (!blocks.length) {
    return null
  }

  return (
    <div className={cn('rich-content-renderer text-[var(--navy)]', className)}>
      {blocks.map((block, idx) => renderBlock(block, idx, compact))}
    </div>
  )
}
