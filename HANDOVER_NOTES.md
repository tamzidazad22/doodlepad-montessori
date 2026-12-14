# Doodlepad Microschool OS — Session Handover Notes
*Generated: 2026-12-14 | Commit: 2c8ed9e | Deployment: Production Live*

---

## 1. Deployment & Working Tree Status
- **Commit**: `2c8ed9e` (`fix(whiteboard): preserve push_mode, clear feedback on overwrite, and prevent student autosave echo`)
- **Git Branch**: `origin/main` (Pushed to GitHub, automated Vercel production deployment)
- **TypeScript Compilation**: Clean (`npx tsc --noEmit` exits with 0 errors)
- **Live Production URL**: [https://school.doodlepad.ai](https://school.doodlepad.ai) (Vercel automatic deployment)

---

## 2. Key Completed Features & Fixes in Recent Sprints

1. **Whiteboard "Fresh Start / Overwrite" Slate Push Fix**:
   - Fixed `BoardDoc` and `deserializeBoard()` in `apps/web/src/lib/whiteboard.ts` to retain `push_mode?: 'merge' | 'overwrite'`. Previously, `deserializeBoard` stripped `push_mode`, causing student clients to reject overwrite commands and autosave old dirty strokes back over the teacher's push.
   - Fixed `apps/web/src/app/api/whiteboard/push/route.ts` to delete existing teacher feedback notes (`kind: 'feedback'`) when `mode === 'overwrite'`.
   - Fixed `apps/web/src/app/(dashboard)/whiteboard/WhiteboardClient.tsx` to:
     - Optimistically clear `feedback` and update `studentBoards` in the Studio live grid view immediately on push success.
     - Reset student history (`hist`), set `dirty.current = false`, cancel pending in-flight autosave timers, and update background/templates cleanly when `mine.push_mode === 'overwrite'`.
   - Added unit test suite `whiteboard-push-slates.test.mjs` (35 passing tests).

2. **Complete Attempt History with Timestamps**:
   - Implemented in **SpeedGrader** (`AssignmentsClient.tsx`) and **Student Review** (`AssignmentReview.tsx`).
   - Guides and students can browse previous attempts with full submission timestamps, score history, and feedback provenance.

2. **Multi-Media Coexistence**:
   - Voice memos and camera video submissions now co-exist cleanly without overwriting or clearing one another (`StudentAssignmentSlate.tsx`, `AssignmentsClient.tsx`).

3. **Submission Medium Gating**:
   - Enforced allowed submission mediums (text, drawing/slate, voice, video, file upload) on the student assignment submission modal based on teacher configuration.

4. **Due Time Picker in Assignment Builder**:
   - Teachers can now specify both date and exact deadline time in the assignment creation and edit workflow.

5. **1-Attempt Submission Restriction & Student Locking**:
   - Locked assignments properly prevent re-submissions once the attempt limit is reached, giving clear feedback states in the student UI.

6. **DatePicker Popover Portal with Auto-Flip Collision Detection**:
   - Resolved cutoff/overflow issues inside modals and drawers by rendering the date picker popover via a React portal with viewport collision detection and auto-flip.

7. **Whiteboard Push-to-Slates Overwrite Canvas Clear**:
   - Whiteboard push-to-slates properly handles target slate clearing and synchronization without corrupting preexisting vectors.

8. **Broken Annotated Image Vector Fallback**:
   - `<MiniBoard>` gracefully renders vector paths even if underlying background/annotated image assets fail to load or resolve.

---

## 3. Architecture & Operational Guidelines
- **Project Root**: `/Users/tamzidazad/Documents/Codebases/doodlepad-microschool`
- **Scrum Master Protocol**: Technical PM / Scrum Master orchestrates architecture, specifications, acceptance criteria, and quality checks. Implementation tasks are delegated to worker agents (Codex / Claude / internal subagents).
- **Verification Commands**:
  - `pnpm --filter @doodlepad/web exec tsc --noEmit`
  - `pnpm test`
