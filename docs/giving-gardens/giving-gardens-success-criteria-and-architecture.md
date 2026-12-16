# Giving Gardens of Indiana: Solution Architecture, Feature Specifications & 8 Success Criteria

**Document Reference**: Giving Gardens of Indiana Discovery & Feature Specification  
**Customer Profile**: Giving Gardens of Indiana (501(c)(3) Nature & Forest Microschool)  
**Campus**: 27-Acre Nature Campus in Indiana (Preschool, Farm & Forest School, Adult Workshops, Summer Camps)  
**Key Stakeholders**:
- **Rachel Alexander**: Founder & Executive Director
- **Jessica**: Educational Director & Lead Guide (Teaches Tuesdays & Thursdays)
- **Tamzid Azad**: Founder & Lead Architect, Doodlepad Microschools  
**Target Timeline**:
- **Mid/Late December 2026**: Verification Demo with Rachel & Jessica (Mon / Wed / Fri availability)
- **January 2027**: White-Glove Data Import & Sandbox Configuration
- **February 2027**: Target Launch for **Preschool Enrollment** on Doodlepad
- **March / April 2027**: Target Launch for **Summer Camp Enrollment** on Doodlepad
- **May / June 2027**: Full Sunset of Brightwheel at conclusion of the academic school year

---

## 1. Executive Summary & Value Proposition

Giving Gardens of Indiana is an established 27-acre nature and forest school serving ages 0 to 18 across multiple children's programs, while running adult regenerative agriculture workshops, seasonal summer camps, and an alternative school partnership.

Currently, Giving Gardens is burdened by fragmented, expensive, and glitchy legacy tooling:
1. **Brightwheel ($215/month)**: Overly complex and expensive; parents encounter severe friction during enrollment (forced logins) and a debilitating "sibling / multi-child bug" where parents cannot access fresh enrollment or liability forms for a second child or returning summer camp camper.
2. **Mailchimp ($13/month)**: Maintained exclusively for community, donor, and newsletter email blasts because Brightwheel is limited strictly to currently enrolled parents.
3. **Google Forms + Google Sheets + Website PayPal Giving Fund**: Clunky workaround used for adult workshops and community classes, completely disconnected from their primary student database and accounting reports.

### The Doodlepad Consolidation & Value Realization
By consolidating onto Doodlepad at the locked founder tier of **$49.95/month**, Giving Gardens achieves:
- **Direct Financial Savings**: Saves **~$178/month ($2,136+/year)** in recurring software overhead.
- **Operational Unification**: Retires Brightwheel, Mailchimp, and the Google Forms/PayPal manual pipeline into one cohesive operating system.
- **Mission-Aligned Capabilities**: Equips Rachel with 501(c)(3) grant-tracking outcome reports, differential multi-rate staff timecards, and instant 1-click parent emergency dialing for outdoor safety.

---

## 2. Pedagogical & Organizational Model

Giving Gardens does not follow a standardized state academic curriculum. Instead, it operates on a **self-directed, place-based nature curriculum** centered around environmental stewardship, bushcraft, regenerative agriculture (food forest, greenhouse, perennial gardens), and social-emotional learning (SEL).

```mermaid
flowchart TD
    subgraph Campus ["Giving Gardens 27-Acre Campus"]
        CAMPUS["Giving Gardens of Indiana (501c3)"]
    end

    subgraph Programs ["5 Distinct Program Offerings"]
        P1["1. Preschool (Ages 0-5, Full-Day, Year-Round)"]
        P2["2. Farm & Forest School (Ages 6-18, 1-2 Days/Wk Homeschool Enrichment)"]
        P3["3. Summer Camps (6-7 Wks, Mon Single / Tue-Thu 3-Day / Fri Single)"]
        P4["4. Adult Workshops (Monthly: Sourdough, Broth, Noodles, Food Forest)"]
        P5["5. Alternative School Partnership (Weekly Wellness Cohort)"]
    end

    subgraph Operations ["Consolidated Doodlepad OS"]
        ENROLL["Frictionless Public Enrollment (Multi-Child & Sibling Safe)"]
        COMM["Multi-Channel Comms (SMS, Email, Native Call Dialer)"]
        GRANT["Grant Tracking & SEL Outcome Reports"]
        PAYROLL["Multi-Role Staff Timecards & Differential Pay Rates"]
        COMMUNITY["External Newsletter Engine (Mailchimp Replacement)"]
        COMMERCE["Integrated Card Checkout & Workshop Registrations"]
    end

    CAMPUS --> P1 & P2 & P3 & P4 & P5
    P1 & P2 & P3 --> ENROLL
    P1 & P2 & P3 & P5 --> GRANT
    P4 --> COMMERCE
    P1 & P2 & P3 & P4 & P5 --> COMM & PAYROLL & COMMUNITY
```

---

## 3. The 8 Core Success Criteria & Feature Specifications

### Feature 1: Multi-Program Architecture & Independent Cohort Logic
- **Transcript Context [00:03:45, 00:13:37, 00:41:59–00:43:00]**: Rachel and Tamzid discussed how Giving Gardens runs 5 separate programs with distinct operating schedules, age spans, and pricing models.
- **Architectural Scope**:
  - The school organization entity supports first-class **Program Types**:
    - `PRE_SCHOOL`: Year-round continuous enrollment.
    - `FARM_AND_FOREST`: Semester-based (two 15-week semesters per school year, 1 or 2 days/week attendance options).
    - `SUMMER_CAMP`: Modular summer matrix (e.g., 6-7 distinct weekly sessions with Mon single-day, Tue-Thu 3-day cohort, and Fri single-day options).
    - `ADULT_WORKSHOP`: Single-session public community events.
    - `COMMUNITY_PARTNER`: Cohort billing for visiting schools.
  - Cohorts, rosters, tuition rates, and attendance logs are isolated by program while rolling up into the master operator dashboard.
- **Acceptance Criteria**:
  1. Operator can create classes and cohorts linked directly to a parent Program.
  2. Attendance, calendar schedules, and tuition rules operate independently per program without data leakage.

---

### Feature 2: Frictionless Public Enrollment & Multi-Child / Sibling Flow
- **Transcript Context [00:19:57–00:21:17, 00:50:56–00:54:47]**: Rachel highlighted Brightwheel’s critical flaw: parents must create an account before enrolling, causing high drop-off during summer camp registration. More painfully, when a family enrolls a second sibling or re-enrolls for summer camp, Brightwheel locks up or serves obsolete forms without allowing fresh liability forms per child.
- **Architectural Scope**:
  - **Zero-Login Public Forms**: Enrollment forms are publicly accessible via dedicated URLs or website embeds. No account or password creation is required to apply.
  - **Multi-Child / Sibling Support**:
    - Parents entering an existing email address are automatically detected as existing family contacts without blocking form submission.
    - Each submission creates an independent `Student` record linked to the `Family` entity with a unique `ApplicationSubmission`.
    - Every child must have their own signed liability waiver, medical conditions, immunization/exemption documents, and emergency contacts.
    - Re-enrollment for new terms (e.g., Summer 2027) loads the current active form template rather than stale cached form states.
  - **Post-Approval Activation**: Once Rachel approves an application from the Operator Inbox, Doodlepad automatically generates an activation email with a 1-click magic link for the parent to set up their portal password and save card details.
- **Acceptance Criteria**:
  1. A parent can submit enrollment for Child #1, and immediately submit a second application for Child #2 using the identical parent email without error or lockout.
  2. Operator receives two distinct student profiles, each with its own timestamped liability and medical documentation.
  3. No parent is forced to register an account before form submission.

---

### Feature 3: Adult Workshops & One-Off Paid Programs (Google Forms + PayPal Consolidation)
- **Transcript Context [00:14:49–00:17:55]**: Giving Gardens hosts monthly adult workshops (sourdough bread, homemade noodles, bone broth, perennial gardening). They currently juggle Google Forms, Google Sheets, and PayPal Giving Fund.
- **Architectural Scope**:
  - **Public Workshop Registration**: Dedicated public event pages with title, instructor bio, event date/time, location (campus greenhouse/kitchen or virtual), seat capacity, and registration fee.
  - **Direct Stripe Checkout**: Integrated card payment flow during sign-up. Seats decrement automatically upon payment confirmation.
  - **Unified Financial Ledger**: Workshop revenue streams directly into Doodlepad’s unified financial ledger, categorizing income under `ADULT_WORKSHOPS` alongside children's `TUITION`.
  - **Roster & Attendance**: Automatically populates an attendee roster for the workshop host with contact numbers and dietary/allergy notes.
- **Acceptance Criteria**:
  1. Public user visits workshop URL, selects seat count, inputs attendee details, and pays via Stripe card checkout.
  2. Payment creates a receipt, confirms reservation via email, decrements available seats, and adds the attendee to the workshop roster.
  3. Operator revenue report reflects workshop income distinctly alongside children's tuition.

---

### Feature 4: Grant Tracking & Custom Measurable Outcomes (SEL & Nature Skills)
- **Transcript Context [00:27:58–00:30:27]**: Giving Gardens is a 501(c)(3) nonprofit that depends on grants. Grant reporting requires proving student progress against specific outcomes (e.g., social-emotional learning, teamwork, environmental stewardship).
- **Architectural Scope**:
  - **Custom Competency & Outcome Taxonomy**: Operators can define custom domain categories and observable skills beyond traditional state academic standards:
    - *Social-Emotional Learning (SEL)*: Collaborative problem solving, emotional regulation, peer conflict resolution.
    - *Bushcraft & Practical Skills*: Fire safety, knife safety/whittling, shelter building, knot tying.
    - *Regenerative Agriculture*: Soil health assessment, composting, perennial plant identification, seed harvesting.
  - **Rapid Teacher Observation Tagging**: Teachers/guides in the field (mobile tablet or phone) can tap student names and record milestone observations (`Emerging`, `Developing`, `Mastered`) with optional photo/text evidence.
  - **Grant Progress Reporting Engine**: One-click aggregate reporting for Rachel’s grant reports:
    - Filter by program, cohort, date range, or demographic segment.
    - Generates quantitative summaries (e.g., *"78% of enrolled students demonstrated mastery in Outdoor Risk Assessment and SEL Conflict Resolution during Fall 2026"*).
- **Acceptance Criteria**:
  1. Operator can create and configure custom non-academic skill categories and competencies.
  2. Teachers can log observation ratings for students in under 15 seconds.
  3. Operator can generate an aggregate Grant Outcome Report showing mastery percentages across date ranges and cohorts.

---

### Feature 5: Multi-Role Staff Timecards & Differential Pay Rates
- **Transcript Context [00:32:42–00:33:40, 00:40:59–00:42:00]**: Rachel has staff who wear multiple hats (e.g., Farm Manager who also teaches one day a week at a different pay rate). In addition, Rachel needs to adjust forgotten clock-ins and log manual hours for off-campus events (e.g. Ball State professional development trip).
- **Architectural Scope**:
  - **Staff Role & Rate Matrix**: An employee profile can have multiple assigned roles with differential hourly rates:
    - Example: *Staff Member A* -> `FARM_MANAGER` ($24.00/hr) and `FOREST_GUIDE` ($19.00/hr).
  - **Role Selection at Clock-In**: When clocking in from mobile or web, staff select their active role/program from a simple dropdown.
  - **Operator Retroactive Overrides**:
    - Operator can edit clock-in/out timestamps with an audit log of who made the change.
    - Operator can create standalone manual timecards for off-campus training, staff meetings, or professional development days.
  - **Program-Level Cost Allocation**: Payroll summary reports can be filtered by Program/Class (e.g., total teacher payroll cost for Preschool in October vs Farm School).
- **Acceptance Criteria**:
  1. Staff with multiple roles selects appropriate role at clock-in; hours calculate at the correct differential rate.
  2. Operator can manually insert or adjust timecards for past dates with notes (e.g., "Ball State PD trip").
  3. Payroll report calculates accurate totals split by program and staff role.

---

### Feature 6: External Audience Newsletters & Bulk CSV Upload (Mailchimp Replacement)
- **Transcript Context [00:12:30–00:13:37]**: Giving Gardens pays $13/month for Mailchimp solely to send email updates to non-student contacts (donors, community members, waitlisted families).
- **Architectural Scope**:
  - **Audience Segmentation in Newsletter Builder**:
    - `ENROLLED_FAMILIES`: Active parents in current programs.
    - `EXTERNAL_COMMUNITY`: Donors, community members, volunteers, alumni.
    - `ALL_CONTACTS`: Unified broadcast.
  - **Bulk Contact CSV Importer**: Operator can import external mailing lists with fields for Name, Email, Tags (`Donor`, `Community`, `Volunteer`), and opt-in status.
  - **Compliance & Unsubscribe**: Automatic CAN-SPAM compliant 1-click unsubscribe footer for external recipients.
- **Acceptance Criteria**:
  1. Operator can upload a CSV of external contacts and assign tags.
  2. When dispatching an AI-designed or manual newsletter, the operator can target external subscribers.
  3. External subscribers receive formatted HTML emails with an instant unsubscribe link.

---

### Feature 7: Role-Based Communication & 1-Click "Call Parent" Native Dialer
- **Transcript Context [00:43:00–00:44:33, 00:56:24–00:58:01]**:
  - In an outdoor 27-acre environment, if a child gets stung, injured, or sick, teachers need immediate access to call parents without navigating deep menus.
  - Parents need private communication channels for billing/sensitive issues rather than broadcasting to all guides.
  - Emergency alerts (weather delays, snow days) must broadcast across multiple channels.
- **Architectural Scope**:
  - **1-Click Call Parent Action**: On mobile and tablet views, every student roster item, attendance card, and emergency profile includes a prominent green phone icon. Tapping this icon immediately initiates `tel:<primary_parent_phone>`, opening the device's native dialer.
  - **Message Privacy Channels**: When initiating a chat, parents can select:
    - `CLASS_GUIDES_AND_ADMIN`: General classroom updates, questions, and daily logistics visible to all assigned guides.
    - `ADMIN_ONLY`: Private thread visible strictly to Rachel and administrative operators (for tuition, billing, medical disclosures, sensitive family matters).
  - **Multi-Channel Emergency Dispatch**: Operator can trigger an urgent broadcast dispatched simultaneously via **SMS (Twilio)**, **Email (SendGrid/Resend)**, and **In-App Portal Banner** (e.g., 2-hour winter weather delay).
- **Acceptance Criteria**:
  1. Tapping the call button on any student profile instantly launches the phone's native dialer with the verified guardian number.
  2. Parents can send messages marked "Admin Only" that are strictly hidden from teacher view.
  3. Emergency announcements deliver via SMS, email, and banner simultaneously.

---

### Feature 8: White-Glove Migration & Staged Dual-System Rollout
- **Transcript Context [00:48:49–00:50:00, 00:58:51–01:00:41]**:
  - Rachel expressed concern about parent resistance and the friction of transitioning platforms.
  - Tamzid committed to personal, white-glove data migration—Rachel simply provides export files, and Doodlepad handles parsing, ingestion, and validation.
- **Staged Implementation Roadmap**:
  - **Phase 1: Verification & Feature Demo (Mid/Late Dec 2026)**:
    - Hold 45-minute follow-up demo on a Mon, Wed, or Fri with Rachel and Jessica.
    - Demonstrate all 7 functional enhancements in a custom Giving Gardens staging sandbox.
  - **Phase 2: Data Ingestion & White-Glove Setup (January 2027)**:
    - Tamzid ingests family rosters, student medical profiles, and staff pay rates from Brightwheel exports.
    - Configure Giving Gardens programs, custom SEL outcomes, and Stripe connect.
  - **Phase 3: Preschool Enrollment Launch (February 2027)**:
    - Public zero-login enrollment link goes live for the 2027–2028 Preschool Cohort.
    - Validate sibling enrollment flow with live parent submissions.
  - **Phase 4: Summer Camp Enrollment Launch (March / April 2027)**:
    - Launch modular 6-7 week Summer Camp registration matrix.
    - Dual systems operate in parallel: current school year stays in Brightwheel; new registrations flow into Doodlepad.
  - **Phase 5: Full Cutover & Brightwheel Sunset (May / June 2027)**:
    - Complete academic school year in Brightwheel; switch all remaining billing and daily operations to Doodlepad.
    - Initiate monthly subscription at locked $49.95/month.

---

## 4. Technical Architecture & Database Schema Additions

To support Giving Gardens without destabilizing existing micro-school operations, the following modular extensions are architected in Supabase/PostgreSQL:

```mermaid
erDiagram
    ORGANIZATIONS ||--o{ PROGRAMS : offers
    PROGRAMS ||--o{ CLASSES : contains
    PROGRAMS ||--o{ WORKSHOPS : conducts
    CLASSES ||--o{ SESSIONS : schedules
    ORGANIZATIONS ||--o{ CUSTOM_COMPETENCIES : defines
    CUSTOM_COMPETENCIES ||--o{ STUDENT_OBSERVATIONS : measures
    STUDENTS ||--o{ STUDENT_OBSERVATIONS : receives
    ORGANIZATIONS ||--o{ EXTERNAL_CONTACTS : maintains
    STAFF_PROFILES ||--o{ STAFF_ROLES : holds
    STAFF_ROLES ||--o{ TIMECARDS : logs
    STUDENTS ||--o{ SIBLING_RELATIONSHIPS : connects

    PROGRAMS {
        uuid id PK
        string name
        enum program_type "PRE_SCHOOL, FARM_AND_FOREST, SUMMER_CAMP, ADULT_WORKSHOP"
        jsonb schedule_metadata
        decimal default_rate
    }

    CUSTOM_COMPETENCIES {
        uuid id PK
        uuid org_id FK
        string domain "SEL, BUSHCRAFT, AGROECOLOGY"
        string code
        string title
        text description
    }

    STUDENT_OBSERVATIONS {
        uuid id PK
        uuid student_id FK
        uuid competency_id FK
        uuid guide_id FK
        enum rating "EMERGING, DEVELOPING, MASTERED"
        text notes
        string photo_url
        timestamp observed_at
    }

    STAFF_ROLES {
        uuid id PK
        uuid staff_id FK
        uuid program_id FK
        string role_title
        decimal hourly_rate
    }

    TIMECARDS {
        uuid id PK
        uuid staff_id FK
        uuid role_id FK
        timestamp clock_in
        timestamp clock_out
        decimal total_hours
        boolean is_manual_override
        text override_reason
    }

    WORKSHOPS {
        uuid id PK
        string title
        timestamp event_date
        decimal price
        int capacity
        int seats_remaining
    }
```

---

## 5. Scrum Master Backlog & Sprint Execution Plan

The development roadmap is organized into 3 focused sprints leading up to the December demo and January data migration:

```mermaid
gantt
    title Giving Gardens Delivery Roadmap
    dateFormat  YYYY-MM-DD
    section Sprint 1: Enrollment & Public Workflows
    Frictionless Zero-Login Enrollment Form      :done, s1_1, 2026-12-14, 2d
    Multi-Child / Sibling Submission Engine      :active, s1_2, 2026-12-14, 3d
    Adult Workshop Registration & Card Checkout  :s1_3, after s1_2, 3d
    section Sprint 2: Outdoor Safety & Operations
    1-Click Emergency Call Parent Dialer         :s2_1, 2026-12-16, 2d
    Admin-Only vs Class Message Routing          :s2_2, 2026-12-17, 2d
    Multi-Role Staff Clock-in & Timecards        :s2_3, 2026-12-18, 3d
    section Sprint 3: Grant Engine & Mailchimp Consolidation
    Custom Non-Academic Skill Taxonomy           :s3_1, 2026-12-19, 2d
    Grant Outcome Aggregate Reporting Generator  :s3_2, 2026-12-20, 2d
    External Subscriber Newsletter & Bulk CSV    :s3_3, 2026-12-21, 2d
    section Demo & Verification
    Staging Sandbox QA & Demo Walkthrough        :crit, 2026-12-22, 2d
```

### Sprint Ticket Breakdown (Ready for Codex / Claude Worker Delegation)

#### Ticket GG-101: Zero-Login Public Enrollment Form & Sibling Routing
- **Component**: `apps/web/src/app/enroll/[slug]/page.tsx` & `apps/web/src/components/enrollment/PublicEnrollmentWizard.tsx`
- **Objective**: Allow prospective families to complete applications without prior account creation; detect existing parent emails to link multiple children under one family account while preserving separate per-child liability waivers.
- **Verification**: `pnpm --filter @doodlepad/web exec tsc --noEmit` + submission integration test.

#### Ticket GG-102: Adult Workshops Registration & Stripe Checkout
- **Component**: `apps/web/src/app/workshops/[slug]/page.tsx` & `apps/web/src/app/api/workshops/checkout/route.ts`
- **Objective**: Public registration portal for adult community workshops with seat capacity tracking and direct Stripe card checkout; unified reporting under Operator Finance.
- **Verification**: End-to-end checkout flow with test card.

#### Ticket GG-103: 1-Click Native Phone Dialer Action on Student Cards
- **Component**: `apps/web/src/components/students/StudentCard.tsx` & `apps/web/src/components/attendance/AttendanceRosterRow.tsx`
- **Objective**: Prominent phone icon button that triggers `tel:<parent_phone>` native call intent across mobile, tablet, and desktop views.
- **Verification**: UI rendering test and `href` protocol validation.

#### Ticket GG-104: Private Message Routing (Admin-Only vs Class Guides)
- **Component**: `apps/web/src/components/communications/NewMessageModal.tsx` & Supabase RLS policies on `messages` table.
- **Objective**: Provide parents a radio selector between "Class Guides + Admin" and "Admin Only". Admin-only messages restrict visibility exclusively to operators.
- **Verification**: RLS policy test asserting guides cannot query admin-only threads.

#### Ticket GG-105: Multi-Role Staff Timecard & Program Payroll Allocation
- **Component**: `apps/web/src/components/staff/ClockInModal.tsx` & `apps/web/src/components/staff/TimecardReviewTable.tsx`
- **Objective**: Support multiple roles and rates per staff member; prompt role selection during clock-in; enable operator retroactive edits and program-filtered payroll reports.
- **Verification**: Timecard calculation tests with differential rates.

#### Ticket GG-106: Custom Competencies & Grant Reporting Aggregator
- **Component**: `apps/web/src/components/curriculum/CustomCompetencyBuilder.tsx` & `apps/web/src/components/reports/GrantReportGenerator.tsx`
- **Objective**: Allow operators to define non-academic SEL and bushcraft taxonomies; provide guides quick milestone logging; generate percentage-based outcome reports for 501(c)(3) grant documentation.
- **Verification**: Report generation calculation accuracy on mock cohort data.

#### Ticket GG-107: External Contact CSV Import & Audience Segmentation for Newsletters
- **Component**: `apps/web/src/components/newsletters/AudienceSelector.tsx` & `apps/web/src/app/api/contacts/import/route.ts`
- **Objective**: Allow CSV upload of external community/donor emails; support newsletter targeting to internal families, external subscribers, or all.
- **Verification**: CSV parser test and audience filtering unit test.

---

## 6. Demo Scheduling & Stakeholder Communication Plan

### Target Demo Window
- **Recommended Dates**: Monday Dec 21, Wednesday Dec 23, or Monday Dec 28, 2026.
- **Participants**: Tamzid Azad (Doodlepad), Rachel Alexander (Director), Jessica (Educational Director).
- **Format**: 45-minute live screen-share walkthrough focusing strictly on the 8 Giving Gardens workflows:
  1. Testing a zero-login public enrollment form and submitting two consecutive sibling applications.
  2. Registering for an adult sourdough workshop with mock card payment.
  3. Demonstrating mobile 1-click "Call Parent" button from the student roster.
  4. Logging a quick SEL observation as Jessica and generating Rachel’s grant outcome report.
  5. Showing staff clock-in role selection and the program-filtered payroll breakdown.
  6. Dispatching a newsletter to external donors via bulk CSV list.
  7. Confirming white-glove data ingestion for January setup.

---
*Prepared by Tamzid Azad & the Doodlepad Microschool Engineering Team.*
