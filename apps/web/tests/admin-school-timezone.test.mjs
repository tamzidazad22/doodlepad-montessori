import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')
const file = (p) => path.join(root, p)
const readSource = (relPath) => fs.readFileSync(path.join(root, relPath), 'utf8')

const schoolSettings = loadTypescript(file('src/lib/school-settings.ts'))
const moduleConfig = loadTypescript(file('src/lib/module-config.ts'))

test('COMMON_TIME_ZONES defines standard time zones and labels', () => {
  assert.ok(Array.isArray(schoolSettings.COMMON_TIME_ZONES), 'COMMON_TIME_ZONES must be an array')
  assert.equal(schoolSettings.COMMON_TIME_ZONES.length >= 10, true, 'COMMON_TIME_ZONES must have at least 10 zones')

  const values = schoolSettings.COMMON_TIME_ZONES.map((tz) => tz.value)
  assert.ok(values.includes('America/Chicago'), 'Contains Central')
  assert.ok(values.includes('America/New_York'), 'Contains Eastern')
  assert.ok(values.includes('America/Denver'), 'Contains Mountain')
  assert.ok(values.includes('America/Los_Angeles'), 'Contains Pacific')
  assert.ok(values.includes('America/Anchorage'), 'Contains Alaska')
  assert.ok(values.includes('Pacific/Honolulu'), 'Contains Hawaii')
  assert.ok(values.includes('America/Phoenix'), 'Contains Arizona')
  assert.ok(values.includes('America/Toronto'), 'Contains Toronto')
  assert.ok(values.includes('Europe/London'), 'Contains London')
  assert.ok(values.includes('UTC'), 'Contains UTC')

  // Verify all zones are valid IANA timezones according to Intl
  for (const tz of schoolSettings.COMMON_TIME_ZONES) {
    assert.doesNotThrow(() => {
      new Intl.DateTimeFormat(undefined, { timeZone: tz.value })
    }, `Timezone ${tz.value} should be valid IANA timezone`)
  }
})

test('formatTimeZoneLabel formats known time zones, defaults, and custom fallbacks', () => {
  // Defaults when empty/null/undefined
  assert.equal(schoolSettings.formatTimeZoneLabel(null), 'Central Time (America/Chicago)')
  assert.equal(schoolSettings.formatTimeZoneLabel(undefined), 'Central Time (America/Chicago)')
  assert.equal(schoolSettings.formatTimeZoneLabel(''), 'Central Time (America/Chicago)')

  // Known options
  assert.equal(schoolSettings.formatTimeZoneLabel('America/Chicago'), 'Central Time (CST/CDT)')
  assert.equal(schoolSettings.formatTimeZoneLabel('America/New_York'), 'Eastern Time (EST/EDT)')
  assert.equal(schoolSettings.formatTimeZoneLabel('Pacific/Honolulu'), 'Hawaii Time (HST)')
  assert.equal(schoolSettings.formatTimeZoneLabel('UTC'), 'UTC')

  // Unlisted or custom IANA zone fallback
  assert.equal(schoolSettings.formatTimeZoneLabel('Asia/Tokyo'), 'Asia/Tokyo')
  assert.equal(schoolSettings.formatTimeZoneLabel('Europe/Paris'), 'Europe/Paris')
})

test('isValidTimeZone validates real vs bogus time zones', () => {
  assert.equal(schoolSettings.isValidTimeZone('America/Chicago'), true)
  assert.equal(schoolSettings.isValidTimeZone('America/New_York'), true)
  assert.equal(schoolSettings.isValidTimeZone('UTC'), true)
  assert.equal(schoolSettings.isValidTimeZone('Europe/London'), true)

  assert.equal(schoolSettings.isValidTimeZone('Mars/Olympus_Mons'), false)
  assert.equal(schoolSettings.isValidTimeZone('Invalid/TZ'), false)
  assert.equal(schoolSettings.isValidTimeZone(''), false)
  assert.equal(schoolSettings.isValidTimeZone('   '), false)
  assert.equal(schoolSettings.isValidTimeZone(null), false)
  assert.equal(schoolSettings.isValidTimeZone(undefined), false)
  assert.equal(schoolSettings.isValidTimeZone(123), false)
})

test('buildSchoolConfigPayload supports optional time_zone', () => {
  const baseInput = {
    schoolId: 'school-123',
    name: ' Oakwood Academy ',
    philosophy: ' Classical ',
    visibility: { attendance: true },
  }

  // Without time_zone
  const payloadWithout = moduleConfig.buildSchoolConfigPayload(baseInput)
  assert.equal(payloadWithout.schoolId, 'school-123')
  assert.equal(payloadWithout.name, 'Oakwood Academy')
  assert.equal(payloadWithout.philosophy, 'Classical')
  assert.equal('time_zone' in payloadWithout, false, 'time_zone should be omitted when not provided')

  // With empty / whitespace time_zone
  const payloadEmpty = moduleConfig.buildSchoolConfigPayload({
    ...baseInput,
    time_zone: '   ',
  })
  assert.equal('time_zone' in payloadEmpty, false, 'Empty time_zone should be omitted')

  // With valid time_zone
  const payloadWith = moduleConfig.buildSchoolConfigPayload({
    ...baseInput,
    time_zone: '  America/Denver  ',
  })
  assert.equal(payloadWith.time_zone, 'America/Denver', 'time_zone should be trimmed and included')
})

test('admin schools route handles time_zone in GET, POST, and PATCH', () => {
  const routeContent = readSource('src/app/api/admin/schools/route.ts')

  // Helper
  assert.ok(routeContent.includes('function isValidTimeZone(tz: string): boolean'), 'Must define isValidTimeZone helper')

  // GET
  assert.ok(
    routeContent.includes(".select('id, name, philosophy, operator_id, created_at, module_visibility, time_zone')"),
    'GET query must select time_zone',
  )
  assert.ok(
    routeContent.includes("time_zone: (s as { time_zone?: string | null }).time_zone || 'America/Chicago'"),
    'GET enriched list must include time_zone defaulting to America/Chicago',
  )

  // POST
  assert.ok(
    routeContent.includes('body.time_zone ?? body.timeZone'),
    'POST must extract time_zone or timeZone from body',
  )
  assert.ok(
    routeContent.includes("time_zone: timeZone"),
    'POST must insert time_zone into schools table',
  )

  // PATCH
  assert.ok(
    routeContent.includes('updates.time_zone = rawTimeZone.trim()'),
    'PATCH must update time_zone when valid',
  )
  assert.ok(
    routeContent.includes("NextResponse.json({ error: 'Invalid time zone' }, { status: 400 })"),
    'PATCH must return 400 error on invalid time zone',
  )
  assert.ok(
    routeContent.includes("time_zone: (schoolRow as { time_zone?: string | null }).time_zone || 'America/Chicago'"),
    'PATCH enriched response must return time_zone',
  )
})

test('admin schools page integrates Time Zone in list and create modal', () => {
  const pageContent = readSource('src/app/admin/schools/page.tsx')

  // Interface
  assert.ok(pageContent.includes('time_zone?: string | null'), 'interface School must include time_zone')

  // Imports
  assert.ok(
    pageContent.includes('COMMON_TIME_ZONES') && pageContent.includes('formatTimeZoneLabel'),
    'page.tsx must import COMMON_TIME_ZONES and formatTimeZoneLabel',
  )

  // School card display
  assert.ok(
    pageContent.includes('formatTimeZoneLabel(s.time_zone)'),
    'School cards must render formatted time zone label',
  )

  // Create Modal
  assert.ok(
    pageContent.includes('setTimeZone(\'America/Chicago\')'),
    'openCreateModal must reset timeZone to America/Chicago',
  )
  assert.ok(
    pageContent.includes('time_zone: timeZone'),
    'handleCreateProfile must include time_zone in payload',
  )
  assert.ok(
    pageContent.includes('COMMON_TIME_ZONES.map('),
    'Create modal must render options from COMMON_TIME_ZONES',
  )
})

test('admin school config page and client integrate Time Zone edit and view states', () => {
  const configPageContent = readSource('src/app/admin/schools/[id]/config/page.tsx')
  const clientContent = readSource('src/app/admin/schools/[id]/config/SchoolConfigClient.tsx')

  // page.tsx selects and passes time_zone
  assert.ok(
    configPageContent.includes(".select('id, name, philosophy, module_visibility, time_zone')"),
    'Config page query must select time_zone',
  )
  assert.ok(
    configPageContent.includes("time_zone: (school as { time_zone?: string | null }).time_zone || 'America/Chicago'"),
    'Config page passes time_zone to SchoolConfigClient',
  )

  // SchoolConfigClient props and state
  assert.ok(clientContent.includes('time_zone?: string | null'), 'Props.school must include time_zone')
  assert.ok(clientContent.includes("time_zone: school.time_zone || 'America/Chicago'"), 'Initializes time_zone state')
  assert.ok(clientContent.includes('timeZone !== savedDetails.time_zone'), 'detailsDirty accounts for timeZone changes')
  assert.ok(clientContent.includes('time_zone: timeZone'), 'handleSave includes time_zone in buildSchoolConfigPayload')
  assert.ok(clientContent.includes('setTimeZone(savedDetails.time_zone)'), 'handleDiscard resets timeZone')

  // View and Edit mode
  assert.ok(clientContent.includes('formatTimeZoneLabel(timeZone)'), 'View mode renders formatted time zone')
  assert.ok(clientContent.includes('id="school-timezone"'), 'Edit mode renders time zone select')
})

test('LearningWorkspace hides session status selector when creating a new session', () => {
  const lwContent = readSource('src/components/LearningWorkspace.tsx')

  // Condition check
  assert.ok(
    lwContent.includes('{!seriesMode && Boolean(session.id) && ('),
    'Session status selector must check !seriesMode && Boolean(session.id)',
  )

  // Verify the logic
  const checkStatusDropdownVisible = (seriesMode, sessionId) => !seriesMode && Boolean(sessionId)

  assert.equal(checkStatusDropdownVisible(false, undefined), false, 'Hidden when creating session (undefined id)')
  assert.equal(checkStatusDropdownVisible(false, null), false, 'Hidden when creating session (null id)')
  assert.equal(checkStatusDropdownVisible(false, ''), false, 'Hidden when creating session (empty string id)')
  assert.equal(checkStatusDropdownVisible(false, 'session-abc'), true, 'Visible when editing existing standalone session')
  assert.equal(checkStatusDropdownVisible(true, 'session-abc'), false, 'Hidden when in seriesMode')
})

test('LearningWorkspace excludes meeting links from session.resources and disables generate button when link exists', () => {
  const lwContent = readSource('src/components/LearningWorkspace.tsx')

  // Meeting links excluded from resources in applyMeetingUrlToSession
  assert.ok(
    lwContent.includes('const cleanResources = (curr.resources || []).filter'),
    'applyMeetingUrlToSession must clean resources array',
  )
  assert.ok(
    !lwContent.includes("title: 'Online Meeting',\n              url,\n              kind: 'link'"),
    'applyMeetingUrlToSession must not push meeting links into resources',
  )

  // Generate button disabled when meet url exists
  assert.ok(
    lwContent.includes('disabled={generatingSessionMeet || Boolean(currentMeetUrl?.trim()) || !googleStatus?.connected}'),
    'Generate Google Meet Link button must be disabled when meeting URL already exists or when Google is disconnected',
  )
})

test('LearningWorkspace Join Online Meeting links open in new tab with stopPropagation', () => {
  const lwContent = readSource('src/components/LearningWorkspace.tsx')

  assert.ok(
    lwContent.includes("href={meetUrl.startsWith('http') ? meetUrl : `https://${meetUrl}`}"),
    'Join links must enforce https protocol',
  )
  assert.ok(
    lwContent.includes('target="_blank"'),
    'Join links must open in new tab',
  )
  assert.ok(
    lwContent.includes('rel="noopener noreferrer"'),
    'Join links must have noopener noreferrer',
  )
  assert.ok(
    lwContent.includes('onClick={(e) => e.stopPropagation()}'),
    'Join links must stop event propagation to avoid toggling card accordion',
  )
})
