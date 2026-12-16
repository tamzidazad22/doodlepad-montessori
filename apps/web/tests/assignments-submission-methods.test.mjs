import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  isAllowedLearningFileType,
  isVideoLearningFileType,
  LEARNING_FILE_TYPE_ERROR,
  acceptAttribute,
} from '../src/lib/learning-file-types.ts'
import { isSubmissionMethodValid } from '../src/lib/assignment-submission-methods.ts'

const clientSource = readFileSync(
  'src/app/(dashboard)/assignments/AssignmentsClient.tsx',
  'utf8',
)

const drawerSource = readFileSync(
  'src/components/students/StudentAssignmentDrawer.tsx',
  'utf8',
)

const slateSource = readFileSync(
  'src/components/student/StudentAssignmentSlate.tsx',
  'utf8',
)

test('learning-file-types supports video, audio, image, document and PDF formats', () => {
  // Video
  assert.equal(isAllowedLearningFileType('video/mp4'), true)
  assert.equal(isAllowedLearningFileType('video/webm'), true)
  assert.equal(isAllowedLearningFileType('video/quicktime'), true)
  assert.equal(isVideoLearningFileType('video/mp4'), true)
  assert.equal(isVideoLearningFileType('video/webm; codecs=vp9'), true)

  // Images
  assert.equal(isAllowedLearningFileType('image/png'), true)
  assert.equal(isAllowedLearningFileType('image/jpeg'), true)
  assert.equal(isAllowedLearningFileType('image/webp'), true)

  // Audio
  assert.equal(isAllowedLearningFileType('audio/mpeg'), true)
  assert.equal(isAllowedLearningFileType('audio/wav'), true)
  assert.equal(isAllowedLearningFileType('audio/webm'), true)

  // Documents and PDF
  assert.equal(isAllowedLearningFileType('application/pdf'), true)
  assert.equal(isAllowedLearningFileType('application/msword'), true)
  assert.equal(
    isAllowedLearningFileType(
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ),
    true,
  )
  assert.equal(isAllowedLearningFileType('text/plain'), true)

  // Error message and acceptAttribute include video
  assert.match(LEARNING_FILE_TYPE_ERROR, /video file/)
  assert.match(acceptAttribute, /video\/mp4/)
  assert.match(acceptAttribute, /video\/webm/)
  assert.match(acceptAttribute, /video\/quicktime/)
})

test('isSubmissionMethodValid correctly validates all 8 submission methods', () => {
  // 1. document_pdf: valid if attachment OR written text (link input removed)
  assert.equal(isSubmissionMethodValid('document_pdf', {}), false)
  assert.equal(
    isSubmissionMethodValid('document_pdf', { attachmentUrl: '/api/learning-files/123?preview=1' }),
    true,
  )
  assert.equal(
    isSubmissionMethodValid('document_pdf', { linkUrl: 'https://docs.google.com/document/d/xyz' }),
    false,
  )
  assert.equal(
    isSubmissionMethodValid('document_pdf', { textResponse: 'Here is my written reflection' }),
    true,
  )

  // 2. voice_memo: valid if audio attached or link exists
  assert.equal(isSubmissionMethodValid('voice_memo', {}), false)
  assert.equal(
    isSubmissionMethodValid('voice_memo', { textResponse: 'Just text without audio' }),
    false,
  )
  assert.equal(
    isSubmissionMethodValid('voice_memo', { attachmentUrl: '/api/learning-files/audio?preview=1' }),
    true,
  )
  assert.equal(
    isSubmissionMethodValid('voice_memo', { linkUrl: 'https://soundcloud.com/track' }),
    true,
  )

  // 3. recorded_video: valid if video attached or link exists
  assert.equal(isSubmissionMethodValid('recorded_video', {}), false)
  assert.equal(
    isSubmissionMethodValid('recorded_video', { textResponse: 'Just text' }),
    false,
  )
  assert.equal(
    isSubmissionMethodValid('recorded_video', { attachmentUrl: '/api/learning-files/video?preview=1' }),
    true,
  )
  assert.equal(
    isSubmissionMethodValid('recorded_video', { linkUrl: 'https://youtube.com/watch?v=123' }),
    true,
  )

  // 4. photo_evidence: valid if photo attached or image url
  assert.equal(isSubmissionMethodValid('photo_evidence', {}), false)
  assert.equal(
    isSubmissionMethodValid('photo_evidence', { textResponse: 'No photo' }),
    false,
  )
  assert.equal(
    isSubmissionMethodValid('photo_evidence', { attachmentUrl: '/api/learning-files/img?preview=1' }),
    true,
  )
  assert.equal(
    isSubmissionMethodValid('photo_evidence', { linkUrl: 'https://photos.app.goo.gl/xyz' }),
    true,
  )

  // 5. project_link: valid if linkUrl is present
  assert.equal(isSubmissionMethodValid('project_link', {}), false)
  assert.equal(
    isSubmissionMethodValid('project_link', { textResponse: 'Notes only' }),
    false,
  )
  assert.equal(
    isSubmissionMethodValid('project_link', { linkUrl: 'https://github.com/my-project' }),
    true,
  )

  // 6. text_journal: valid if textResponse is non-empty
  assert.equal(isSubmissionMethodValid('text_journal', {}), false)
  assert.equal(
    isSubmissionMethodValid('text_journal', { textResponse: '   ' }),
    false,
  )
  assert.equal(
    isSubmissionMethodValid('text_journal', { textResponse: 'My reflection for today.' }),
    true,
  )

  // 7. whiteboard_drawing: valid if drawing attached OR notes OR link
  assert.equal(isSubmissionMethodValid('whiteboard_drawing', {}), false)
  assert.equal(
    isSubmissionMethodValid('whiteboard_drawing', {
      attachmentUrl: '/api/learning-files/drawing?preview=1',
    }),
    true,
  )
  assert.equal(
    isSubmissionMethodValid('whiteboard_drawing', {
      textResponse: 'Diagram explanation: Step 1 -> Step 2',
    }),
    true,
  )

  // 8. live_quiz: valid if quizAnswers has entries OR text response is provided
  assert.equal(isSubmissionMethodValid('live_quiz', {}), false)
  assert.equal(
    isSubmissionMethodValid('live_quiz', { quizAnswers: { q1: 'Option B' } }),
    true,
  )
  assert.equal(
    isSubmissionMethodValid('live_quiz', { textResponse: '1. True, 2. B, 3. Photosynthesis' }),
    true,
  )
})

test('AssignmentsClient renders file upload capabilities and input hooks for submission methods', () => {
  // Document / PDF file upload input and guidance
  assert.match(clientSource, /accept="\.pdf,\.doc,\.docx,\.txt,\.rtf,\.pages,application\/pdf/)
  assert.match(clientSource, /Attach Document \/ PDF/)
  assert.match(clientSource, /Upload PDF, Word document, or text file up to 10MB/)

  // Voice memo in-browser recording and file upload picker
  assert.match(clientSource, /Record Voice Memo/)
  assert.match(clientSource, /Recording Voice Memo…/)
  assert.match(clientSource, /Stop Recording/)
  assert.match(clientSource, /accept="audio\/\*,\.mp3,\.wav,\.m4a,\.webm,\.ogg,\.aac"/)
  assert.match(clientSource, /navigator\.mediaDevices\?\.getUserMedia/)
  assert.match(clientSource, /MediaRecorder/)

  // Recorded video camera recorder, file picker and share link
  assert.match(clientSource, /<VideoCameraRecorder/)
  assert.match(clientSource, /accept="video\/mp4,video\/webm,video\/quicktime,video\/\*"/)
  assert.match(clientSource, /Choose a video file \(\.mp4, \.webm, \.mov up to 10MB\)/)
  assert.match(clientSource, /YouTube, Loom, Google Drive, Vimeo/)

  // Photo evidence with CameraSnapshot + computer upload
  assert.match(clientSource, /<CameraSnapshot/)
  assert.match(clientSource, /accept="image\/png,image\/jpeg,image\/webp,image\/heic,image\/\*"/)
  assert.match(clientSource, /Or upload image from computer/)

  // Interactive Assignment Slate launcher and manual drawing upload
  assert.match(clientSource, /Interactive Assignment Slate/)
  assert.match(clientSource, /Open Interactive Slate/)
  assert.match(clientSource, /accept="image\/\*,\.pdf"/)

  // Project link test button and auto prefixing
  assert.match(clientSource, /Test Link/)
  assert.match(clientSource, /autoPrefixUrl/)

  // Text journal word and character counters
  assert.match(clientSource, /words/)
  assert.match(clientSource, /characters/)

  // Live quiz interactive questions or response area
  assert.match(clientSource, /Interactive Quiz Questions/)
  assert.match(clientSource, /Quiz Response & Answers/)

  // File upload handler and button labels
  assert.match(clientSource, /handleStudentFileUpload/)
  assert.match(clientSource, /Uploading file…/)
  assert.match(clientSource, /Submit work/)
})

// ─── Consolidated Submission Drawer & Slate Tests ───────────────────────────────

test('StudentAssignmentDrawer: consolidated submission options pill tabs are present and properly styled', () => {
  // Container & section test-id
  assert.match(drawerSource, /data-testid="consolidated-submission-section"/)
  assert.match(drawerSource, /How do you want to answer\?/)

  // Segmented pill tab buttons styling
  assert.match(drawerSource, /min-h-11/)
  assert.match(drawerSource, /rounded-\[11px\]/)
  assert.match(drawerSource, /border-\[var\(--navy\)\] bg-slate-50 font-bold text-slate-900 shadow-2xs/)
  assert.match(drawerSource, /border-slate-200 text-slate-600 hover:border-slate-300/)

  // Consolidated options items
  assert.match(drawerSource, /label:\s*'Type'/)
  assert.match(drawerSource, /label:\s*'Open My Slate'/)
  assert.match(drawerSource, /label:\s*'Upload File'/)
  assert.match(drawerSource, /label:\s*'Add Link'/)
  assert.match(drawerSource, /label:\s*'Record Voice'/)
  assert.match(drawerSource, /label:\s*'Record Video'/)
  assert.match(drawerSource, /label:\s*'Quiz'/)

  // Dynamic underlying work area switches by responseTab
  assert.match(drawerSource, /responseTab === 'type'/)
  assert.match(drawerSource, /responseTab === 'slate'/)
  assert.match(drawerSource, /responseTab === 'file'/)
  assert.match(drawerSource, /responseTab === 'link'/)
  assert.match(drawerSource, /responseTab === 'voice'/)
  assert.match(drawerSource, /responseTab === 'video'/)
  assert.match(drawerSource, /responseTab === 'quiz'/)
})

test('StudentAssignmentDrawer: top template materials cards do not render auto-selected Resume/Start Slate button', () => {
  // Locate the Template Materials Cards section
  const templateSectionIndex = drawerSource.indexOf('Template Materials Cards')
  assert.ok(templateSectionIndex > 0, 'Template Materials Cards section should exist')

  const nextSectionIndex = drawerSource.indexOf('My Saved Work', templateSectionIndex)
  assert.ok(nextSectionIndex > templateSectionIndex, 'My Saved Work follows Template Materials')

  const templateCardsBlock = drawerSource.slice(templateSectionIndex, nextSectionIndex)

  // Keeps view/download action
  assert.match(templateCardsBlock, /Open \/ Download File/)
  assert.match(templateCardsBlock, /Open My Copy/)

  // Does NOT render "Resume My Slate" or "Start Working on My Slate" in top cards
  assert.doesNotMatch(templateCardsBlock, /Resume My Slate/)
  assert.doesNotMatch(templateCardsBlock, /Start Working on My Slate/)
  assert.doesNotMatch(templateCardsBlock, /✏️ Resume My Slate/)
  assert.doesNotMatch(templateCardsBlock, /🎨 Start Working on My Slate/)

  // Real-Time Collab Blank Canvas Hero Card is not present above template materials
  assert.doesNotMatch(drawerSource, /Real-Time Collab Blank Canvas Hero Card/)
})

test('StudentAssignmentDrawer: Added Submissions section displays added items and supports removal and editing', () => {
  // Header and container
  assert.match(drawerSource, /data-testid="added-submissions-section"/)
  assert.match(drawerSource, /Added Submissions/)
  assert.match(drawerSource, /\(\{totalAddedCount\}\)/)

  // Empty state message
  assert.match(drawerSource, /No items added yet\. Select an option above to attach your work\./)

  // Written reflection item with Edit and Trash buttons
  assert.match(drawerSource, /Written Reflection/)
  assert.match(drawerSource, /setResponseTab\('type'\)/)
  assert.match(drawerSource, /setReflectionText\(''\)/)

  // Slate / Drawing item with Open Slate and Remove buttons
  assert.match(drawerSource, /Interactive Slate Work/)
  assert.match(drawerSource, /Open Slate/)

  // Files, photos, links, voice, video removal via Trash2
  assert.match(drawerSource, /removeAttachment\(idx\)/)
  assert.match(drawerSource, /setPhotoUrl\(''\)/)
  assert.match(drawerSource, /setVideoUrl\(''\)/)
})

test('StudentAssignmentSlate: multi-slide assignments show navigation and single slides keep their background selector', () => {
  assert.match(slateSource, /export type SlateTemplateMaterial/)
  assert.match(slateSource, /templateMaterials\?: SlateTemplateMaterial\[\]/)
  assert.match(slateSource, /aria-label="Previous slide"/)
  assert.match(slateSource, /Slide \{activeSlideIndex \+ 1\} of \{slides\.length\}/)
  assert.match(slateSource, /aria-label="Next slide"/)
  assert.match(slateSource, /data-testid="slate-background-selector"/)
  assert.match(slateSource, /aria-label="Select background attachment"/)
  assert.match(slateSource, /Blank canvas/)
})

test('StudentAssignmentSlate: autosaves all slides and gives each slide its own canvas and drawing history', () => {
  assert.match(slateSource, /const slide = current\.slides\[current\.activeSlideIndex\]/)
  assert.match(slateSource, /const history = change\(slide\.history\)/)
  assert.match(slateSource, /key=\{activeSlide\.id\}/)
  assert.match(slateSource, /objects: active\.objects,\s+slides,\s+activeSlideIndex: slate\.activeSlideIndex/)
  assert.match(slateSource, /body: JSON\.stringify\(\{ boardDoc: buildDoc\(slateRef\.current, renderedPagesRef\.current\) \}\)/)
  assert.match(slateSource, /'slides' in value && Array\.isArray\(value\.slides\)/)
  assert.match(slateSource, /const legacy = deserializeBoard\(value\)/)
})

test('StudentAssignmentSlate: PDF pages use durable references and are rendered on demand', () => {
  assert.match(slateSource, /await withPdfDeadline\(import\('pdfjs-dist'\), signal\)/)
  assert.match(slateSource, /expandPdfSlides\(slateRef\.current, sourceUrl, pdf\.numPages\)/)
  assert.match(slateSource, /await activePdf\.getPage\(pdfPageNumber\)/)
  assert.match(slateSource, /await renderTask\.promise/)
  assert.match(slateSource, /open the original PDF/)
  assert.match(slateSource, /backgroundUrl=\{currentBackgroundUrl\}/)
})
