import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from '../helpers/load-typescript.mjs'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const nav: any = loadTypescript(fileURLToPath(new URL('../../src/lib/navigation.ts', import.meta.url)))
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mods: any = loadTypescript(fileURLToPath(new URL('../../src/lib/modules.ts', import.meta.url)))
const { primaryNavigation, filterNavigationByModules } = nav
const { ARCHETYPE_PRESETS, normalizeModuleVisibility, DEFAULT_MODULE_VISIBILITY } = mods

const ARCHETYPES = ['microschool', 'hybrid_microschool', 'childcare', 'elementary'] as const
type Link = { href: string; label: string }
type Group = { groupTitle?: string; links: Link[] }

const hrefs = (groups: Group[]) => groups.flatMap((g) => g.links.map((l) => l.href))
const finance = (groups: Group[]) => groups.find((g) => g.groupTitle === 'Finance')
const visible = (arch: string, vis: unknown): Group[] =>
  filterNavigationByModules(primaryNavigation('operator', arch), vis, arch)

const FINANCE = {
  '/billing': ['billing.tuition_invoicing'],
  '/staff?tab=timesheets': ['staff.timeclock_timesheets'],
  '/staff': ['staff.directory_roles'],
  '/payroll': ['payroll.wages_compensation'],
} as const

const CURRICULUM = {
  '/curriculum': 'curriculum.activity_library',
  '/weekly-theme': 'curriculum.weekly_themes',
} as const

test('curriculum links are bound to their specific submodules', () => {
  for (const arch of ARCHETYPES) {
    const links = primaryNavigation('operator', arch).flatMap((g: Group) => g.links) as Array<Link & { submodule?: string }>
    for (const [href, key] of Object.entries(CURRICULUM)) {
      const link = links.find((l) => l.href === href)
      if (link) assert.equal(link.submodule, key, `${arch} ${href}`)
    }
  }

  const teacherLink = primaryNavigation('teacher_guide', 'microschool')
    .flatMap((g: Group) => g.links)
    .find((l: Link) => l.href === '/weekly-theme') as Link & { submodule?: string }
  assert.equal(teacherLink.submodule, 'curriculum.weekly_themes')
})

test('curriculum submodule toggles hide only their matching links', () => {
  const base = { ...ARCHETYPE_PRESETS.microschool }
  const weeklyOff = hrefs(visible('microschool', { ...base, 'curriculum.weekly_themes': false }))
  assert.ok(weeklyOff.includes('/curriculum'))
  assert.ok(!weeklyOff.includes('/weekly-theme'))

  const libraryOff = hrefs(visible('microschool', { ...base, 'curriculum.activity_library': false }))
  assert.ok(!libraryOff.includes('/curriculum'))
  assert.ok(libraryOff.includes('/weekly-theme'))
})

test('finance links are bound to real submodule keys in every archetype', () => {
  for (const arch of ARCHETYPES) {
    const links = primaryNavigation('operator', arch).flatMap((g: Group) => g.links) as Array<Link & { submodule?: string; alternateSubmodule?: string }>
    for (const [href, keys] of Object.entries(FINANCE)) {
      const link = links.find((l) => l.href === href)!
      assert.deepEqual([link.submodule, link.alternateSubmodule].filter(Boolean), keys, `${arch} ${href}`)
    }
  }
})

for (const arch of ARCHETYPES) {
  test(`${arch}: each finance link shown/hidden by its submodule`, () => {
    const base = { ...ARCHETYPE_PRESETS[arch] }
    for (const [href, keys] of Object.entries(FINANCE)) {
      assert.ok(hrefs(visible(arch, base)).includes(href), `${href} shown by default`)
      const off = { ...base }
      for (const k of keys) off[k] = false
      const out = hrefs(visible(arch, off))
      assert.ok(!out.includes(href), `${href} hidden`)
      for (const other of Object.keys(FINANCE).filter((h) => h !== href)) assert.ok(out.includes(other), `${other} unaffected`)
    }
  })

  test(`${arch}: group omitted when no finance submodule is active`, () => {
    const off = { ...ARCHETYPE_PRESETS[arch] }
    for (const k of Object.values(FINANCE).flat()) off[k] = false
    off.billing = false
    const groups = visible(arch, off)
    assert.equal(finance(groups), undefined)
    assert.ok(groups.every((g) => g.links.length > 0))
    assert.ok(groups.some((g) => g.groupTitle === 'Administration'))
  })

  test(`${arch}: default preset and legacy record keep every previously shown link`, () => {
    const all = hrefs(primaryNavigation('operator', arch))
    assert.deepEqual(hrefs(visible(arch, ARCHETYPE_PRESETS[arch])), all.filter((h) => hrefs(visible(arch, ARCHETYPE_PRESETS[arch])).includes(h)))
    for (const h of ['/billing', '/staff', '/payroll']) assert.ok(hrefs(visible(arch, ARCHETYPE_PRESETS[arch])).includes(h), h)
    // Legacy-only DB record (no submodule keys), raw and normalized.
    const legacy = { portfolios: true, curriculum: true, gradebook: true, daily_care: true, health_safety: true, attendance: true, scheduling: true, billing: true, vouchers_esa: true, feed: true, communication: true, forms: true }
    const rawOut = hrefs(visible(arch, legacy))
    assert.deepEqual(rawOut, all)
    assert.deepEqual(hrefs(visible(arch, normalizeModuleVisibility(legacy))), all)
  })
}

test('legacy billing=false still hides billing; staff and payroll stay visible', () => {
  const legacy = { ...DEFAULT_MODULE_VISIBILITY }
  for (const k of Object.keys(legacy).filter((k) => k.startsWith('billing.'))) delete legacy[k]
  legacy.billing = false
  const raw = hrefs(visible('microschool', legacy))
  assert.ok(!raw.includes('/billing'))
  assert.ok(raw.includes('/staff') && raw.includes('/payroll'))
  const normalized = hrefs(visible('microschool', normalizeModuleVisibility(legacy)))
  assert.ok(!normalized.includes('/billing'))
  assert.ok(normalized.includes('/staff') && normalized.includes('/payroll'))
})

test('staff directory and timesheets links are independently controlled by their submodules', () => {
  const v = { ...ARCHETYPE_PRESETS.microschool, 'staff.directory_roles': false, 'staff.timeclock_timesheets': true }
  const out = hrefs(visible('microschool', v))
  assert.ok(!out.includes('/staff'), '/staff hidden when directory_roles false')
  assert.ok(out.includes('/staff?tab=timesheets'), '/staff?tab=timesheets visible when timeclock_timesheets true')

  const v2 = { ...ARCHETYPE_PRESETS.microschool, 'staff.directory_roles': true, 'staff.timeclock_timesheets': false }
  const out2 = hrefs(visible('microschool', v2))
  assert.ok(out2.includes('/staff'), '/staff visible when directory_roles true')
  assert.ok(!out2.includes('/staff?tab=timesheets'), '/staff?tab=timesheets hidden when timeclock_timesheets false')
})

test('submodule beats module when both are on a link; unknown keys fall back to module', () => {
  const groups = [{ links: [{ href: '/x', label: 'X', section: 'x', module: 'billing', submodule: 'billing.tuition_invoicing' }] }]
  assert.equal(filterNavigationByModules(groups, { billing: true, 'billing.tuition_invoicing': false }).length, 0)
  assert.equal(filterNavigationByModules(groups, { billing: true }).length, 1)
  assert.equal(filterNavigationByModules(groups, { billing: false }).length, 0)
})

test('links with neither module nor submodule always show', () => {
  const g = visible('microschool', { ...ARCHETYPE_PRESETS.microschool, billing: false })
  assert.ok(hrefs(g).includes('/dashboard') && hrefs(g).includes('/settings'))
})

test('audit: operator, teacher, and parent navigation links are correctly bound to submodules', () => {
  // 1. Operator links across archetypes
  for (const arch of ARCHETYPES) {
    const opLinks = primaryNavigation('operator', arch).flatMap((g: Group) => g.links) as Array<Link & { module?: string; submodule?: string; alternateSubmodule?: string }>

    const enrolment = opLinks.find((l) => l.href === '/enrolment')!
    assert.equal(enrolment.module, 'admissions', `${arch} /enrolment module`)
    assert.equal(enrolment.submodule, 'admissions.inquiries_waitlist', `${arch} /enrolment submodule`)
    assert.equal(enrolment.alternateSubmodule, 'admissions.registration_contracts', `${arch} /enrolment alternateSubmodule`)

    const newsletters = opLinks.find((l) => l.href === '/newsletters')!
    assert.equal(newsletters.submodule, 'newsletters.distribution', `${arch} /newsletters submodule`)
    assert.equal(newsletters.alternateSubmodule, 'newsletters.block_editor', `${arch} /newsletters alternateSubmodule`)

    const forms = opLinks.find((l) => l.href === '/forms')!
    assert.equal(forms.submodule, 'forms.builder_templates', `${arch} /forms submodule`)
    assert.equal(forms.alternateSubmodule, 'forms.sharing_distribution', `${arch} /forms alternateSubmodule`)

    const attendance = opLinks.find((l) => l.href === '/attendance')!
    assert.equal(attendance.submodule, 'attendance.daily_roster', `${arch} /attendance submodule`)
    assert.equal(attendance.alternateSubmodule, 'daily_care.infant_toddler_routines', `${arch} /attendance alternateSubmodule`)

    const learning = opLinks.find((l) => l.href === '/learning-progress')
    if (learning) {
      assert.equal(learning.submodule, 'portfolios.milestones_evidence', `${arch} /learning-progress submodule`)
      assert.equal(learning.alternateSubmodule, 'gradebook.report_cards', `${arch} /learning-progress alternateSubmodule`)
    }

    const classes = opLinks.find((l) => l.href === '/classes')!
    assert.equal(classes.submodule, 'scheduling.timetables_routines', `${arch} /classes submodule`)
    assert.equal(classes.alternateSubmodule, 'scheduling.recurring_rooms', `${arch} /classes alternateSubmodule`)

    const sessions = opLinks.find((l) => l.href === '/sessions')
    if (sessions) {
      assert.equal(sessions.submodule, 'scheduling.timetables_routines', `${arch} /sessions submodule`)
      assert.equal(sessions.alternateSubmodule, 'scheduling.recurring_rooms', `${arch} /sessions alternateSubmodule`)
    }

    if (arch === 'hybrid_microschool') {
      const gradebook = opLinks.find((l) => l.href === '/gradebook')!
      assert.equal(gradebook.submodule, 'gradebook.academic_grading', `${arch} /gradebook submodule`)
      assert.equal(gradebook.alternateSubmodule, 'gradebook.report_cards', `${arch} /gradebook alternateSubmodule`)
    }
  }

  // 2. Teacher links
  const teacherChildcare = primaryNavigation('teacher_guide', 'childcare').flatMap((g: Group) => g.links) as Array<Link & { submodule?: string; alternateSubmodule?: string }>
  const roomLog = teacherChildcare.find((l) => l.href === '/classes/room-log')!
  assert.equal(roomLog.submodule, 'daily_care.infant_toddler_routines')

  const teacherMicro = primaryNavigation('teacher_guide', 'microschool').flatMap((g: Group) => g.links) as Array<Link & { submodule?: string; alternateSubmodule?: string }>
  const teacherClasses = teacherMicro.find((l) => l.href === '/teacher-classes' || l.href === '/classes')!
  assert.equal(teacherClasses.submodule, 'scheduling.timetables_routines')
  assert.equal(teacherClasses.alternateSubmodule, 'scheduling.recurring_rooms')

  const teacherSessions = teacherMicro.find((l) => l.href === '/sessions')!
  assert.equal(teacherSessions.submodule, 'scheduling.timetables_routines')
  assert.equal(teacherSessions.alternateSubmodule, 'scheduling.recurring_rooms')

  const teacherHybrid = primaryNavigation('teacher_guide', 'hybrid_microschool').flatMap((g: Group) => g.links) as Array<Link & { submodule?: string; alternateSubmodule?: string }>
  const teacherGradebook = teacherHybrid.find((l) => l.href === '/gradebook')!
  assert.equal(teacherGradebook.submodule, 'gradebook.academic_grading')
  assert.equal(teacherGradebook.alternateSubmodule, 'gradebook.report_cards')

  // 3. Parent links
  const parentLinks = primaryNavigation('parent').flatMap((g: Group) => g.links) as Array<Link & { submodule?: string; alternateSubmodule?: string }>
  const parentFeed = parentLinks.find((l) => l.href === '/parents/feed')!
  assert.equal(parentFeed.submodule, 'feed.classroom_moments')

  const parentBilling = parentLinks.find((l) => l.href === '/parents/billing')!
  assert.equal(parentBilling.submodule, 'billing.tuition_invoicing')

  const parentNewsletters = parentLinks.find((l) => l.href === '/parents/newsletters' || l.href === '/newsletters')!
  assert.equal(parentNewsletters.submodule, 'newsletters.distribution')
  assert.equal(parentNewsletters.alternateSubmodule, 'newsletters.block_editor')

  const parentForms = parentLinks.find((l) => l.href === '/forms')!
  assert.equal(parentForms.submodule, 'forms.builder_templates')
  assert.equal(parentForms.alternateSubmodule, 'forms.sharing_distribution')
})

test('audit: toggling submodules dynamically shows or hides links across roles', () => {
  const baseOp = { ...ARCHETYPE_PRESETS.microschool }

  // /newsletters: hidden when both distribution and block_editor are false
  const newsOff = hrefs(filterNavigationByModules(primaryNavigation('operator', 'microschool'), { ...baseOp, 'newsletters.distribution': false, 'newsletters.block_editor': false }))
  assert.ok(!newsOff.includes('/newsletters'), '/newsletters hidden when both submodules off')
  const newsOneOn = hrefs(filterNavigationByModules(primaryNavigation('operator', 'microschool'), { ...baseOp, 'newsletters.distribution': true, 'newsletters.block_editor': false }))
  assert.ok(newsOneOn.includes('/newsletters'), '/newsletters visible when one submodule on')

  // /forms: hidden when both builder_templates and sharing_distribution are false
  const formsOff = hrefs(filterNavigationByModules(primaryNavigation('operator', 'microschool'), { ...baseOp, 'forms.builder_templates': false, 'forms.sharing_distribution': false }))
  assert.ok(!formsOff.includes('/forms'), '/forms hidden when both submodules off')
  const formsOneOn = hrefs(filterNavigationByModules(primaryNavigation('operator', 'microschool'), { ...baseOp, 'forms.builder_templates': false, 'forms.sharing_distribution': true }))
  assert.ok(formsOneOn.includes('/forms'), '/forms visible when alternate submodule on')

  // /enrolment: respects admissions alias and canonical enrolment submodules
  const enrolOff = hrefs(filterNavigationByModules(primaryNavigation('operator', 'microschool'), { ...baseOp, 'admissions.inquiries_waitlist': false, 'admissions.registration_contracts': false }))
  assert.ok(!enrolOff.includes('/enrolment'), '/enrolment hidden when both admissions submodules off')
  const enrolCanonicalOff = hrefs(filterNavigationByModules(primaryNavigation('operator', 'microschool'), { ...baseOp, 'enrolment.inquiry_waitlist': false, 'enrolment.offers_contracts': false }))
  assert.ok(!enrolCanonicalOff.includes('/enrolment'), '/enrolment hidden when canonical enrolment submodules off')
  const enrolOn = hrefs(filterNavigationByModules(primaryNavigation('operator', 'microschool'), { ...baseOp, 'admissions.inquiries_waitlist': true, 'admissions.registration_contracts': false }))
  assert.ok(enrolOn.includes('/enrolment'), '/enrolment visible when inquiries_waitlist on')

  // /attendance: hidden when daily_roster and infant_toddler_routines (and canonical student_roster) are false
  const attOff = hrefs(filterNavigationByModules(primaryNavigation('operator', 'microschool'), { ...baseOp, 'attendance.daily_roster': false, 'attendance.student_roster': false, 'daily_care.infant_toddler_routines': false }))
  assert.ok(!attOff.includes('/attendance'), '/attendance hidden when attendance submodules off')
  const attOn = hrefs(filterNavigationByModules(primaryNavigation('operator', 'microschool'), { ...baseOp, 'attendance.daily_roster': true, 'daily_care.infant_toddler_routines': false }))
  assert.ok(attOn.includes('/attendance'), '/attendance visible when daily_roster on')

  // /learning-progress: hidden when milestones_evidence (and living_portfolios) and report_cards are false
  const learnOff = hrefs(filterNavigationByModules(primaryNavigation('operator', 'microschool'), { ...baseOp, 'portfolios.milestones_evidence': false, 'portfolios.living_portfolios': false, 'gradebook.report_cards': false }))
  assert.ok(!learnOff.includes('/learning-progress'), '/learning-progress hidden when portfolios and report cards off')
  const learnOn = hrefs(filterNavigationByModules(primaryNavigation('operator', 'microschool'), { ...baseOp, 'portfolios.milestones_evidence': true, 'gradebook.report_cards': false }))
  assert.ok(learnOn.includes('/learning-progress'), '/learning-progress visible when milestones_evidence on')

  // /classes and /sessions: hidden when timetables_routines (and daily_sessions) and recurring_rooms are false
  const schedOff = hrefs(filterNavigationByModules(primaryNavigation('operator', 'microschool'), { ...baseOp, 'scheduling.timetables_routines': false, 'scheduling.daily_sessions': false, 'scheduling.recurring_rooms': false }))
  assert.ok(!schedOff.includes('/classes'), '/classes hidden when scheduling submodules off')
  assert.ok(!schedOff.includes('/sessions'), '/sessions hidden when scheduling submodules off')
  const schedOn = hrefs(filterNavigationByModules(primaryNavigation('operator', 'microschool'), { ...baseOp, 'scheduling.timetables_routines': true, 'scheduling.recurring_rooms': false }))
  assert.ok(schedOn.includes('/classes'), '/classes visible when timetables_routines on')
  assert.ok(schedOn.includes('/sessions'), '/sessions visible when timetables_routines on')

  // /gradebook in hybrid microschool
  const baseHybrid = { ...ARCHETYPE_PRESETS.hybrid_microschool }
  const gradeOff = hrefs(filterNavigationByModules(primaryNavigation('operator', 'hybrid_microschool'), { ...baseHybrid, 'gradebook.academic_grading': false, 'gradebook.report_cards': false }))
  assert.ok(!gradeOff.includes('/gradebook'), '/gradebook hidden when both gradebook submodules off')
  const gradeOn = hrefs(filterNavigationByModules(primaryNavigation('operator', 'hybrid_microschool'), { ...baseHybrid, 'gradebook.academic_grading': false, 'gradebook.report_cards': true }))
  assert.ok(gradeOn.includes('/gradebook'), '/gradebook visible when report_cards on')

  // Teacher guide childcare: /classes/room-log
  const baseCare = { ...ARCHETYPE_PRESETS.childcare }
  const roomOff = hrefs(filterNavigationByModules(primaryNavigation('teacher_guide', 'childcare'), { ...baseCare, 'daily_care.infant_toddler_routines': false }))
  assert.ok(!roomOff.includes('/classes/room-log'), '/classes/room-log hidden in teacher_guide childcare when routines off')
  const roomOn = hrefs(filterNavigationByModules(primaryNavigation('teacher_guide', 'childcare'), { ...baseCare, 'daily_care.infant_toddler_routines': true }))
  assert.ok(roomOn.includes('/classes/room-log'), '/classes/room-log visible in teacher_guide childcare when routines on')

  // Parent links: /parents/feed and /parents/billing
  const baseParent = { ...DEFAULT_MODULE_VISIBILITY, feed: true }
  const parentFeedOff = hrefs(filterNavigationByModules(primaryNavigation('parent'), { ...baseParent, 'feed.classroom_moments': false }))
  assert.ok(!parentFeedOff.includes('/parents/feed'), '/parents/feed hidden when classroom_moments false')
  const parentBillingOff = hrefs(filterNavigationByModules(primaryNavigation('parent'), { ...baseParent, 'billing.tuition_invoicing': false }))
  assert.ok(!parentBillingOff.includes('/parents/billing'), '/parents/billing hidden when tuition_invoicing false')
  const parentBothOn = hrefs(filterNavigationByModules(primaryNavigation('parent'), { ...baseParent, 'feed.classroom_moments': true, 'billing.tuition_invoicing': true }))
  assert.ok(parentBothOn.includes('/parents/feed'), '/parents/feed visible when moments true')
  assert.ok(parentBothOn.includes('/parents/billing'), '/parents/billing visible when tuition_invoicing true')
})
