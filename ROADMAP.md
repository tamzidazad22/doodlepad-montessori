# Doodlepad Microschool OS — Product & Engineering Roadmap
*Last Updated: 2026-12-14 (Post-Katelynn Stone Sessions 1 & 2)*

---

## 1. Executive Summary & Timeline Constraints
- **Pilot Partner**: Everroot Academy (Katelynn Stone, Director & Lead Educator).
- **Target Cohort**: Combined 6th–8th grade studio (12 students, including neurodivergent learners).
- **Key Deadlines**:
  - **Tuesday, Dec 15 @ 3:00 PM – 3:15 PM**: Hard-stop 15-min check with Katelynn to verify student logins, session launch, and Google Meet connectivity.
  - **Wednesday, Dec 16 & Thursday, Dec 17**: **Live classroom pilot with all 12 students**.

---

## 2. Immediate P0 Priorities (Must-Ship Tonight for Tuesday 3:00 PM Check)

### P0.1: Student Session Modal & "Start Session" Flow Fix
- **Problem**: When a student clicks "Start Session" in Today's sessions view, it scrolls down or redirects in an infinite loop (`/student-work` $\leftrightarrow$ `/student-home`).
- **Target Experience**: Clicking a session card or "Start Session" opens a dedicated **Student Session Modal / Workspace**:
  1. **Direct Google Meet Link / "Join Online Session" Button**: Prominently surfaced so students can immediately enter class.
  2. **Linked Assignments**: Cards for any assignments linked to that session with one-click opening.
  3. **Whiteboard / Slate Launch**: Instant button to open the session slate/whiteboard.
  4. **Session Resources**: View and open attached teacher resources (YouTube embeds, PDFs, Google Docs).

### P0.2: Whiteboard / Slate Text Box Word-Wrapping & Resizing
- **Problem**: When students add text on an annotated worksheet, the text expands into a rigid single line without wrapping, preventing them from fitting their answers into designated worksheet boxes.
- **Target Experience**: Text boxes support width resizing handles and automatic word-wrapping.

### P0.3: SpeedGrader Audio Playback Fix
- **Problem**: Students can record and preview voice memos, but teachers cannot hear or play the audio when reviewing submissions in SpeedGrader.
- **Target Experience**: Audio player in SpeedGrader properly streams and plays recorded student voice memos across all browser contexts.

---

## 3. P1 Priorities (Sprint 2 — Wednesday Live Class & Thursday Review)

### P1.1: Assignment Builder — Skill Tagging from Curriculum
- Allow teachers to tag 1–3 target skills from the weekly theme / scope & sequence when building assignments.
- Submissions automatically link evidence to those target skills in the Gradebook.

### P1.2: SpeedGrader Speech-to-Text Dictation
- Microphone button inside the SpeedGrader feedback box allowing guides to dictate qualitative assessment notes verbally (essential for students who participate verbally but cannot read/write).

### P1.3: Recurring / Ongoing Multi-Day Daily Journal
- Support for "Current Events" and daily inquiry routines: an ongoing student assignment/slate that persists across days rather than requiring a new assignment created every morning.

---

## 4. P2 Priorities (Winter Break / January Spring Launch)

### P2.1: Report Card & Gradebook by Subject & Growth
- Subject-level mastery rollups (ELA average, Math average).
- Multi-attempt skill progression (Attempt 1 $\to$ Attempt 2 $\to$ Attempt 3 over multiple weeks).
- Ability to carry forward/loop skills across multiple weeks.

### P2.2: Mobile Parent Messaging
- Dedicated parent communication channel with image attachments and optional email/SMS notifications.
