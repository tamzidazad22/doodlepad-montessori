'use client'

import { useMemo, useState, type CSSProperties } from 'react'
import Link from 'next/link'
import { ArrowRight, Check, Clock3, Layers3, WalletCards } from 'lucide-react'
import {
  CATEGORIES,
  PRESETS,
  STUDENT_COUNTS,
  calculateConsolidationSavings,
  type SelectedTools,
} from '@/lib/consolidation-calculator'
import styles from './ToolConsolidationCalculator.module.css'

type PresetKey = 'starter' | 'typical' | 'sprawl'

const PRESET_KEYS: PresetKey[] = ['starter', 'typical', 'sprawl']
const currency = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })

function formatHours(hours: number) {
  return Number.isInteger(hours) ? hours.toString() : hours.toFixed(1)
}

export function ToolConsolidationCalculator() {
  const [selectedTools, setSelectedTools] = useState<SelectedTools>(() => ({ ...PRESETS.typical.tools }))
  const [studentCount, setStudentCount] = useState(PRESETS.typical.studentCount)
  const [activePreset, setActivePreset] = useState<PresetKey | null>('typical')

  const result = useMemo(
    () => calculateConsolidationSavings(selectedTools, studentCount),
    [selectedTools, studentCount]
  )

  function choosePreset(key: PresetKey) {
    const preset = PRESETS[key]
    setSelectedTools({ ...preset.tools })
    setStudentCount(preset.studentCount)
    setActivePreset(key)
  }

  function chooseTool(categoryId: string, toolId: string) {
    setSelectedTools((current) => ({ ...current, [categoryId]: toolId }))
    setActivePreset(null)
  }

  function chooseStudentCount(count: number) {
    setStudentCount(count)
    setActivePreset(null)
  }

  return (
    <section className={styles.section} aria-labelledby="consolidation-calculator-title">
      <div className={styles.inner}>
        <div className={styles.intro}>
          <p className={styles.eyebrow}>OPERATIONS CONSOLIDATION CALCULATOR</p>
          <h2 id="consolidation-calculator-title">
            See how much time &amp; money you save by replacing tool sprawl.
          </h2>
          <p>
            Most microschools juggle 4 to 7 disconnected apps for tuition, attendance, family messages,
            and forms. Pick your current stack below to see your consolidation score and projected savings.
          </p>
        </div>

        <div className={styles.presetRow} role="group" aria-label="Quick calculator presets">
          <span>Try a common stack</span>
          <div className={styles.presetButtons}>
            {PRESET_KEYS.map((key) => (
              <button
                key={key}
                type="button"
                className={activePreset === key ? styles.presetActive : undefined}
                aria-pressed={activePreset === key}
                onClick={() => choosePreset(key)}
              >
                {PRESETS[key].buttonLabel}
              </button>
            ))}
          </div>
        </div>

        <div className={styles.calculatorGrid}>
          <div className={styles.builder}>
            <fieldset className={styles.sizeSelector}>
              <legend>How many learners are enrolled?</legend>
              <div>
                {STUDENT_COUNTS.map((count) => (
                  <button
                    key={count}
                    type="button"
                    aria-pressed={studentCount === count}
                    className={studentCount === count ? styles.sizeActive : undefined}
                    onClick={() => chooseStudentCount(count)}
                  >
                    <strong>{count}</strong>
                    <span>learners</span>
                  </button>
                ))}
              </div>
            </fieldset>

            <div className={styles.categories}>
              {CATEGORIES.map((category, index) => (
                <fieldset className={styles.category} key={category.id}>
                  <legend>
                    <span>{String(index + 1).padStart(2, '0')}</span>
                    {category.label}
                  </legend>
                  <div className={styles.toolChips}>
                    {category.tools.map((tool) => {
                      const selected = selectedTools[category.id] === tool.id
                      return (
                        <button
                          key={tool.id}
                          type="button"
                          aria-pressed={selected}
                          className={selected ? styles.toolActive : undefined}
                          onClick={() => chooseTool(category.id, tool.id)}
                        >
                          <span className={styles.checkmark} aria-hidden="true">
                            {selected && <Check size={12} strokeWidth={3} />}
                          </span>
                          <span>
                            <strong>{tool.label}</strong>
                            <small>
                              ${currency.format(tool.monthlyUSD)}/mo · {formatHours(tool.weeklyHours)} hrs/wk
                            </small>
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </fieldset>
              ))}
            </div>
          </div>

          <aside className={styles.scorecard} aria-live="polite" aria-atomic="true">
            <div className={styles.scoreHeader}>
              <div>
                <p>Your consolidation score</p>
                <div className={styles.scoreValue}>
                  <strong>{result.consolidationScore}</strong>
                  <span>/ 100</span>
                </div>
              </div>
              <div
                className={styles.scoreDial}
                style={{ '--score': `${result.consolidationScore * 3.6}deg` } as CSSProperties}
                aria-hidden="true"
              >
                <span>{result.consolidationScore}</span>
              </div>
            </div>
            <p className={styles.badge}>{result.scoreBadge}</p>

            <div className={styles.metrics}>
              <div>
                <span className={styles.metricIcon}><WalletCards size={17} aria-hidden="true" /></span>
                <p>Annual savings</p>
                <strong>${currency.format(result.netAnnualSavings)} <span>/ year</span></strong>
                <small>in software consolidation</small>
              </div>
              <div>
                <span className={styles.metricIcon}><Clock3 size={17} aria-hidden="true" /></span>
                <p>Time recovered</p>
                <strong>{formatHours(result.weeklyHoursSaved)} hrs <span>/ week</span></strong>
                <small>back for teaching &amp; families</small>
              </div>
              <div>
                <span className={styles.metricIcon}><Layers3 size={17} aria-hidden="true" /></span>
                <p>Stack simplification</p>
                <strong>{result.activeToolCount} apps <span>→ 1</span></strong>
                <small>one shared platform</small>
              </div>
            </div>

            <p className={styles.summary}>
              Your current stack costs <strong>~${currency.format(result.totalMonthlySpend)}/mo</strong> and
              consumes <strong>~{formatHours(result.totalWeeklyHours)} hrs/week</strong> in duplicate entry.
              Doodlepad replaces all disconnected tools with one unified microschool OS and transparent custom quote — with zero sync overhead.
            </p>

            <div className={styles.actions}>
              <Link href="/pilot" className={styles.primaryButton}>
                Request a quote <ArrowRight size={16} aria-hidden="true" />
              </Link>
              <Link href="/#essentials" className={styles.secondaryButton}>See the essentials</Link>
            </div>
            <p className={styles.methodNote}>Estimates use 4.2 weeks per month and 70% less fragmented admin work.</p>
          </aside>
        </div>
      </div>
    </section>
  )
}

export default ToolConsolidationCalculator
