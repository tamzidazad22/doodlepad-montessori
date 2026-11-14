import test from 'node:test'
import assert from 'node:assert/strict'
import {
  SHOWCASE_FEATURES,
  getShowcaseFeature,
} from '../src/lib/marketing-showcase.ts'

test('SHOWCASE_FEATURES defines all 4 operational superpowers with valid data structures', () => {
  assert.equal(SHOWCASE_FEATURES.length, 4)

  const ids = SHOWCASE_FEATURES.map((f) => f.id)
  assert.deepEqual(ids, [
    'door_attendance',
    'staff_payroll',
    'pickup_security',
    'command_center',
  ])

  for (const feature of SHOWCASE_FEATURES) {
    assert.ok(feature.id, 'feature must have an id')
    assert.ok(feature.title, 'feature must have a title')
    assert.ok(feature.subtitle, 'feature must have a subtitle')
    assert.ok(feature.tabLabel, 'feature must have a tabLabel')
    assert.ok(feature.tabIcon, 'feature must have a tabIcon')
    assert.ok(feature.badge, 'feature must have a badge')
    assert.ok(feature.metric.label, 'metric must have a label')
    assert.ok(feature.metric.value, 'metric must have a value')
    assert.ok(feature.metric.subtext, 'metric must have subtext')
    assert.ok(Array.isArray(feature.bullets) && feature.bullets.length >= 3, 'must have at least 3 bullets')
    assert.ok(Array.isArray(feature.featureBullets) && feature.featureBullets.length >= 3, 'must have at least 3 featureBullets')
    assert.ok(feature.actionPill.label, 'actionPill must have a label')
    assert.ok(feature.actionPill.href.startsWith('/'), 'actionPill must have a valid relative href')
  }
})

test('getShowcaseFeature retrieves features by id and handles invalid ids cleanly', () => {
  const door = getShowcaseFeature('door_attendance')
  assert.ok(door)
  assert.equal(door.id, 'door_attendance')
  assert.equal(door.tabIcon, 'ClipboardCheck')

  const payroll = getShowcaseFeature('staff_payroll')
  assert.ok(payroll)
  assert.equal(payroll.id, 'staff_payroll')
  assert.equal(payroll.tabIcon, 'Clock')

  const pickup = getShowcaseFeature('pickup_security')
  assert.ok(pickup)
  assert.equal(pickup.id, 'pickup_security')
  assert.equal(pickup.tabIcon, 'ShieldCheck')

  const command = getShowcaseFeature('command_center')
  assert.ok(command)
  assert.equal(command.id, 'command_center')
  assert.equal(command.tabIcon, 'Command')

  const unknown = getShowcaseFeature('non_existent_feature')
  assert.equal(unknown, undefined)
})

test('door_attendance superpower contains live presence, check-in pill, and emergency roll call badge', () => {
  const feature = getShowcaseFeature('door_attendance')
  assert.ok(feature)

  assert.match(feature.title, /Door Tablet & Emergency Roll Call/)
  assert.ok(feature.livePresence)
  assert.equal(feature.livePresence.checkedIn, 28)
  assert.equal(feature.livePresence.totalActive, 32)
  assert.equal(feature.livePresence.percentage, 88)
  assert.equal(feature.livePresence.display, '28/32 (88%)')
  assert.match(feature.livePresence.label, /28 of 32 present/)

  assert.ok(feature.checkInPill)
  assert.match(feature.checkInPill, /Check-In/i)

  assert.ok(feature.emergencyRollCallBadge)
  assert.match(feature.emergencyRollCallBadge, /Emergency Roll Call/i)

  assert.ok(feature.featureBullets.some((b) => b.toLowerCase().includes('emergency roll call')))
  assert.ok(feature.featureBullets.some((b) => b.toLowerCase().includes('kiosk') || b.toLowerCase().includes('check-in')))
})

test('staff_payroll superpower contains active guide shift, overtime alert, and Gusto/ADP export pills', () => {
  const feature = getShowcaseFeature('staff_payroll')
  assert.ok(feature)

  assert.match(feature.title, /Staff Time Clock & Pre-Payroll Audit/)

  assert.ok(feature.activeGuideShift)
  assert.ok(feature.activeGuideShift.name)
  assert.ok(feature.activeGuideShift.role)
  assert.ok(feature.activeGuideShift.clockIn)
  assert.ok(feature.activeGuideShift.elapsed)
  assert.equal(feature.activeGuideShift.status, 'Active Shift')

  assert.ok(feature.overtimeAlert)
  assert.ok(feature.overtimeAlert.staffName)
  assert.match(feature.overtimeAlert.message, /overtime/i)

  assert.ok(Array.isArray(feature.exportPills))
  assert.ok(feature.exportPills.some((p) => p.includes('Gusto')))
  assert.ok(feature.exportPills.some((p) => p.includes('ADP')))

  assert.ok(feature.featureBullets.some((b) => b.toLowerCase().includes('audit') || b.toLowerCase().includes('overtime')))
})

test('pickup_security superpower contains secondary guardian badge and 1-tap phone link', () => {
  const feature = getShowcaseFeature('pickup_security')
  assert.ok(feature)

  assert.match(feature.title, /Household 360 & Authorized Pickup/)

  assert.ok(feature.secondaryGuardianBadge)
  assert.match(feature.secondaryGuardianBadge, /ShieldCheck|Secondary Guardian/i)

  assert.ok(feature.oneTapPhoneLink)
  assert.ok(feature.oneTapPhoneLink.name)
  assert.ok(feature.oneTapPhoneLink.phone)
  assert.ok(feature.oneTapPhoneLink.href.startsWith('tel:'))

  assert.ok(feature.featureBullets.some((b) => b.toLowerCase().includes('pickup') || b.toLowerCase().includes('emergency')))
})

test('command_center superpower contains active phase Morning Arrival and Cmd+K search items', () => {
  const feature = getShowcaseFeature('command_center')
  assert.ok(feature)

  assert.match(feature.title, /Spotlight Command Palette & Real-Time Rhythm/)
  assert.equal(feature.activePhase, 'Morning Arrival')
  assert.equal(feature.phaseDetail, 'Student check-in & door supervision')

  assert.ok(Array.isArray(feature.cmdKSearchItems))
  assert.ok(feature.cmdKSearchItems.length >= 3)
  assert.ok(feature.cmdKSearchItems.some((item) => item.title.includes('Emergency Roll Call')))
  assert.ok(feature.cmdKSearchItems.some((item) => item.title.includes('Pre-Payroll Audit')))

  assert.ok(feature.featureBullets.some((b) => b.includes('Cmd+K') || b.includes('command palette')))
})
