import test from 'node:test'
import assert from 'node:assert/strict'
import {
  SHOWCASE_FEATURES,
  getShowcaseFeature,
} from '../src/lib/marketing-showcase.ts'

test('SHOWCASE_FEATURES defines all 4 repositioned pillars with valid data structures', () => {
  assert.equal(SHOWCASE_FEATURES.length, 4)

  const ids = SHOWCASE_FEATURES.map((f) => f.id)
  assert.deepEqual(ids, [
    'portfolios',
    'tuition',
    'families',
    'copilot',
  ])

  for (const feature of SHOWCASE_FEATURES) {
    assert.ok(feature.id, 'feature must have an id')
    assert.ok(feature.eyebrow, 'feature must have an eyebrow')
    assert.ok(feature.title, 'feature must have a title')
    assert.ok(feature.subtitle, 'feature must have a subtitle')
    assert.ok(feature.description, 'feature must have a description')
    assert.ok(feature.tabLabel, 'feature must have a tabLabel')
    assert.ok(feature.tabIcon, 'feature must have a tabIcon')
    assert.ok(feature.badge, 'feature must have a badge')
    assert.ok(feature.metric.label, 'metric must have a label')
    assert.ok(feature.metric.value, 'metric must have a value')
    assert.ok(feature.metric.subtext, 'metric must have subtext')
    assert.ok(Array.isArray(feature.bullets) && feature.bullets.length >= 3, 'must have at least 3 bullets')
    assert.ok(Array.isArray(feature.featureBullets) && feature.featureBullets.length >= 3, 'must have at least 3 featureBullets')
    assert.ok(Array.isArray(feature.highlights) && feature.highlights.length >= 4, 'must have at least 4 highlights')
    assert.ok(feature.actionPill.label, 'actionPill must have a label')
    assert.ok(feature.actionPill.href.startsWith('/'), 'actionPill must have a valid relative href')
  }
})

test('getShowcaseFeature retrieves features by id and handles invalid ids cleanly', () => {
  const portfolios = getShowcaseFeature('portfolios')
  assert.ok(portfolios)
  assert.equal(portfolios.id, 'portfolios')
  assert.equal(portfolios.tabIcon, 'BookOpen')

  const tuition = getShowcaseFeature('tuition')
  assert.ok(tuition)
  assert.equal(tuition.id, 'tuition')
  assert.equal(tuition.tabIcon, 'Receipt')

  const families = getShowcaseFeature('families')
  assert.ok(families)
  assert.equal(families.id, 'families')
  assert.equal(families.tabIcon, 'Users')

  const copilot = getShowcaseFeature('copilot')
  assert.ok(copilot)
  assert.equal(copilot.id, 'copilot')
  assert.equal(copilot.tabIcon, 'Bot')

  const unknown = getShowcaseFeature('non_existent_feature')
  assert.equal(unknown, undefined)
})

test('Pillar 1: portfolios elevates Living Portfolios & Multi-Age Mastery', () => {
  const feature = getShowcaseFeature('portfolios')
  assert.ok(feature)

  assert.equal(feature.eyebrow, 'STUDENT AGENCY & GROWTH')
  assert.equal(feature.title, 'Living Portfolios & Multi-Age Mastery')
  assert.match(feature.description, /Replace standardized test anxiety with dynamic student portfolios/i)
  assert.match(feature.description, /multi-age inquiry studio tracking/i)

  assert.ok(feature.portfolioMilestone)
  assert.equal(feature.portfolioMilestone.studentName, 'Maya Lin')
  assert.equal(feature.portfolioMilestone.studioName, 'Grade 4–6 Mixed Studio')
  assert.equal(feature.portfolioMilestone.projectTitle, 'Solar Decathlon Architectural Model')
  assert.match(feature.portfolioMilestone.guideNote, /Maya demonstrated exceptional spatial mastery/i)
  assert.equal(feature.portfolioMilestone.statusBadge, 'Mastery Verified')
  assert.ok(feature.portfolioMilestone.competencies.includes('Thermodynamics'))

  assert.ok(feature.highlights.includes('Project Milestones & Artifacts'))
  assert.ok(feature.highlights.includes('Multi-Age Studio Tracking'))
  assert.ok(feature.highlights.includes('Narrative Guide Feedback'))
  assert.ok(feature.highlights.includes('State Mastery Portfolios'))
})

test('Pillar 2: tuition elevates Sliding-Scale Tuition & State Voucher Remittance', () => {
  const feature = getShowcaseFeature('tuition')
  assert.ok(feature)

  assert.equal(feature.eyebrow, 'FINANCIAL SUSTAINABILITY')
  assert.equal(feature.title, 'Sliding-Scale Tuition & State Voucher Remittance')
  assert.match(feature.description, /sliding scale tiers/i)
  assert.match(feature.description, /Florida Step Up \/ PEP/i)
  assert.match(feature.description, /Arizona ESA/i)
  assert.match(feature.description, /automatic split-household invoicing/i)

  assert.ok(feature.tuitionBreakdown)
  assert.equal(feature.tuitionBreakdown.baseTuition, '$1,000.00')
  assert.equal(feature.tuitionBreakdown.slidingScaleAdjustment, '-$200.00')
  assert.equal(feature.tuitionBreakdown.voucherCredit, '-$750.00')
  assert.equal(feature.tuitionBreakdown.familyBalanceDue, '$50.00')
  assert.equal(feature.tuitionBreakdown.statusBadge, 'Dispatched to Portal')

  assert.ok(feature.highlights.includes('Automatic State Voucher Deductions'))
  assert.ok(feature.highlights.includes('Sliding-Scale Income Indexing'))
  assert.ok(feature.highlights.includes('Split-Household Payments'))
  assert.ok(feature.highlights.includes('1-Click Direct Remittance Run'))
})

test('Pillar 3: families elevates One Calm Portal Replacing 5 Fragmented Apps', () => {
  const feature = getShowcaseFeature('families')
  assert.ok(feature)

  assert.equal(feature.eyebrow, 'CONNECTED COMMUNITY')
  assert.equal(feature.title, 'One Calm Portal Replacing 5 Fragmented Apps')
  assert.match(feature.description, /Brightwheel, Seesaw, Google Classroom, and WhatsApp/i)
  assert.match(feature.description, /daily learning stories, announcements, and direct guide chat/i)

  assert.ok(feature.learningStory)
  assert.equal(feature.learningStory.momentTitle, 'Morning Robotics & Physics Lab')
  assert.match(feature.learningStory.caption, /Learners experimented with gear ratios today/i)
  assert.ok(feature.learningStory.reactions.hearts >= 18)
  assert.ok(feature.learningStory.directMessage.parentMessage.includes('gear torque'))
  assert.ok(feature.learningStory.directMessage.guideReply.includes('gearbox'))

  assert.ok(feature.highlights.includes('Daily Learning Photo Stories'))
  assert.ok(feature.highlights.includes('Direct Two-Way Guide Chat'))
  assert.ok(feature.highlights.includes('Instant Emergency Broadcasts'))
  assert.ok(feature.highlights.includes('Zero Parent App Fatigue'))
})

test('Pillar 4: copilot elevates Autonomous AI School Copilot', () => {
  const feature = getShowcaseFeature('copilot')
  assert.ok(feature)

  assert.equal(feature.eyebrow, 'OPERATIONAL INTELLIGENCE')
  assert.equal(feature.title, 'Your AI Co-Director & Operator Colleague')
  assert.match(feature.description, /Run an entire microschool with a lean 1–2 person team/i)
  assert.match(feature.description, /plans inquiry studios, calculates voucher tuition, drafts parent updates/i)

  assert.ok(feature.copilotConversation)
  assert.match(feature.copilotConversation.operatorPrompt, /plan a physics workshop next Tuesday/i)
  assert.match(feature.copilotConversation.copilotResponse, /Elementary Studio during their morning inquiry block/i)
  assert.match(feature.copilotConversation.copilotResponse, /Newton's Laws/i)
  assert.equal(feature.copilotConversation.actionPillLabel, 'Plan & Share Studio')

  assert.ok(feature.highlights.includes('Natural Conversational Planning'))
  assert.ok(feature.highlights.includes('Live School Context Awareness'))
  assert.ok(feature.highlights.includes('1-Click Administrative Execution'))
  assert.ok(feature.highlights.includes('Voice Dictation & Mobile Ready'))
})

test('Attendance is framed as foundational trusted background utility, not the hero headline', () => {
  // Verify none of the 4 pillar hero titles are about door attendance
  for (const feature of SHOWCASE_FEATURES) {
    assert.doesNotMatch(feature.title, /^Door Attendance/i)
    assert.doesNotMatch(feature.title, /Roll Call/i)
  }

  // Verify foundational notes exist to reassure operators about safety and attendance
  const featuresWithFoundationalNotes = SHOWCASE_FEATURES.filter((f) => f.foundationalNote)
  assert.equal(featuresWithFoundationalNotes.length, 4)
  assert.ok(featuresWithFoundationalNotes.some((f) => f.foundationalNote?.toLowerCase().includes('attendance')))
  assert.ok(featuresWithFoundationalNotes.some((f) => f.foundationalNote?.toLowerCase().includes('licensing')))
})
