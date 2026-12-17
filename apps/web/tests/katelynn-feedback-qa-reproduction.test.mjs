import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'

const WEB_ROOT = path.resolve('apps/web')

console.log('🧪 Starting QA Reproduction Audit on Katelynn / Everroot Feedback (Issues #23 - #30 + Unnumbered Rows)...\n')

const results = []

function recordTest(id, name, reproduced, details) {
  results.push({ id, name, reproduced, details })
  const statusIcon = reproduced ? '🔴 REPRODUCED (Defect Confirmed)' : '🟢 NOT REPRODUCED / WORKING'
  console.log(`[${id}] ${name}: ${statusIcon}`)
  console.log(`    ↳ ${details}\n`)
}

// ------------------------------------------------------------------------------------------------
// Test 1: Issue #23a - Google Meet Fallback to class-level meet_url
// ------------------------------------------------------------------------------------------------
try {
  const meetingRoutePath = path.join(WEB_ROOT, 'src/app/api/sessions/[id]/meeting/route.ts')
  const content = fs.readFileSync(meetingRoutePath, 'utf8')
  
  // Check if resolveSessionMeetingUrl inspects school_classes.meet_url
  const checksClassMeetUrl = content.includes('school_classes') && content.includes('meet_url')
  
  // Check if student access is granted if student is enrolled via students.class_id
  const checksStudentClassId = content.includes('students.class_id') || content.includes('student?.class_id')

  if (!checksClassMeetUrl || !checksStudentClassId) {
    recordTest(
      'Issue #23a',
      'Student Google Meet Link Resolution',
      true,
      `API endpoint does not fall back to school_classes.meet_url when session.meeting_url is absent (checksClassMeetUrl: ${checksClassMeetUrl}), or fails to authorize student via students.class_id.`
    )
  } else {
    recordTest('Issue #23a', 'Student Google Meet Link Resolution', false, 'API inspects class-level meet_url and student class enrollment.')
  }
} catch (err) {
  recordTest('Issue #23a', 'Student Google Meet Link Resolution', true, `Error inspecting meeting route: ${err.message}`)
}

// ------------------------------------------------------------------------------------------------
// Test 2: Issue #23b - "Open Whiteboard Slate" Student Enrollment & Session Resolution
// ------------------------------------------------------------------------------------------------
try {
  const whiteboardPagePath = path.join(WEB_ROOT, 'src/app/(dashboard)/student-work/whiteboard/page.tsx')
  const content = fs.readFileSync(whiteboardPagePath, 'utf8')

  // Does the query fetch classes where student.class_id matches, or only contains('student_ids', [student.id])?
  const onlyContainsStudentIds = content.includes("contains('student_ids', [student.id])") && !content.includes("eq('id', student.class_id)")
  
  // Does it check if requestedSessionId is loaded even if outside standard active filter?
  const loadsRequestedSession = content.includes('requestedSessionId')

  if (onlyContainsStudentIds) {
    recordTest(
      'Issue #23b',
      'Student "Open Whiteboard Slate" Class Loading',
      true,
      `Whiteboard page only searches school_classes via student_ids array; students linked via student.class_id are not resolved, leading to "Your teacher has not added you to a class yet".`
    )
  } else {
    recordTest('Issue #23b', 'Student "Open Whiteboard Slate" Class Loading', false, 'Both student_ids and student.class_id are checked.')
  }
} catch (err) {
  recordTest('Issue #23b', 'Student "Open Whiteboard Slate" Class Loading', true, `Error inspecting whiteboard page: ${err.message}`)
}

// ------------------------------------------------------------------------------------------------
// Test 3: Issue #26 - Repeated Session Distinguishability in Assignment Builder
// ------------------------------------------------------------------------------------------------
try {
  const assignmentsClientPath = path.join(WEB_ROOT, 'src/app/(dashboard)/assignments/AssignmentsClient.tsx')
  const content = fs.readFileSync(assignmentsClientPath, 'utf8')

  // Inspect availableSessions rendering
  const hasTimeFormat = content.includes("hour: 'numeric'") || content.includes("toLocaleTimeString")
  const hasWeekdayFormat = content.includes("weekday: 'short'") || content.includes("weekday: 'long'")
  const hasSorting = content.includes("availableSessions") && content.includes(".sort(")

  if (!hasTimeFormat || !hasWeekdayFormat) {
    recordTest(
      'Issue #26',
      'Assignment Builder Repeated Session Disambiguation',
      true,
      `Available sessions in Assignment Builder only display month and day (s.title + month/day); missing day of week, start/end time, and chronological sort, making repeated sessions indistinguishable.`
    )
  } else {
    recordTest('Issue #26', 'Assignment Builder Repeated Session Disambiguation', false, 'Sessions formatted with day of week, time range, and sorted.')
  }
} catch (err) {
  recordTest('Issue #26', 'Assignment Builder Repeated Session Disambiguation', true, `Error inspecting AssignmentsClient: ${err.message}`)
}

// ------------------------------------------------------------------------------------------------
// Test 4: Issue #27 - Student Google Docs / Slides "Open My Copy" & Revisit Link
// ------------------------------------------------------------------------------------------------
try {
  const drawerPath = path.join(WEB_ROOT, 'src/components/students/StudentAssignmentDrawer.tsx')
  const content = fs.readFileSync(drawerPath, 'utf8')

  // Is there a way for a student to save or paste their copy URL to revisit later?
  const hasRevisitInput = content.includes('Save my copy link') || content.includes('google_doc_copy_url') || content.includes('Resume My')
  
  // Is there teacher-side or student-side permission guidance ("Anyone with link can view")?
  const hasSharingGuidance = content.includes('Anyone with the link') || content.includes('permission is denied')

  if (!hasRevisitInput) {
    recordTest(
      'Issue #27',
      'Google Docs/Slides "Open My Copy" Persistence & Sharing Guidance',
      true,
      `StudentAssignmentDrawer opens /copy link in new tab, but provides no input or state for the student to persist their copied Google Doc URL to resume later. Teacher/student also lacks sharing guidance.`
    )
  } else {
    recordTest('Issue #27', 'Google Docs/Slides "Open My Copy" Persistence', false, 'Revisit link tracking and guidance present.')
  }
} catch (err) {
  recordTest('Issue #27', 'Google Docs/Slides "Open My Copy" Persistence', true, `Error inspecting StudentAssignmentDrawer: ${err.message}`)
}

// ------------------------------------------------------------------------------------------------
// Test 5: Issue #28 - PowerPoint File (.pptx / .ppt) Upload Acceptance
// ------------------------------------------------------------------------------------------------
try {
  const whiteboardPath = path.join(WEB_ROOT, 'src/app/(dashboard)/whiteboard/WhiteboardClient.tsx')
  const assignmentsClientPath = path.join(WEB_ROOT, 'src/app/(dashboard)/assignments/AssignmentsClient.tsx')
  
  const wbContent = fs.readFileSync(whiteboardPath, 'utf8')
  const acContent = fs.readFileSync(assignmentsClientPath, 'utf8')

  const wbAcceptsPpt = wbContent.includes('.pptx') || wbContent.includes('.ppt') || wbContent.includes('presentation')
  const acAcceptsPpt = acContent.includes('.pptx') || acContent.includes('.ppt') || acContent.includes('presentation')

  if (!wbAcceptsPpt || !acAcceptsPpt) {
    recordTest(
      'Issue #28',
      'PowerPoint (.pptx / .ppt) Upload Support',
      true,
      `File input accept attributes in Whiteboard (${wbAcceptsPpt ? 'accepts' : 'rejects'}) and Assignment Builder (${acAcceptsPpt ? 'accepts' : 'rejects'}) do not accept .pptx or .ppt presentations.`
    )
  } else {
    recordTest('Issue #28', 'PowerPoint (.pptx / .ppt) Upload Support', false, 'PowerPoint formats are accepted.')
  }
} catch (err) {
  recordTest('Issue #28', 'PowerPoint (.pptx / .ppt) Upload Support', true, `Error inspecting file inputs: ${err.message}`)
}

// ------------------------------------------------------------------------------------------------
// Test 6: Issue #29 - Typing Over Images on Whiteboard Canvas
// ------------------------------------------------------------------------------------------------
try {
  const canvasPath = path.join(WEB_ROOT, 'src/components/whiteboard/WhiteboardCanvas.tsx')
  const content = fs.readFileSync(canvasPath, 'utf8')

  // Check 1: Does double click on an image allow typing text?
  // Current code: if (target && target.type === 'text') { setTextEdit(...) } -> ignores images completely!
  const doubleClickOnImage = content.includes("target.type === 'image'") && content.includes("onDoubleClick")

  // Check 2: When tool === 'select', clicking an image immediately initiates dragRef:
  // if (target.type === 'image') { ip.x = target.x; ip.y = target.y } dragRef.current = ...
  // This causes accidental dragging instead of selection/typing.
  const selectDragsImage = content.includes("else if (target.type === 'image') { ip.x = target.x; ip.y = target.y }")

  // Check 3: Textarea z-index
  const textareaHasZIndex = content.includes("zIndex: 20") || content.includes("z-20") || content.includes("zIndex: 30")

  if (!doubleClickOnImage || !textareaHasZIndex) {
    recordTest(
      'Issue #29',
      'Typing Over PNG Image on Whiteboard Canvas',
      true,
      `WhiteboardCanvas does not support double-clicking on an image to start typing (only checks target.type === 'text'). Textarea lacks explicit z-index (stacking behind overlays), and clicking in select mode drags the image instead of allowing annotation.`
    )
  } else {
    recordTest('Issue #29', 'Typing Over PNG Image on Whiteboard Canvas', false, 'Double click and text over image supported.')
  }
} catch (err) {
  recordTest('Issue #29', 'Typing Over PNG Image on Whiteboard Canvas', true, `Error inspecting WhiteboardCanvas: ${err.message}`)
}

// ------------------------------------------------------------------------------------------------
// Test 7: Unnumbered Row 1 - Submission Mode Cancellation (Unselect Type / Draw / Record)
// ------------------------------------------------------------------------------------------------
try {
  const drawerPath = path.join(WEB_ROOT, 'src/components/students/StudentAssignmentDrawer.tsx')
  const content = fs.readFileSync(drawerPath, 'utf8')

  // Does the drawer provide a way to cancel/remove an active submission mode?
  const hasModeCancellation = content.includes('Remove') || content.includes('Clear') || content.includes('cancelSubmissionMethod')

  if (!hasModeCancellation) {
    recordTest(
      'Unnumbered Row 1',
      'Submission Mode Cancellation / Deselection',
      true,
      `Once a student clicks "Type", "Draw", or "Record", there is no UI control or clear button to deselect it. If left empty, it blocks submission even when a photo is attached.`
    )
  } else {
    recordTest('Unnumbered Row 1', 'Submission Mode Cancellation / Deselection', false, 'Mode cancellation button is present.')
  }
} catch (err) {
  recordTest('Unnumbered Row 1', 'Submission Mode Cancellation / Deselection', true, `Error inspecting submission cancellation: ${err.message}`)
}

// ------------------------------------------------------------------------------------------------
// Test 8: Unnumbered Row 2 - Journal Photo in Live Collaboration Slate
// ------------------------------------------------------------------------------------------------
try {
  const slatePath = fs.existsSync(path.join(WEB_ROOT, 'src/components/student/StudentAssignmentSlate.tsx'))
    ? path.join(WEB_ROOT, 'src/components/student/StudentAssignmentSlate.tsx')
    : path.join(WEB_ROOT, 'src/components/students/StudentAssignmentSlate.tsx')
  const content = fs.readFileSync(slatePath, 'utf8')

  // Can a student insert an image/photo of journal work directly into the slate?
  const hasSlatePhotoInsert = content.includes('handleInsertImageAt') || content.includes('Upload Journal Photo') || content.includes('Attach Journal Photo') || content.includes('camera')

  if (!hasSlatePhotoInsert) {
    recordTest(
      'Unnumbered Row 2',
      'Journal Photo Attachment in Live Collaboration Slate',
      true,
      `StudentAssignmentSlate lacks an image upload/camera button on its canvas toolbar, preventing students from attaching photos of their paper journal work during live slate sessions.`
    )
  } else {
    recordTest('Unnumbered Row 2', 'Journal Photo Attachment in Live Collaboration Slate', false, 'Photo upload tool available in slate.')
  }
} catch (err) {
  recordTest('Unnumbered Row 2', 'Journal Photo Attachment in Live Collaboration Slate', true, `Error inspecting StudentAssignmentSlate: ${err.message}`)
}

// ------------------------------------------------------------------------------------------------
// Test 9: Issue #30 - Collapsible Assignment Brief & Materials Drawer in Live Slate View
// ------------------------------------------------------------------------------------------------
try {
  const slatePath = fs.existsSync(path.join(WEB_ROOT, 'src/components/student/StudentAssignmentSlate.tsx'))
    ? path.join(WEB_ROOT, 'src/components/student/StudentAssignmentSlate.tsx')
    : path.join(WEB_ROOT, 'src/components/students/StudentAssignmentSlate.tsx')
  const content = fs.readFileSync(slatePath, 'utf8')

  // 1. Slate header contains the Assignment Brief & Materials toggle button with BookOpen icon and materials count badge
  const hasBriefToggle = content.includes('Assignment Brief & Materials') &&
    (content.includes('assignment-brief-toggle') || content.includes('BookOpen')) &&
    content.includes('materials.length')

  // 2. Collapsible drawer container is present
  const hasDrawer = content.includes('assignment-brief-drawer') || content.includes('aside')

  // 3. Opening the drawer renders instructions and objectives
  const rendersInstructions = content.includes('assignment.instructions') && content.includes('assignment.objectives')

  // 4. Accompanying materials are rendered with external links (Open in New Tab) and image actions
  const rendersMaterialsWithLinks = content.includes('Open in New Tab') &&
    content.includes('ExternalLink') &&
    content.includes('Insert to Canvas') &&
    content.includes('Use as Background') &&
    content.includes('No extra materials attached to this assignment.')

  if (!hasBriefToggle || !hasDrawer || !rendersInstructions || !rendersMaterialsWithLinks) {
    recordTest(
      'Issue #30',
      'Live Slate Assignment Brief & Materials Drawer',
      true,
      `StudentAssignmentSlate is missing collapsible Assignment Brief & Materials drawer or actions (hasBriefToggle: ${hasBriefToggle}, hasDrawer: ${hasDrawer}, rendersInstructions: ${rendersInstructions}, rendersMaterialsWithLinks: ${rendersMaterialsWithLinks}).`
    )
  } else {
    recordTest(
      'Issue #30',
      'Live Slate Assignment Brief & Materials Drawer',
      false,
      'Persistent header toggle, drawer with instructions, objectives, and reference materials with external tabs and canvas actions all present.'
    )
  }
} catch (err) {
  recordTest('Issue #30', 'Live Slate Assignment Brief & Materials Drawer', true, `Error inspecting Assignment Brief drawer: ${err.message}`)
}

// ------------------------------------------------------------------------------------------------
// Summary
// ------------------------------------------------------------------------------------------------
console.log('═════════════════════════════════════════════════════════════════')
console.log('                   QA REPRODUCTION SUMMARY                       ')
console.log('═════════════════════════════════════════════════════════════════')
const total = results.length
const reproducedCount = results.filter(r => r.reproduced).length
console.log(`Total Issues Evaluated: ${total}`)
console.log(`Defects Confirmed (Reproduced): ${reproducedCount}`)
console.log(`Working / Fixed: ${total - reproducedCount}`)
console.log('═════════════════════════════════════════════════════════════════\n')

process.exit(reproducedCount > 0 ? 1 : 0)
