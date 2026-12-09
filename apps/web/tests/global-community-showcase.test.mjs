import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const read = (p) => fs.readFileSync(file(p), 'utf8')

// Load pure TypeScript utilities from src/types/assignments.ts
const assignmentsTypes = loadTypescript(file('src/types/assignments.ts'))
const {
  extractAuditChecklist,
  canAccessPeerShowcase,
  formatGalleryCard,
  groupGalleryCardsByCity,
} = assignmentsTypes

// -----------------------------------------------------------------------------
// 1. Assignment Peer Showcase Flag Serialization & Access Rules
// -----------------------------------------------------------------------------
test('Database migration contains allow_peer_showcase column on assignments table', () => {
  const sql = read('../../supabase/migrations/20261211_assignments_and_activities.sql')
  assert.match(
    sql,
    /ALTER\s+TABLE\s+public\.assignments\s+ADD\s+COLUMN\s+IF\s+NOT\s+EXISTS\s+allow_peer_showcase\s+boolean\s+NOT\s+NULL\s+DEFAULT\s+false/i,
    'Migration must add allow_peer_showcase with default false',
  )
})

test('API endpoints support allow_peer_showcase serialization', () => {
  const createApi = read('src/app/api/assignments/route.ts')
  assert.match(createApi, /allow_peer_showcase|allowPeerShowcase/)

  const patchApi = read('src/app/api/assignments/[id]/route.ts')
  assert.match(patchApi, /allow_peer_showcase/)

  const submissionsGetApi = read('src/app/api/assignments/[id]/submissions/route.ts')
  assert.match(submissionsGetApi, /allow_peer_showcase/)
  assert.match(submissionsGetApi, /canShowcase|showcase/)
})

test('canAccessPeerShowcase rejects access when allow_peer_showcase is false or undefined', () => {
  const pastDate = new Date(Date.now() - 3600000).toISOString()

  // Disabled flag
  assert.equal(
    canAccessPeerShowcase({ allow_peer_showcase: false, due_date: pastDate }, { status: 'submitted' }),
    false,
  )
  assert.equal(
    canAccessPeerShowcase({ allow_peer_showcase: false, due_date: pastDate }, null),
    false,
  )
  assert.equal(
    canAccessPeerShowcase(null, { status: 'submitted' }),
    false,
  )
})

test('canAccessPeerShowcase grants access after student submission', () => {
  const futureDate = new Date(Date.now() + 86400000).toISOString()
  const assignment = { allow_peer_showcase: true, due_date: futureDate }

  // Submitted work -> granted
  assert.equal(canAccessPeerShowcase(assignment, { status: 'submitted' }), true)
  // Reviewed work -> granted
  assert.equal(canAccessPeerShowcase(assignment, { status: 'reviewed' }), true)
  // Not submitted yet before due date -> denied
  assert.equal(canAccessPeerShowcase(assignment, { status: 'draft' }), false)
  assert.equal(canAccessPeerShowcase(assignment, null), false)
})

test('canAccessPeerShowcase grants access after due date even without submission', () => {
  const pastDate = new Date(Date.now() - 3600000).toISOString()
  const assignment = { allow_peer_showcase: true, due_date: pastDate }

  // Past due date allows reading peer gallery even if student has not submitted
  assert.equal(canAccessPeerShowcase(assignment, null), true)
  assert.equal(canAccessPeerShowcase(assignment, { status: 'draft' }), true)
})

// -----------------------------------------------------------------------------
// 2. Structured Audit Checklist Submission Payload Parsing & Storage
// -----------------------------------------------------------------------------
test('extractAuditChecklist parses valid checklist stored under _audit_checklist', () => {
  const rawAnswers = {
    _audit_checklist: {
      location_name: ' Tokyo Metropolitan Central Library  ',
      city_country: ' Tokyo, Japan ',
      wheelchair_access: true,
      tactile_paving: true,
      sensory_friendly: false,
      multilingual_signs: true,
      free_public_access: true,
    },
  }

  const result = extractAuditChecklist(rawAnswers)
  assert.ok(result)
  assert.equal(result.location_name, 'Tokyo Metropolitan Central Library')
  assert.equal(result.city_country, 'Tokyo, Japan')
  assert.equal(result.wheelchair_access, true)
  assert.equal(result.tactile_paving, true)
  assert.equal(result.sensory_friendly, false)
  assert.equal(result.multilingual_signs, true)
  assert.equal(result.free_public_access, true)
})

test('extractAuditChecklist handles direct audit_checklist or fallback format', () => {
  const directAnswers = {
    audit_checklist: {
      location_name: 'Toronto Reference Library',
      city_country: 'Toronto, Canada',
      wheelchair_access: true,
      tactile_paving: false,
      sensory_friendly: true,
      multilingual_signs: true,
      free_public_access: true,
    },
  }

  const result = extractAuditChecklist(directAnswers)
  assert.ok(result)
  assert.equal(result.location_name, 'Toronto Reference Library')
  assert.equal(result.city_country, 'Toronto, Canada')
  assert.equal(result.sensory_friendly, true)
  assert.equal(result.tactile_paving, false)
})

test('extractAuditChecklist returns null for invalid or missing checklist payloads', () => {
  assert.equal(extractAuditChecklist(null), null)
  assert.equal(extractAuditChecklist(undefined), null)
  assert.equal(extractAuditChecklist({}), null)
  assert.equal(extractAuditChecklist({ some_other_key: 123 }), null)
  assert.equal(extractAuditChecklist({ _audit_checklist: 'invalid string' }), null)
  assert.equal(extractAuditChecklist({ _audit_checklist: { location_name: 123 } }), null)
})

test('Submission API endpoints store audit_checklist cleanly in quiz_answers', () => {
  const submitEndpoint = read('src/app/api/assignments/[id]/submit/route.ts')
  assert.match(submitEndpoint, /_audit_checklist/)
  assert.match(submitEndpoint, /audit_checklist/)

  const submissionsPostEndpoint = read('src/app/api/assignments/[id]/submissions/route.ts')
  assert.match(submissionsPostEndpoint, /_audit_checklist/)
})

// -----------------------------------------------------------------------------
// 3. Gallery Card Data Formatting & City Grouping
// -----------------------------------------------------------------------------
test('formatGalleryCard extracts photos, video link, badges, and audit fields', () => {
  const mockSubmission = {
    id: 'sub-tokyo-001',
    student_id: 'student-kenji',
    response: 'Observed wide ramps at the entrance and excellent braille tactile blocks throughout.',
    attachments: [
      {
        name: 'ramp-photo.jpg',
        url: 'https://images.unsplash.com/photo-ramp',
        type: 'image/jpeg',
      },
      {
        name: 'walkthrough.mp4',
        url: 'https://loom.com/share/accessibility-audit-tokyo',
        type: 'video',
      },
    ],
    quiz_answers: {
      _audit_checklist: {
        location_name: 'Tokyo Metropolitan Central Library',
        city_country: 'Tokyo, Japan',
        wheelchair_access: true,
        tactile_paving: true,
        sensory_friendly: false,
        multilingual_signs: true,
        free_public_access: true,
      },
    },
    submitted_at: '2026-11-20T10:00:00.000Z',
  }

  const card = formatGalleryCard(mockSubmission, 'Kenji Sato')

  assert.equal(card.id, 'sub-tokyo-001')
  assert.equal(card.student_name, 'Kenji Sato')
  assert.equal(card.location_name, 'Tokyo Metropolitan Central Library')
  assert.equal(card.city_country, 'Tokyo, Japan')
  assert.equal(card.video_url, 'https://loom.com/share/accessibility-audit-tokyo')
  assert.deepEqual(card.photos, ['https://images.unsplash.com/photo-ramp'])
  assert.match(card.reflection_text, /Observed wide ramps/)

  // Check badges mapped from boolean audit checklist
  assert.ok(card.badges.includes('Wheelchair Access'))
  assert.ok(card.badges.includes('Tactile Paving'))
  assert.ok(!card.badges.includes('Sensory Friendly'))
  assert.ok(card.badges.includes('Multilingual Signs'))
  assert.ok(card.badges.includes('Free Public Access'))
})

test('formatGalleryCard handles JSON encoded responses and missing attachments gracefully', () => {
  const mockSubmission = {
    id: 'sub-ldn-002',
    student_id: 'student-charlotte',
    response: JSON.stringify({
      reflection: 'British Library public courtyard has step-free entry and quiet study zones.',
      video_url: 'https://youtube.com/watch?v=demo123',
    }),
    attachments: [],
    quiz_answers: {
      _audit_checklist: {
        location_name: 'British Library',
        city_country: 'London, UK',
        wheelchair_access: true,
        tactile_paving: false,
        sensory_friendly: true,
        multilingual_signs: false,
        free_public_access: true,
      },
    },
    submitted_at: '2026-11-21T14:30:00.000Z',
  }

  const card = formatGalleryCard(mockSubmission, 'Charlotte Evans')

  assert.equal(card.student_name, 'Charlotte Evans')
  assert.equal(card.location_name, 'British Library')
  assert.equal(card.city_country, 'London, UK')
  assert.equal(card.video_url, 'https://youtube.com/watch?v=demo123')
  assert.equal(card.photos.length, 0)
  assert.match(card.reflection_text, /British Library public courtyard/)
  assert.ok(card.badges.includes('Sensory Friendly'))
})

test('groupGalleryCardsByCity groups community audit cards by city_country', () => {
  const cards = [
    {
      id: '1',
      student_id: 's1',
      student_name: 'Kenji',
      location_name: 'Tokyo Central Library',
      city_country: 'Tokyo, Japan',
      photos: [],
      video_url: null,
      reflection_text: 'Tokyo audit',
      audit_checklist: null,
      badges: [],
      submitted_at: '2026-11-20T10:00:00Z',
    },
    {
      id: '2',
      student_id: 's2',
      student_name: 'Yuki',
      location_name: 'Shinjuku Gyoen Park',
      city_country: 'Tokyo, Japan',
      photos: [],
      video_url: null,
      reflection_text: 'Park audit',
      audit_checklist: null,
      badges: [],
      submitted_at: '2026-11-20T11:00:00Z',
    },
    {
      id: '3',
      student_id: 's3',
      student_name: 'Liam',
      location_name: 'Toronto Reference Library',
      city_country: 'Toronto, Canada',
      photos: [],
      video_url: null,
      reflection_text: 'Toronto audit',
      audit_checklist: null,
      badges: [],
      submitted_at: '2026-11-20T12:00:00Z',
    },
  ]

  const grouped = groupGalleryCardsByCity(cards)
  assert.equal(Object.keys(grouped).length, 2)
  assert.equal(grouped['Tokyo, Japan'].length, 2)
  assert.equal(grouped['Toronto, Canada'].length, 1)
  assert.equal(grouped['Tokyo, Japan'][0].student_name, 'Kenji')
  assert.equal(grouped['Tokyo, Japan'][1].student_name, 'Yuki')
  assert.equal(grouped['Toronto, Canada'][0].student_name, 'Liam')
})

// -----------------------------------------------------------------------------
// 4. Client Components Architecture Validation
// -----------------------------------------------------------------------------
test('StudentAssignmentDrawer and CommunityPinboard components exist and export default', () => {
  const drawer = read('src/components/students/StudentAssignmentDrawer.tsx')
  assert.match(drawer, /export default function StudentAssignmentDrawer/)
  assert.match(drawer, /wheelchair_access/)
  assert.match(drawer, /tactile_paving/)
  assert.match(drawer, /sensory_friendly/)
  assert.match(drawer, /multilingual_signs/)
  assert.match(drawer, /free_public_access/)
  assert.match(drawer, /location_name/)
  assert.match(drawer, /city_country/)

  const pinboard = read('src/components/students/CommunityPinboard.tsx')
  assert.match(pinboard, /export default function CommunityPinboard/)
  assert.match(pinboard, /Global Community Pinboard/)
  assert.match(pinboard, /city_country/)
})

test('StudentWorkClient supports Peer Showcase Gallery tab', () => {
  const workClient = read('src/components/students/StudentWorkClient.tsx')
  assert.match(workClient, /Peer Showcase Gallery/)
  assert.match(workClient, /PeerShowcaseSection/)
  assert.match(workClient, /CommunityPinboard/)
})
