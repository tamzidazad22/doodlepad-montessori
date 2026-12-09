#!/usr/bin/env node
/**
 * Multi-Tenant Blast Radius Assessment Tool
 * Usage: node scripts/check-tenant-blast-radius.mjs [file1 file2 ...]
 * If no files provided, auto-discovers modified files via git.
 */

import { execSync } from 'node:child_process'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

// ---------------------------------------------------------------------------
// Shared surface patterns
// ---------------------------------------------------------------------------
const SHARED_SURFACE_PATTERNS = [
  // Layouts
  /layout\.(tsx|jsx|js)$/,
  // Navigation & sidebar
  /src\/lib\/navigation\.(ts|js)$/,
  /components\/layout\/Sidebar\.(tsx|jsx|js)$/,
  /components\/Navigation[^/]*\.(tsx|jsx|js)$/,
  /components\/nav[^/]*\.(tsx|jsx|js)$/i,
  // Taxonomy & module config
  /src\/lib\/modules\.(ts|js)$/,
  /src\/lib\/module-config\.(ts|js)$/,
  // Database & migrations
  /supabase\/migrations\//,
  /types\/database\.types\.(ts|js)$/,
  /types\/supabase\.(ts|js)$/,
  /lib\/supabase[^/]*\.(ts|js)$/,
  // Core middleware & auth
  /^(apps\/web\/)?middleware\.(ts|js)$/,
  /^(apps\/web\/)?src\/middleware\.(ts|js)$/,
  /src\/lib\/auth\.(ts|js)$/,
  /lib\/auth[^/]*\.(ts|js)$/,
]

/** Returns true if the file path matches a known shared/multi-tenant surface. */
export function isSharedSurface(filePath) {
  const normalised = filePath.replace(/\\/g, '/')
  return SHARED_SURFACE_PATTERNS.some((p) => p.test(normalised))
}

// ---------------------------------------------------------------------------
// Module mapping
// ---------------------------------------------------------------------------
const MODULE_MAP = [
  {
    patterns: [/attendance/i, /kiosk/i, /timeclock/i, /door.tablet/i],
    domain: 'operations',
    module: 'attendance_presence',
    legacy: 'attendance',
  },
  {
    patterns: [/daily.care/i, /diaper/i, /nap/i, /infant/i, /toddler/i, /routine/i],
    domain: 'operations',
    module: 'daily_care_logs',
    legacy: 'daily_care',
  },
  {
    patterns: [/health.safety/i, /allerg/i, /medical/i, /emergency.pickup/i, /evacuation/i],
    domain: 'operations',
    module: 'health_safety',
    legacy: 'health_safety',
  },
  {
    patterns: [/portfolio/i, /mastery/i, /progress.report/i],
    domain: 'academics',
    module: 'progress_portfolios',
    legacy: 'portfolios',
  },
  {
    patterns: [/gradebook/i, /grade/i, /report.card/i, /standard/i],
    domain: 'academics',
    module: 'gradebook_evaluation',
    legacy: 'gradebook',
  },
  {
    patterns: [/curriculum/i, /weekly.theme/i, /whiteboard/i, /assignment/i, /activity.library/i, /parent.education/i],
    domain: 'academics',
    module: 'curriculum_pedagogy',
    legacy: 'curriculum',
  },
  {
    patterns: [/session/i, /class(?!room)/i, /cohort/i, /timetable/i, /studio/i],
    domain: 'academics',
    module: 'classes_cohorts',
    legacy: 'scheduling',
  },
  {
    patterns: [/schedul/i, /calendar/i],
    domain: 'operations',
    module: 'schedule_timetables',
    legacy: 'scheduling',
  },
  {
    patterns: [/billing/i, /tuition/i, /invoice/i, /payment/i, /receipt/i, /ledger/i],
    domain: 'finance',
    module: 'tuition_billing',
    legacy: 'billing',
  },
  {
    patterns: [/voucher/i, /esa/i, /school.choice/i],
    domain: 'finance',
    module: 'vouchers_esa',
    legacy: 'vouchers_esa',
  },
  {
    patterns: [/feed/i, /photo/i, /classroom.moment/i],
    domain: 'community',
    module: 'photo_feed',
    legacy: 'feed',
  },
  {
    patterns: [/communication/i, /chat/i, /messag/i, /announcement/i, /newsletter/i],
    domain: 'community',
    module: 'messaging_announcements',
    legacy: 'communication',
  },
  {
    patterns: [/form/i, /waiver/i, /enrolment.packet/i, /enrollment.packet/i],
    domain: 'admissions',
    module: 'forms_waivers',
    legacy: 'forms',
  },
  {
    patterns: [/student/i, /famil/i, /enrolment/i, /enrollment/i, /admission/i, /inquiry/i, /waitlist/i],
    domain: 'admissions',
    module: 'students_families',
    legacy: null,
  },
  {
    patterns: [/staff/i, /payroll/i, /compensation/i, /timesheet/i, /paystub/i],
    domain: 'administration',
    module: 'staff_management',
    legacy: null,
  },
  {
    patterns: [/setting/i, /admin/i, /role/i, /permission/i, /branding/i, /onboarding/i],
    domain: 'administration',
    module: 'system_settings',
    legacy: null,
  },
]

/** Maps a file path to its best-matching module descriptor (or null). */
export function mapFileToModule(filePath) {
  const normalised = filePath.replace(/\\/g, '/')
  // Test the full path and basename separately
  const basename = path.basename(normalised)
  const parts = [normalised, basename]

  for (const entry of MODULE_MAP) {
    for (const pattern of entry.patterns) {
      if (parts.some((p) => pattern.test(p))) {
        return { domain: entry.domain, module: entry.module, legacy: entry.legacy }
      }
    }
  }
  return null
}

// ---------------------------------------------------------------------------
// File discovery
// ---------------------------------------------------------------------------
function getModifiedFiles() {
  let raw = ''
  try {
    raw = execSync('git status --porcelain', { encoding: 'utf8' })
  } catch {
    return []
  }

  const files = raw
    .split('\n')
    .filter(Boolean)
    .map((line) => line.slice(3).trim())
    .filter(Boolean)

  if (files.length > 0) return files

  // Working tree is clean — inspect latest commit
  try {
    raw = execSync('git diff --name-only HEAD~1 HEAD', { encoding: 'utf8' })
    return raw.split('\n').filter(Boolean)
  } catch {
    return []
  }
}

// ---------------------------------------------------------------------------
// Assessment
// ---------------------------------------------------------------------------
export function assessBlastRadius(files) {
  const sharedFiles = files.filter((f) => isSharedSurface(f))
  const moduleHits = []

  for (const f of files) {
    const mod = mapFileToModule(f)
    if (mod) {
      // Avoid duplicate domain+module pairs
      const key = `${mod.domain}:${mod.module}`
      if (!moduleHits.some((h) => `${h.domain}:${h.module}` === key)) {
        moduleHits.push({ ...mod, file: f })
      }
    }
  }

  let riskRating = 'LOW'
  if (sharedFiles.length > 0) {
    riskRating = 'HIGH'
  } else if (moduleHits.length > 1) {
    riskRating = 'MEDIUM'
  }

  return { files, sharedFiles, moduleHits, riskRating }
}

// ---------------------------------------------------------------------------
// Report rendering
// ---------------------------------------------------------------------------
function renderReport({ files, sharedFiles, moduleHits, riskRating }) {
  const lines = []

  lines.push('═══════════════════════════════════════════════════════════════')
  lines.push(' TENANT IMPACT & BLAST RADIUS BRIEFING')
  lines.push('═══════════════════════════════════════════════════════════════')
  lines.push('')

  // 1. Files inspected
  lines.push(`Files inspected (${files.length}):`)
  for (const f of files) lines.push(`  • ${f}`)
  lines.push('')

  // 2. Shared surfaces
  lines.push(`Shared surfaces touched (${sharedFiles.length}):`)
  if (sharedFiles.length === 0) {
    lines.push('  ✓ None detected')
  } else {
    for (const f of sharedFiles) lines.push(`  ⚠  ${f}`)
  }
  lines.push('')

  // 3. Module mapping
  lines.push(`Module mapping (${moduleHits.length} domains/modules):`)
  if (moduleHits.length === 0) {
    lines.push('  (no module matches)')
  } else {
    for (const h of moduleHits) {
      const legacy = h.legacy ? ` [legacy: ${h.legacy}]` : ''
      lines.push(`  • Domain: ${h.domain}  →  Module: ${h.module}${legacy}`)
    }
  }
  lines.push('')

  // 4. Risk rating
  const riskIcon = riskRating === 'HIGH' ? '🔴' : riskRating === 'MEDIUM' ? '🟡' : '🟢'
  lines.push(`Risk Rating: ${riskIcon} ${riskRating}`)
  lines.push('')

  // 5. Briefing template
  lines.push('───────────────────────────────────────────────────────────────')
  lines.push('1. CLIENT ORIGIN & TARGET SCOPE')
  lines.push('   Originating school/client: [fill in]')
  lines.push(`   Scope classification: ${sharedFiles.length > 0 ? 'Universal Platform-Wide' : 'Tenant-Isolated (needs verification)'}`)
  lines.push('')
  lines.push('2. TOUCHED MODULES & SUBMODULES')
  if (moduleHits.length === 0) {
    lines.push('   No module matches found — verify manually against apps/web/src/lib/modules.ts')
  } else {
    for (const h of moduleHits) {
      lines.push(`   • ${h.domain} / ${h.module}`)
    }
  }
  lines.push('')
  lines.push('3. CROSS-CLIENT IMPACT & RISK ASSESSMENT')
  lines.push('   childcare         : [assess impact]')
  lines.push('   elementary        : [assess impact]')
  lines.push('   hybrid_microschool: [assess impact]')
  lines.push('   microschool       : [assess impact]')
  lines.push(`   Risk: ${riskRating}${sharedFiles.length > 0 ? ' — shared surface altered, human approval required' : ''}`)
  lines.push('')
  lines.push('4. BACKWARD COMPATIBILITY & ISOLATION STRATEGY')
  lines.push('   Isolation mechanism: [module_visibility flag / school_id boundary / feature gate]')
  lines.push('   Fallback when disabled: [describe]')
  lines.push('   DB/schema safety: [additive nullable columns / non-breaking migration / RLS]')
  lines.push('')

  if (riskRating === 'HIGH') {
    lines.push('⛔  MANDATORY HUMAN APPROVAL GATE TRIGGERED')
    lines.push('    One or more shared cross-tenant surfaces are modified.')
    lines.push('    Present this briefing to the human operator and obtain explicit sign-off')
    lines.push('    before landing, merging, or deploying these changes.')
  }

  lines.push('═══════════════════════════════════════════════════════════════')
  return lines.join('\n')
}

// ---------------------------------------------------------------------------
// Main — only runs when invoked directly (not when imported by tests)
// ---------------------------------------------------------------------------
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2)
  const files = args.length > 0 ? args : getModifiedFiles()

  const result = assessBlastRadius(files)
  console.log(renderReport(result))
  process.exit(0)
}
