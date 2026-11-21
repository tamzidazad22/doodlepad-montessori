'use client'

import { useState, type CSSProperties } from 'react'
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
  step: number
  shiftX: number
  shiftY: number
}

const streams: Stream[] = [
  { id: 'studio', label: 'Studio and mastery quests', lines: ['Studio & mastery', 'quests'], detail: 'Projects · evidence', x: 36, y: 38, path: 'M 210 104 C 224 164, 274 198, 320 280', step: 0, shiftX: 376, shiftY: 0 },
  { id: 'family', label: 'One calm family home', lines: ['One calm', 'family home'], detail: 'Updates · connection', x: 412, y: 38, path: 'M 430 104 C 416 164, 366 198, 320 280', step: 1, shiftX: 32, shiftY: 212 },
  { id: 'admissions', label: 'Admissions and enrollment', lines: ['Admissions &', 'enrollment'], detail: 'Inquiry · onboarding', x: 444, y: 250, path: 'M 444 283 C 404 283, 392 280, 320 280', step: 2, shiftX: -32, shiftY: 206 },
  { id: 'portfolios', label: 'Living portfolios', lines: ['Living', 'portfolios'], detail: 'Growth · milestones', x: 412, y: 456, path: 'M 430 456 C 416 396, 366 362, 320 280', step: 3, shiftX: -376, shiftY: 0 },
  { id: 'rhythms', label: 'Daily rhythms and schedules', lines: ['Daily rhythms', '& schedules'], detail: 'Studios · calendars', x: 36, y: 456, path: 'M 210 456 C 224 396, 274 362, 320 280', step: 4, shiftX: -32, shiftY: -206 },
  { id: 'tuition', label: 'Smart tuition and ESAs', lines: ['Smart tuition', '& ESAs'], detail: 'Billing · state funds', x: 4, y: 250, path: 'M 196 283 C 236 283, 248 280, 320 280', step: 5, shiftX: 32, shiftY: -212 },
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

function motionStyle(stream: Stream) {
  return {
    '--start-x': `${320 - (stream.x + 96)}px`,
    '--start-y': `${280 - (stream.y + 33)}px`,
    '--shift-x': `${stream.shiftX}px`,
    '--shift-y': `${stream.shiftY}px`,
  } as CSSProperties
}

export function HeroPreview() {
  const [active, setActive] = useState<ActiveNode>(null)
  const allActive = active === 'core'

  const toggleActive = (node: Exclude<ActiveNode, null>) => {
    setActive((current) => current === node ? null : node)
  }

  return (
    <figure className={styles.previewFigure}>
      <div className={styles.previewScene}>
        <svg className={styles.coreDiagram} viewBox="0 0 640 560" fill="none" xmlns="http://www.w3.org/2000/svg" role="group" aria-labelledby="hero-preview-title hero-preview-description">
          <title id="hero-preview-title">Doodlepad Microschools unified system</title>
          <desc id="hero-preview-description">Six interactive module cards emerge clockwise one at a time from the Doodlepad logo, shift together to the next clockwise position, then return to the center one at a time.</desc>
          <defs>
            <filter id="hero-card-shadow" x="-20%" y="-30%" width="140%" height="170%"><feDropShadow dx="0" dy="8" stdDeviation="10" floodColor="#0F172A" floodOpacity=".07" /></filter>
            <filter id="hero-core-shadow" x="-20%" y="-50%" width="140%" height="200%"><feDropShadow dx="0" dy="10" stdDeviation="14" floodColor="#0F172A" floodOpacity=".12" /></filter>
            <filter id="hero-core-glow" x="-30%" y="-80%" width="160%" height="260%"><feGaussianBlur stdDeviation="8" /></filter>
          </defs>

          <g className={styles.architectureLines} aria-hidden="true">
            <circle cx="320" cy="280" r="112" />
            <circle cx="320" cy="280" r="88" strokeDasharray="1 8" />
          </g>

          <g className={styles.flowLayer} aria-hidden="true">
            {streams.map((stream) => {
              const isActive = allActive || active === stream.id
              const isDimmed = active !== null && !isActive
              return (
                <path
                  key={stream.id}
                  d={stream.path}
                  pathLength="1"
                  className={`${styles.flowPath} ${isActive ? styles.flowPathActive : ''} ${isDimmed ? styles.flowPathDim : ''}`}
                  style={motionStyle(stream)}
                />
              )
            })}
          </g>

          <g
            className={`${styles.coreNode} ${active === 'core' ? styles.coreNodeActive : ''}`}
            role="button"
            tabIndex={0}
            aria-label="Highlight all six Doodlepad connections"
            onMouseEnter={() => setActive('core')}
            onMouseLeave={() => setActive(null)}
            onFocus={() => setActive('core')}
            onBlur={() => setActive(null)}
            onClick={() => toggleActive('core')}
            onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); toggleActive('core') } }}
          >
            <rect className={styles.coreGlow} x="213" y="241" width="214" height="78" rx="17" filter="url(#hero-core-glow)" />
            <rect className={styles.coreCard} x="218" y="246" width="204" height="68" rx="13" filter="url(#hero-core-shadow)" />
            <g className={styles.logoMark} transform="translate(244 263) scale(.2)" aria-hidden="true">
              <path d="M10 114V55Q10 44 20 37L69 4Q78-2 87 4L136 37Q146 44 146 55V88" />
              <path d="M10 114Q10 130 27 130H63" />
              <path className={styles.logoBook} d="M79 106Q99 96 119 106V144Q99 134 79 144V106ZM119 106Q139 96 159 106V144Q139 134 119 144V106Z" />
            </g>
            <text className={styles.logoName} x="290" y="278">Doodlepad</text>
            <text className={styles.logoLabel} x="290" y="293">MICROSCHOOLS</text>
          </g>

          <g className={styles.streamNodes}>
            {streams.map((stream) => {
              const isActive = active === stream.id
              const isDimmed = active !== null && active !== 'core' && !isActive
              return (
                <g key={stream.id} className={styles.streamMotion} style={motionStyle(stream)}>
                  <g
                    className={`${styles.streamNode} ${isActive ? styles.streamNodeActive : ''} ${isDimmed ? styles.streamNodeDim : ''}`}
                    role="button"
                    tabIndex={0}
                    aria-label={`Highlight ${stream.label} connection`}
                    onMouseEnter={() => setActive(stream.id)}
                    onMouseLeave={() => setActive(null)}
                    onFocus={() => setActive(stream.id)}
                    onBlur={() => setActive(null)}
                    onClick={() => toggleActive(stream.id)}
                    onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); toggleActive(stream.id) } }}
                  >
                    <rect className={styles.streamCard} x={stream.x} y={stream.y} width="192" height="66" rx="13" filter="url(#hero-card-shadow)" />
                    <rect className={styles.iconPlate} x={stream.x + 9} y={stream.y + 9} width="38" height="38" rx="9" />
                    <StreamIcon id={stream.id} x={stream.x} y={stream.y} />
                    <text className={styles.streamTitle} x={stream.x + 57} y={stream.y + 22}><tspan x={stream.x + 57}>{stream.lines[0]}</tspan><tspan x={stream.x + 57} dy="14">{stream.lines[1]}</tspan></text>
                    <text className={styles.streamDetail} x={stream.x + 57} y={stream.y + 55}>{stream.detail}</text>
                    <circle className={styles.nodeSignal} cx={stream.x + 177} cy={stream.y + 15} r="3" />
                  </g>
                </g>
              )
            })}
          </g>
        </svg>
      </div>
    </figure>
  )
}
