import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const camera = readFileSync('src/components/student/CameraSnapshot.tsx', 'utf8')
const assignments = readFileSync('src/app/(dashboard)/assignments/AssignmentsClient.tsx', 'utf8')
const sessions = readFileSync('src/components/StudentSessions.tsx', 'utf8')
const uploadRoute = readFileSync('src/app/api/learning-files/route.ts', 'utf8')
const submissionRoute = readFileSync('src/app/api/assignments/[id]/submissions/route.ts', 'utf8')

test('EVR-102 provides in-app camera and native mobile capture fallback', () => {
  assert.match(camera, /navigator\.mediaDevices\?\.getUserMedia/)
  assert.match(camera, /accept="image\/\*"/)
  assert.match(camera, /capture="environment"/)
  assert.match(camera, /facingMode: \{ ideal: 'environment' \}/)
  assert.match(camera, /playsInline/)
  assert.match(camera, /cameraRequestRef/)
  assert.match(camera, /mountedRef/)
  assert.match(camera, /stream\.getTracks\(\)\.forEach\(\(track\) => track\.stop\(\)\)/)
  assert.match(camera, /starting \? 'Starting camera…'/)
})

test('EVR-102 compresses, previews, and supports retaking before submission', () => {
  assert.match(camera, /MAX_PHOTO_EDGE = 1920/)
  assert.match(camera, /JPEG_QUALITY = 0\.82/)
  assert.match(camera, /canvas\.toBlob/)
  assert.match(camera, /Preview of the work photo/)
  assert.match(camera, />\s*Retake\s*</)
  assert.match(camera, /Submit work/)
})

test('camera widget is connected to both live student submission flows', () => {
  assert.match(assignments, /<CameraSnapshot/)
  assert.match(assignments, /assignment_id/)
  assert.match(assignments, /onBusyChange=\{setStudentPhotoUploading\}/)
  assert.match(sessions, /<CameraSnapshot/)
  assert.match(sessions, /onBusyChange=\{setPhotoBusy\}/)
  assert.match(sessions, /disabled=\{busy \|\| photoBusy\}/)
})

test('assignment photo upload requires a published accessible assignment', () => {
  assert.match(uploadRoute, /assignmentId = form\.get\('assignment_id'\)/)
  assert.match(uploadRoute, /\.eq\('status', 'published'\)/)
  assert.match(uploadRoute, /\.contains\('student_ids', \[a\.student!\.id\]\)/)
  assert.match(uploadRoute, /Assignment access denied\./)
})

test('assignment submissions bind students to the signed-in user and school', () => {
  assert.match(submissionRoute, /\.eq\('user_id', user\.id\)/)
  assert.match(submissionRoute, /studentId !== student\.id/)
  assert.match(submissionRoute, /\.eq\('school_id', resolvedSchoolId\)/)
  assert.match(submissionRoute, /assignment\.status !== 'published'/)
  assert.match(submissionRoute, /\.contains\('student_ids', \[resolvedStudentId\]\)/)
  assert.match(submissionRoute, /student_id: resolvedStudentId/)
})

test('photo evidence is required and submission controls lock while camera work is active', () => {
  assert.match(assignments, /studentPhotoMissing/)
  assert.match(assignments, /Take or choose a photo before you submit your work\./)
  assert.match(assignments, /studentSubmitting \|\| studentPhotoUploading \|\| studentPhotoMissing/)
  assert.match(assignments, /onBusyChange=\{setStudentPhotoUploading\}/)
  assert.match(sessions, /Wait for your photo to finish attaching before switching sessions\./)
})
