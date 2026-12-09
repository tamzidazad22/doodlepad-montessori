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
  { id: 'studio', label: 'Admissions & Enrollment', lines: ['Admissions &', 'Enrollment'], detail: 'Inquiries · Digital packets', x: 36, y: 38, path: 'M 210 104 C 224 164, 274 198, 320 280', step: 0, shiftX: 376, shiftY: 0 },
  { id: 'family', label: 'Family Portal & Feed', lines: ['Family Portal', '& Daily Feed'], detail: 'Photo stream · Messaging', x: 412, y: 38, path: 'M 430 104 C 416 164, 366 198, 320 280', step: 1, shiftX: 32, shiftY: 212 },
  { id: 'admissions', label: 'Interactive Whiteboard', lines: ['Interactive', 'Whiteboard'], detail: 'Live canvas · Multi-modal', x: 444, y: 250, path: 'M 444 283 C 404 283, 392 280, 320 280', step: 2, shiftX: -32, shiftY: 206 },
  { id: 'portfolios', label: 'Staff HR & Payroll', lines: ['Staff HR', '& Payroll'], detail: 'Compensation · Timesheets', x: 412, y: 456, path: 'M 430 456 C 416 396, 366 362, 320 280', step: 3, shiftX: -376, shiftY: 0 },
  { id: 'rhythms', label: 'Scheduling & Attendance', lines: ['Scheduling &', 'Attendance'], detail: 'Multi-age · Daily logs', x: 36, y: 456, path: 'M 210 456 C 224 396, 274 362, 320 280', step: 4, shiftX: -32, shiftY: -206 },
  { id: 'tuition', label: 'Tuition & Invoices', lines: ['Tuition &', 'Invoices'], detail: 'Itemized billing · Receipts', x: 4, y: 250, path: 'M 196 283 C 236 283, 248 280, 320 280', step: 5, shiftX: 32, shiftY: -212 },
]

function StreamIcon({ id, x, y }: Pick<Stream, 'id' | 'x' | 'y'>) {
  return (
    <g className={styles.streamIcon} transform={`translate(${x + 14} ${y + 17})`} aria-hidden="true">
      {id === 'tuition' && <><rect x="1.5" y="5.5" width="17" height="11" rx="2" /><path d="M1.5 9.5h17M4.5 13.5h5" /></>}
      {id === 'studio' && <><rect x="4" y="2.5" width="12" height="15" rx="1.5" strokeWidth="1.35" /><path d="M7 2.5v2h6v-2" strokeWidth="1.35" /><path d="M7 10l2 2 4-4" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" /></>}
      {id === 'family' && <><path d="M2.5 9.5 10 3l7.5 6.5v8h-15Z" /><path d="M7.3 17.5v-5h5.4v5M7 9.5h6" /></>}
      {id === 'admissions' && <><rect x="1.5" y="3" width="14" height="10.5" rx="1.5" /><path d="M4.5 7.5h8M4.5 10.5h5.5" /><path d="M15 12l3-3 1.5 1.5-3 3h-1.5v-1.5Z" /></>}
      {id === 'portfolios' && <><circle cx="8" cy="6.5" r="3.5" /><path d="M1.5 18c0-3.5 3-6 6.5-6" /><path d="M13.5 13l1.5 1.5 3.5-3.5" /></>}
      {id === 'rhythms' && <><rect x="1.5" y="3" width="12" height="12.5" rx="1.5" /><path d="M1.5 7.5h12M5 1.5v3M11 1.5v3" /><circle cx="15.5" cy="15" r="4" /><path d="M15.5 13v2.5l1.5 1" /></>}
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
        <svg className={styles.coreDiagram} viewBox="0 0 640 560" fill="none" xmlns="http://www.w3.org/2000/svg" role="group" aria-label="Doodlepad Microschools unified system">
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
            <circle className={styles.coreGlow} cx="320" cy="280" r="42" filter="url(#hero-core-glow)" />
            <circle className={styles.coreCard} cx="320" cy="280" r="38" filter="url(#hero-core-shadow)" />
            <g className={styles.logoMark} transform="translate(320 280) scale(0.25) translate(-84.5 -68)" aria-hidden="true">
              <path d="M10 114V55Q10 44 20 37L69 4Q78-2 87 4L136 37Q146 44 146 55V88" />
              <path d="M10 114Q10 130 27 130H63" />
              <path className={styles.logoBook} d="M79 106Q99 96 119 106V144Q99 134 79 144V106ZM119 106Q139 96 159 106V144Q139 134 119 144V106Z" />
            </g>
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
