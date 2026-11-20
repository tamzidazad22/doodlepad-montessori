'use client'

import { useState } from 'react'
import styles from './marketing.module.css'

type StreamId = 'tuition' | 'studio' | 'family' | 'admissions' | 'portfolios' | 'rhythms'
type ActiveNode = StreamId | 'core' | null

type Stream = {
  id: StreamId
  label: string
  lines: [string, string]
  detail: string
  x: number
  y: number
  path: string
  delay: string
}

const streams: Stream[] = [
  { id: 'tuition', label: 'Smart tuition and ESAs', lines: ['Smart tuition', '& ESAs'], detail: 'Billing · state funds', x: 4, y: 250, path: 'M 196 283 C 236 283, 248 280, 320 280', delay: '0s' },
  { id: 'studio', label: 'Studio and mastery quests', lines: ['Studio & mastery', 'quests'], detail: 'Projects · evidence', x: 36, y: 38, path: 'M 210 104 C 224 164, 274 198, 320 280', delay: '-1.1s' },
  { id: 'family', label: 'One calm family home', lines: ['One calm', 'family home'], detail: 'Updates · connection', x: 412, y: 38, path: 'M 430 104 C 416 164, 366 198, 320 280', delay: '-2.2s' },
  { id: 'admissions', label: 'Admissions and enrollment', lines: ['Admissions &', 'enrollment'], detail: 'Inquiry · onboarding', x: 444, y: 250, path: 'M 444 283 C 404 283, 392 280, 320 280', delay: '-.55s' },
  { id: 'portfolios', label: 'Living portfolios', lines: ['Living', 'portfolios'], detail: 'Growth · milestones', x: 412, y: 456, path: 'M 430 456 C 416 396, 366 362, 320 280', delay: '-1.65s' },
  { id: 'rhythms', label: 'Daily rhythms and schedules', lines: ['Daily rhythms', '& schedules'], detail: 'Studios · calendars', x: 36, y: 456, path: 'M 210 456 C 224 396, 274 362, 320 280', delay: '-2.75s' },
]

function StreamIcon({ id, x, y }: Pick<Stream, 'id' | 'x' | 'y'>) {
  return (
    <g className={styles.streamIcon} transform={`translate(${x + 14} ${y + 17})`} aria-hidden="true">
      {id === 'tuition' && <><circle cx="10" cy="10" r="7.5" /><path d="M10 5.5v9M7.5 7.5h4a2 2 0 0 1 0 4h-3a2 2 0 0 0 0 4h4" /></>}
      {id === 'studio' && <><path d="M10 1.5 18.5 10 10 18.5 1.5 10Z" /><path d="M10 5.5v9M5.5 10h9" /></>}
      {id === 'family' && <><path d="M2.5 9.5 10 3l7.5 6.5v8h-15Z" /><path d="M7.3 17.5v-5h5.4v5M7 9.5h6" /></>}
      {id === 'admissions' && <><circle cx="7.2" cy="6.5" r="3.2" /><path d="M1.5 17c.8-4 2.7-6 5.7-6s5 2 5.8 6M15 5v10M12 8l3-3 3 3" /></>}
      {id === 'portfolios' && <><rect x="3" y="4" width="12" height="14" rx="1.5" /><path d="M6 1.5h11.5V15M6.5 8h5M6.5 11h5" /></>}
      {id === 'rhythms' && <><circle cx="10" cy="10" r="8" /><path d="M10 5.5V10l3.5 2M5 2.5V.5M15 2.5V.5" /></>}
    </g>
  )
}

export function HeroPreview() {
  const [active, setActive] = useState<ActiveNode>(null)
  const allActive = active === 'core'

  const toggleActive = (node: Exclude<ActiveNode, null>) => {
    setActive((current) => current === node ? null : node)
  }

  return (
    <figure className={styles.previewFigure}>
      <div className={styles.previewScene} role="img" aria-label="Six school operations flow inward from every direction to the unified Doodlepad Core.">
        <svg className={styles.coreDiagram} viewBox="0 0 640 560" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <defs>
            <filter id="hero-card-shadow" x="-20%" y="-30%" width="140%" height="170%"><feDropShadow dx="0" dy="8" stdDeviation="10" floodColor="#171E1B" floodOpacity=".07" /></filter>
            <filter id="hero-core-shadow" x="-70%" y="-70%" width="240%" height="240%"><feDropShadow dx="0" dy="10" stdDeviation="14" floodColor="#171E1B" floodOpacity=".12" /></filter>
            <filter id="hero-bead-glow" x="-300%" y="-300%" width="700%" height="700%"><feGaussianBlur stdDeviation="2.4" result="blur" /><feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
            <marker id="hero-inward-arrow" viewBox="0 0 8 8" refX="6" refY="4" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0 8 4 0 8Z" fill="#107548" /></marker>
            {streams.map((stream) => <path key={stream.id} id={`hero-flow-${stream.id}`} d={stream.path} />)}
          </defs>

          <g className={styles.architectureLines} aria-hidden="true">
            <circle cx="320" cy="280" r="112" />
            <circle cx="320" cy="280" r="88" strokeDasharray="1 8" />
            <path d="M320 148v20M320 392v20M188 280h20M432 280h20" />
            <path d="M239 199l14 14M401 199l-14 14M239 361l14-14M401 361l-14-14" />
          </g>

          <g className={styles.flowLayer}>
            {streams.map((stream) => {
              const isActive = allActive || active === stream.id
              const isDimmed = active !== null && !isActive
              return (
                <g key={stream.id}>
                  <use href={`#hero-flow-${stream.id}`} className={`${styles.flowPath} ${isActive ? styles.flowPathActive : ''} ${isDimmed ? styles.flowPathDim : ''}`} markerEnd="url(#hero-inward-arrow)" />
                  <circle r="3.4" className={`${styles.energyBead} ${isDimmed ? styles.energyBeadDim : ''}`} filter="url(#hero-bead-glow)">
                    <animateMotion dur="3.3s" begin={stream.delay} repeatCount="indefinite"><mpath href={`#hero-flow-${stream.id}`} /></animateMotion>
                  </circle>
                </g>
              )
            })}
          </g>

          <g className={`${styles.coreNode} ${active === 'core' ? styles.coreNodeActive : ''}`} role="button" tabIndex={0} aria-label="Highlight all six connections to Doodlepad Core" onMouseEnter={() => setActive('core')} onMouseLeave={() => setActive(null)} onFocus={() => setActive('core')} onBlur={() => setActive(null)} onClick={() => toggleActive('core')} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); toggleActive('core') } }}>
            <circle className={styles.corePulse} cx="320" cy="280" r="73" />
            <circle className={styles.coreOrbit} cx="320" cy="280" r="66" strokeDasharray="3 7" />
            <circle className={styles.corePlate} cx="320" cy="280" r="51" filter="url(#hero-core-shadow)" />
            <circle className={styles.coreFace} cx="320" cy="280" r="39" />
            <g className={styles.coreMark} transform="translate(308 247)"><path d="M3 9 12 2l9 7" /><path d="M12 11C8.5 8.8 4.5 9 1.5 10v12c3-1 7-1.2 10.5 1.2M12 11c3.5-2.2 7.5-2 10.5-1v12c-3-1-7-1.2-10.5 1.2M12 11v12.2" /></g>
            <text className={styles.coreName} x="320" y="291" textAnchor="middle">Doodlepad</text>
            <text className={styles.coreLabel} x="320" y="305" textAnchor="middle">UNIFIED SCHOOL ENGINE</text>
          </g>

          <g className={styles.streamNodes}>
            {streams.map((stream) => {
              const isActive = active === stream.id
              const isDimmed = active !== null && active !== 'core' && !isActive
              return (
                <g key={stream.id} className={`${styles.streamNode} ${isActive ? styles.streamNodeActive : ''} ${isDimmed ? styles.streamNodeDim : ''}`} role="button" tabIndex={0} aria-label={`Highlight ${stream.label} connection`} onMouseEnter={() => setActive(stream.id)} onMouseLeave={() => setActive(null)} onFocus={() => setActive(stream.id)} onBlur={() => setActive(null)} onClick={() => toggleActive(stream.id)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); toggleActive(stream.id) } }}>
                  <rect className={styles.streamCard} x={stream.x} y={stream.y} width="192" height="66" rx="13" filter="url(#hero-card-shadow)" />
                  <rect className={styles.iconPlate} x={stream.x + 9} y={stream.y + 9} width="38" height="38" rx="9" />
                  <StreamIcon id={stream.id} x={stream.x} y={stream.y} />
                  <text className={styles.streamTitle} x={stream.x + 57} y={stream.y + 22}><tspan x={stream.x + 57}>{stream.lines[0]}</tspan><tspan x={stream.x + 57} dy="14">{stream.lines[1]}</tspan></text>
                  <text className={styles.streamDetail} x={stream.x + 57} y={stream.y + 55}>{stream.detail}</text>
                  <circle className={styles.nodeSignal} cx={stream.x + 177} cy={stream.y + 15} r="3" />
                </g>
              )
            })}
          </g>
        </svg>
      </div>
      <figcaption className={styles.previewCaption}><span /> Six moving parts. One calm, connected core.</figcaption>
    </figure>
  )
}
