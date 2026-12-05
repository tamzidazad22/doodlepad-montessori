# Everroot Academy Pilot: Ideal Solution, Architecture & 10 Success Criteria

**Meeting Reference**: December 3, 2026 (40:15 Comprehensive Demo & Pilot Alignment)  
**Participants**: Tamzid Azad (Doodlepad Microschools) & Katelynn Stone (Director / Lead Educator, Everroot Academy)  
**Target Pilot**: December 9 – December 17, 2026 (6th–8th Grade Combined Cohort: 12 Students, 8 Families)  
**Downloadable Word Document**: [everroot-academy-success-criteria-and-architecture.docx](file:///Users/tamzidazad/Documents/Codebases/doodlepad-microschool/docs/everroot/everroot-academy-success-criteria-and-architecture.docx)

---

## 1. Pedagogical Architecture: How Curriculum, Themes, Lessons, Classes & Sessions Relate

During the call [18:13–20:25, 35:55–37:05], Katelynn explained how Everroot Academy structures its planning, instructional execution, and evaluation. Rather than keeping these functions in disconnected spreadsheets or isolated software modules, Doodlepad integrates them into a direct, cohesive pedagogical pipeline that mirrors how educators design learning experiences.

### Katelynn's Core Mental Model: From Topic to Lesson to Evidence
Katelynn summarized her planning flow:
> *"The way that it manifests on my side right now is I have our scope and sequence curriculum, where the topic of the week is on the left, and then I have ELA, science, social studies, all that. And so I lay out day by day each skill and what we're doing each day. And then I have my grade book set up where, once it manifests, I go in and put the evidence from that week, and I'll link the lesson that we taught that week in the gradebook so that I can see exactly what we were doing if I need to. That's how I start my planning process: I look at the topic, I look at the skills, and then I build the lesson from there."* — **Katelynn Stone [18:13–19:35]**

Tamzid Azad re-confirmed and committed to this structure at [35:55]:
> *"Set up weekly themes and skills associated with them, and there's a place to manage your lessons. And when you assess them in the gradebook, those skills could be pulled into the gradebook."*

Doodlepad translates this mental model into five clearly defined, interconnected operational entities:

| Concept / Entity | Role & Pedagogical Purpose | Everroot Operational Implementation |
| :--- | :--- | :--- |
| **1. Curriculum** *(Master Scope & Sequence)* | Foundational repository of academic standards, skill taxonomies, and competencies across core subject disciplines (ELA, Math, Science, Social Studies). Defines what students should know and master over the semester or academic year. | Imported or customized by Katelynn. Houses her multi-grade skill standards library so teachers and guides never have to manually re-type skill codes or descriptions. |
| **2. Weekly Themes** *(Thematic Umbrella)* | The overarching interdisciplinary topic for a specific calendar week (e.g., *"Community Action & Accessibility"* or *"Ecosystems & Biodiversity"*). Selects and curates 3–6 target focus skills from the Curriculum for that week. | Katelynn's planning starting point. Anchors the week's interdisciplinary projects and is shared with families through rich weekly newsletters and announcements. |
| **3. Lessons** *(Instructional Design & Projects)* | The concrete pedagogical plans built directly from the theme and target skills. Lays out what the educator and students are doing day-by-day (e.g., project briefs, learning activities, required materials, discussion prompts, student tasks). | Built directly from Theme + Skills (*"I look at the topic, I look at the skills, and then I build the lesson from there"*). Linked directly into the Gradebook so teachers can inspect the exact lesson when reviewing student evidence. |
| **4. Classes (Cohorts)** *(The Learning Community)* | The persistent social and instructional group of learners and educators. Governs student enrollment, teacher assignments, accommodations, permissions, and group-level analytics. | Everroot's combined 6th–8th grade class (12 students, 8 families). Serves as the roster container for daily live collaboration, individual student slates, and gradebook rosters. |
| **5. Sessions** *(The Live Execution Block)* | The real-time, scheduled calendar event (e.g., Friday 10:00 AM – 11:30 AM). Connects a Class to a scheduled Lesson under the Weekly Theme. Acts as the live runtime container for the video room, interactive whiteboard, and student artifacts. | The live execution environment. Houses the teacher-first Online Session video room, student whiteboard grid (individual slates or shared canvas), and real-time photo/drawing capture. |

### Relational Pipeline & Workflow
```mermaid
flowchart TD
    subgraph MacroPlanning ["1. Macro & Weekly Planning"]
        CURRICULUM["Curriculum (Scope & Sequence Master Skills)"]
        THEME["Weekly Theme (Thematic Topic & Curated Focus Skills)"]
        LESSON["Lessons (Day-by-Day Project Briefs & Activities)"]
        
        CURRICULUM -->|Informs & populates skills| THEME
        THEME -->|Theme + Skills shape| LESSON
    end

    subgraph Roster ["2. School Organization"]
        CLASS["Class / Cohort (Everroot 6th–8th Grade: 12 Students)"]
    end

    subgraph LiveExecution ["3. Daily Execution"]
        SESSION["Learning Session (Scheduled Calendar Block, e.g. Friday 10:00 AM)"]
        LESSON -->|Assigned instructional plan| SESSION
        CLASS -->|Enrolled student roster & guide| SESSION
        
        VIDEO["📹 Online Session (Live Video with Teacher Gate)"]
        BOARD["🎨 Whiteboard Studio (Individual Slates + Shared Canvas)"]
        SESSION --> VIDEO
        SESSION --> BOARD
    end

    subgraph Assessment ["4. Automated Evidence & Evaluation"]
        ARTIFACTS["Student Artifacts (Whiteboard drawings, photos, files)"]
        GRADEBOOK["📊 Gradebook Assessment Grid (Evaluated against tagged skills)"]
        
        BOARD --> ARTIFACTS
        ARTIFACTS -->|Auto-populates evidence| GRADEBOOK
        LESSON -.->|Direct Lesson Link embedded in Gradebook| GRADEBOOK
        THEME -.->|Skills column alignment| GRADEBOOK
    end
```

### The 6-Stage Operational Workflow Pipeline
1. **Phase 1: Curriculum Informs Theme**: The Curriculum provides the master skill bank. When planning an upcoming week, Katelynn designates the overarching topic in Weekly Themes and tags 3–6 target skills directly from the scope and sequence.
2. **Phase 2: Theme & Skills Shape Lessons**: From the theme and target skills, Katelynn builds the concrete Lessons (*"theme, skills, then lesson"*). Each lesson specifies the day-by-day learning objective, project activities, materials, and expectations.
3. **Phase 3: Lessons Schedule into Class Sessions**: Within a Class cohort (Everroot 6th–8th grade), daily scheduled Sessions are created on the school calendar, linking the class to the specific Lesson planned for that day.
4. **Phase 4: Sessions Drive Live Classroom Work**: During the live session, the teacher initiates the Online Session (video) and Whiteboard Studio. Students solve challenges on their Individual Slates or brainstorm together on the Collaborative Canvas.
5. **Phase 5: Student Artifacts Capture Evidence**: Real-time whiteboard drawings, digital exports, and physical notebook photos captured inside the live session become tangible student learning artifacts tied to that session.
6. **Phase 6: Automatic Gradebook Sync & Lesson Linking**: Artifacts and evaluations automatically sync to the Gradebook. When Katelynn opens the assessment grid, the target skills are pre-populated, student evidence is attached, and the originating Lesson is hyperlinked directly to the entry—allowing the educator to review exactly what was taught alongside student mastery.
7. **Consolidated Workspace Architecture**: Per Katelynn's direct recommendation [19:58–20:25] that having separate "Curriculum" and "Weekly Theme" tabs caused administrative redundancy, Doodlepad unifies Curriculum, Themes, and Lesson Management into a single fluid workspace. Educators can view their multi-week arc, drill into daily lessons, and view skill alignments without toggling between disconnected tabs.

---

## 2. The Ideal Solution & 10 Success Criteria (Your Notes & Commitments)

During the call [4:00, 35:14–37:25], these 10 items were established as the unmissable criteria that must succeed for Everroot to proceed with live adoption:

### 1. Seamless Role Switching (4 Distinct Views) [35:35]
- **Specifications & Scope**: The platform enforces strict role-based access control across four distinct user personas:
  - **Operator / Admin**: Full organizational oversight, multi-cohort management, schedule configuration, staff billing/payroll settings.
  - **Teacher / Guide**: Classroom studio, session scheduling, whiteboard controls, gradebook evaluation, student slates.
  - **Parent / Family**: Transparent access to student attendance, weekly theme newsletters, child's gradebook evidence, and teacher announcements.
  - **Student**: Distraction-free, high-focus workspace with quick-code login, active whiteboard canvas, assignments, and real-time session access.
- **Commitment to Katelynn**: Tamzid committed to providing Katelynn two dedicated logins on December 7 (one as School Operator, one as Lead Teacher) so she can evaluate both administrative oversight and classroom delivery without permissions cross-contamination.

### 2. Frictionless Student Access on Any Device [5:19, 22:38]
- **Specifications & Scope**: Middle school students join live learning without complex password resets or email barriers. Access is managed via simple, secure quick codes (`/student-login`).
  - **Responsive Adaptive Layout**: Full desktop/Chromebook canvas layout with toolbars and split views; streamlined mobile layout for students joining from smartphones or in transit (e.g. cars between extracurriculars).
  - **Zero Friction**: Student identities are verified against the class roster upon quick-code submission, immediately loading the active class session.
- **Commitment to Katelynn**: Verified on both mobile touchscreen browsers (iOS Safari, Android Chrome) and desktop Chromebooks/laptops prior to the December 9 pre-pilot launch.

### 3. Dual-Mode Interactive Whiteboard [4:55–6:10]
- **Specifications & Scope**: The whiteboard operates in two specialized pedagogical modes:
  - **Individual Slates (Private Desks)**: Every student works independently on their own canvas. The teacher monitors the entire classroom in real-time using either the Student Grid View or Split-Screen desk view.
  - **Collaborative Canvas**: A shared, synchronous board for group brainstorming, collaborative problem-solving, and live presentations with real-time multi-cursor tracking and labeled student nametags.
  - **Host Command & Control**: Instant one-click teacher lock/freeze control to freeze student drawing instantly when giving instructions, alongside bounded drawing zones.
- **Commitment to Katelynn**: Individual slates and collaborative modes are fully togglable with one click, preserving student artwork across mode transitions.

### 4. Secure Video Calling ("Online Session") [7:12–8:27, 36:12]
- **Specifications & Scope**: Video conferencing is natively integrated directly alongside the active whiteboard canvas without requiring students to switch windows or tabs.
  - **Strict Safety Gate (Katelynn’s Non-Negotiable)**: The teacher must initiate the room first. Students cannot wait unsupervised in an open room. If a student attempts to join prior to teacher launch, they receive a waiting screen.
  - **Host Termination**: When the teacher ends the session, the meeting room immediately terminates for all connected students, preventing lingering unmoderated chats.
  - **Resilient Fallback**: Support for both native WebRTC video and an automated Google Meet fallback link if network bandwidth requires it.
- **Commitment to Katelynn**: The teacher-first gate is strictly enforced via server-side session state checks (`/api/sessions/[id]/meeting`) and verified live on production.

### 5. Consolidated Theme, Curriculum & Lesson Planning [18:13–20:25, 23:45, 35:55–36:00]
- **Specifications & Scope**: Rather than scattering curriculum goals across disconnected tabs, the platform consolidates Weekly Themes, Scope & Sequence skills, and daily Lesson management into one cohesive workflow.
  - **Complete Pedagogical Alignment**: Teachers manage themes, tag associated focus skills, and build daily lessons from those skills in one centralized interface.
  - **Elimination of Redundancy**: Addressed Katelynn's observation that having separate "Curriculum" and "Weekly Theme" tabs caused administrative duplication. Themes and lessons now embed directly into the curriculum timeline.
  - **One-Click Week Copy**: Teachers can duplicate prior week structures, adjust topics, and pull skills from the master curriculum library in seconds.
- **Commitment to Katelynn**: The consolidated planning view will be ready for testing in the Dec 7 onboarding package, allowing Katelynn to schedule her Dec 9–17 pilot lessons effortlessly.

### 6. Automatic Gradebook, Skill Pull-Through & Lesson Linking [18:36, 36:03]
- **Specifications & Scope**: Eliminates the traditional manual data entry required to bridge lesson activities with gradebooks.
  - **Dynamic Skill Sync**: Skills tagged during weekly theme planning and daily lessons automatically populate the Gradebook assessment matrix for every enrolled student.
  - **Direct Lesson Linking**: Gradebook entries include a direct link back to the specific Lesson taught that week, allowing Katelynn to review lesson context and materials directly alongside student assessment evidence.
  - **Evidence Attachment**: Student whiteboard snapshots, submitted photos, and teacher notes link directly to the target skill column with one click.
- **Commitment to Katelynn**: Gradebook sync ensures that evaluating student mastery requires zero duplicate data entry—evidence and originating lesson context connect directly from live sessions.

### 7. Dual-Track Student Submissions [24:00–25:14]
- **Specifications & Scope**: Accommodates both immediate classroom artifacts and structured independent work:
  - **Real-Time Session Artifacts**: Students snap photos of physical notebook work or export their digital whiteboard slates directly inside an active live session.
  - **Formal Independent Assignments**: Take-home projects and writing tasks with clear open/close submission windows, rich instructions, and rubrics.
- **Commitment to Katelynn**: Students can submit work through both modalities, and teachers can review both side-by-side in the session summary and gradebook.

### 8. Communication with Rich Previews & Templates [8:59–9:20, 23:42]
- **Specifications & Scope**: School-to-home communication that engages families through modern, professional visual formatting:
  - **Rich Previews**: Automatic unfurling of YouTube videos, web articles, and research resources embedded into announcements and newsletters.
  - **Newsletters & Announcements**: Pre-built templates for weekly family digests, emergency notices, and project showcases with emoji reactions and read tracking.
- **Commitment to Katelynn**: Everroot's weekly newsletter workflow will be pre-loaded with templates matching her existing communication style.

### 9. Accessibility & Accommodations (Katelynn’s Top UX Metric) [37:05–37:15]
- **Specifications & Scope**: Katelynn stated explicitly: *"Under user experience, I'm probably going to look most at accessibility—if there are kiddos who can't access content."*
  - **High-Contrast & Typography**: WCAG AA compliant contrast ratios, scalable typography, clear visual hierarchy, and readable dyslexic-friendly font support.
  - **Assistive Technology**: Keyboard navigable drawing tools, descriptive ARIA labels on all canvas controls, screen-reader friendly session announcements, and clean focus indicators.
- **Commitment to Katelynn**: Doodlepad has conducted an accessibility audit across student interfaces to ensure all 12 students, including those with diverse accommodation needs, can participate equally.

### 10. Data Privacy, COPPA & Parental Consent [30:08–30:34, 38:03–39:15]
- **Specifications & Scope**: Because Everroot serves 6th–8th graders (some aged 11–12, hence under 13), compliance with the Children's Online Privacy Protection Act (COPPA) and FERPA is essential.
  - **Educational School Consent**: Operating under the FTC School Consent Rule, Everroot Academy acts on behalf of parents to authorize software used exclusively for educational purposes.
  - **First-Time Login Consent Gate**: Katelynn will provide her existing waiver bullets, which Doodlepad will present as an interactive *"Terms of Participation & Privacy Acknowledgment"* upon first student and parent login.
  - **Zero Commercial Exploitation**: Strict guarantee of zero behavioral tracking, zero third-party data selling, and encrypted student data isolation.
- **Commitment to Katelynn**: A clean, one-page Data Privacy & Pilot Agreement will be delivered on December 7 alongside the onboarding package for Katelynn's formal sign-off.

---

## 3. Pilot Timeline, Deliverables & Testing Milestones

| Milestone Date | Core Deliverable / Activity | Success Verification Criteria |
| :--- | :--- | :--- |
| **Sunday, Dec 7, 2026**<br>*(Onboarding Package)* | Tamzid emails Katelynn her onboarding package:<br>• Operator & Teacher login credentials<br>• Step-by-step Testing Manual<br>• 1-Page Pilot Agreement & Data Privacy Waiver | Katelynn successfully logs in to both accounts and verifies school configuration, class rosters, and scheduled session visibility. |
| **Monday, Dec 8, 2026**<br>*(MOI Assessment Day)* | Everroot Academy Middle of the Year (MOI) diagnostic testing.<br>*(No live platform testing on this day).* | Zero platform interruption during internal diagnostic evaluations; systems remain in staging readiness. |
| **Dec 9 – Dec 17, 2026**<br>*(Live Pre-Pilot Period)* | Live classroom testing with combined 6th–8th grade class (12 students, 8 families):<br>• Live Online Sessions with Teacher-First Safety Gate<br>• Whiteboard Individual Slates & Collaborative Canvas<br>• Daily Artifact Submissions & Gradebook Skill Tagging | Daily instructional delivery executed with zero safety breaches, smooth video connections, and accurate gradebook synchronization. |
| **January 2027**<br>*(Full Spring Adoption)* | Post-pilot review, feedback synthesis, and transition to permanent operating contract for Spring Semester. | Everroot Academy adopts Doodlepad as its primary learning management and virtual studio operating system. |

---
*Prepared with care for Katelynn Stone & Everroot Academy by Doodlepad Microschools.*
