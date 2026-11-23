# Doodlepad for Everroot Academy

**The Calm Operating System for Hybrid, Inquiry-Driven Microschools**

Tailored for Katelynn Stone & Everroot Academy.

**Speaker notes**

Welcome Katelynn. We know that after 18 years in K-12 leadership, curriculum consulting, and running Everroot Academy, your vision is crystal clear: provide neurodivergent learners with a deeply responsive, inquiry-driven environment where critical thinking thrives and skill gaps are supported without stigma. But right now, you are running an entire hybrid institution across six disconnected tools and a fragile 20-tab spreadsheet. Today, we're showing you how Doodlepad unifies Everroot's synchronous instruction, tactile projects, mastery tracking, and parent billing into one calm, purpose-built operating system.

**Key takeaway**

Doodlepad replaces fragmented SaaS duct tape with a calm, all-in-one microschool OS built for neurodivergent and multi-age learning.

---

## 2. One Hybrid Microschool. 6 Disconnected Tools.

| Fragmented Workflow | Current Tool Stack | Everroot Operational Friction |
| --- | --- | --- |
| Synchronous Instruction | Google Classroom + Google Meet | Disconnected from gradebook; hidden from guardians; zero built-in tactile scaffolding |
| Pod Directory & Network | Newton by Kaipod | Isolated directory; doesn't manage live inquiry, daily observations, or skill bands |
| Collaborative Visuals | Whiteboard.chat | Buggy synchronization; lost student annotations; no persistent archive to student portfolios |
| Invoicing & Payroll | Stripe, Wave, Gusto | Invoices can't be sorted by family/date; voided drafts clutter feed; character limits hide tuition math |
| Mastery & Reassessments | 20-Tab Google Spreadsheet | Manual 0–4 ratings, pasted screenshot links, manual reassessment tracking, parent communication gap |

**Speaker notes**

Katelynn, every single week you lose 12 to 15 hours copying student data, pasting screenshot links into your spreadsheet, and manually reconciling tuition adjustments. When a student completes an inquiry artifact on Tuesday, you have to photograph it, upload it, update your spreadsheet, and write a separate email to their family because Google Classroom refuses to show custom rubrics to guardians. When an invoice needs an active-duty military or sibling adjustment, Stripe limits your ability to explain the math. Every handoff between these six tools introduces human error and administrative exhaustion.

**Key takeaway**

Consolidating Everroot’s six fragmented tools eliminates 12+ hours of weekly administrative overhead and prevents data loss.

---

## 3. Purpose-Built for Neurodivergent & Multi-Age Studios

- **Multi-Age Studio Architecture:** Seamlessly manage Grades 3–5 (Inquiry Pod A, 4 learners) and Grades 6–8 (Inquiry Pod B, 5 learners) without arbitrary grade barriers.
- **Decoupled Skill Bands:** Deliver targeted Grades 1–2 foundational literacy and phonics tutoring while engaging the same student in Grade 6–8 analytical debates—completely free of grade-level stigma.
- **Weekly Guiding Inquiry Themes:** Structure multi-disciplinary units ('How Energy Shapes Power', Holocaust studies) that integrate project blocks, Socratic seminars, and tactile materials.
- **Friday Community Fieldwork Engine:** Organize, track, and log student investigations across Everroot’s 15 local partner organizations with offsite check-ins and field documentation.

**Speaker notes**

Many of your students arrive with spiky learning profiles: exceptional critical thinking paired with foundational reading challenges, ADHD, or dyslexia. Traditional systems force you to label a child by their chronological grade, which either locks them out of rigorous inquiry or humiliates them with babyish remedial materials. In Doodlepad, studios are multi-age by design. You can assign a student to the Grade 6–8 Humanities studio for guiding inquiry while placing them in a specialized literacy band for phonics and decoding. The student experiences dignity, and you track both trajectories seamlessly.

**Key takeaway**

Doodlepad decouples skill progression from chronological grade levels, giving neurodivergent learners individualized pacing without stigma.

---

## 4. Goodbye 20-Tab Spreadsheet: Built-In 0–4 Mastery Gradebook

- **Native 0–4 Mastery Rubric (`src/lib/mastery-progress.ts`):** Standardize competency ratings (0 = No Evidence, 1 = Emerging, 2 = Developing, 3 = Proficient, 4 = Exemplary) across all academic and social-emotional targets.
- **Multi-Attempt Growth Trajectories:** Track learning progress chronologically through 'Initial Submission' → 'Attempt 2' → 'Re-assessed Mastery' without penalizing early mistakes or averaging away growth.
- **Multimodal Artifact Gallery:** Attach high-resolution photos of tactile student projects, handwritten drafts, and manipulatives directly to specific skill targets.
- **Calm Parent Visibility:** Guardians log into a dedicated portal that transparently displays their child’s mastery progress, teacher notes, and attached artifacts in real time.

**Speaker notes**

You spent months building and debugging a 20-tab spreadsheet because Google Classroom’s gradebook couldn't handle non-traditional 0–4 standards-based mastery. But spreadsheets don't support photo uploads, they break when formulas are overwritten, and sharing tabs with parents risks student privacy. Doodlepad’s mastery engine was built specifically for this. When an Everroot student demonstrates mastery during their second attempt on a Friday inquiry project, you simply log the observation, snap or attach the artifact, and record the rating. The guardian immediately sees real evidence of growth, not just a confusing letter grade.

**Key takeaway**

Replace fragile spreadsheets with an automated 0–4 mastery system that celebrates reassessment and displays visual evidence directly to parents.

---

## 5. Whiteboard Studio: Real-Time Visual Learning & Grid Oversight

- **1-Click Template Distribution (`WhiteboardClient.tsx`):** Instantly push number lines, coordinate grids, sentence frames, and graphic organizers to all student boards simultaneously.
- **Live Mini-Board Instructor Grid:** Monitor all 4 or 5 student boards in real time on a single screen without lag, browser crashes, or desynchronized strokes.
- **Student Visual Scaffolding:** Empower functionally non-reading and visual learners with high-contrast pens, shapes, audio notes, and color-coded scaffolding tools.
- **1-Click Snapshot to Mastery:** Export active student whiteboard work directly into the student’s mastery evidence file with one click—no screenshots or file management required.

**Speaker notes**

During Tuesday and Thursday synchronous online sessions, visual and non-reading learners need immediate tactile and visual cues. Right now, Whiteboard.chat is laggy, frequently drops student connections, and makes you juggle multiple browser tabs. Doodlepad’s Whiteboard Studio is built directly into the operating system. With one click, you can push a sentence frame or a historical timeline template to every student. Your instructor grid view displays every student's work live side-by-side. When a learner has a breakthrough, you click 'Save Snapshot to Evidence' and it attaches immediately to their mastery rubric.

**Key takeaway**

Doodlepad’s Whiteboard Studio combines real-time multi-student grid oversight, structured template pushing, and instant gradebook archival.

---

## 6. Calm, Transparent Tuition & Invoicing

- **Transparent Fee Recipe Engine:** Automatically calculate and clearly itemize base tuition, active-duty military discounts, multi-child sibling discounts, and tactile supply kit fees.
- **Proration & Clear Notes:** Add unlimited contextual notes explaining mid-term entry proration, Friday partner site fees, and custom family financial plans without character limits.
- **Family & Date Sorting (`sortInvoices`):** Instantly search, filter, and organize tuition invoices by family name, student, or billing period in one click.
- **Clean Stream Toggle (`BILLING_FILTERS`):** Filter out voided drafts and historical refunds with a single toggle, keeping your financial overview pristine and audit-ready.

**Speaker notes**

In Stripe and Wave, managing tuition for 9 families with individualized financial arrangements is surprisingly painful. You cannot cleanly sort your receivables by family, voided invoices clutter your ledger forever, and character limits force you to send awkward follow-up emails explaining tuition calculations. Doodlepad’s billing engine gives you full itemized transparency. You configure the formula once—such as base tuition minus a 10% active-duty military discount plus a $150 tactile materials fee—and the invoice generates a clean, professional breakdown that parents trust.

**Key takeaway**

Eliminate billing confusion and administrative headaches with customizable fee recipes, family sorting, and clean ledger filtering.

---

## 7. Live Everroot Migration & Studio Setup

```
[ Step 01 ] Roster & Skill Bands Import
Import Everroot's 9 founding learners into Inquiry Pod A (Grades 3–5) and Inquiry Pod B (Grades 6–8) with custom literacy support bands.

[ Step 02 ] Whiteboard & Inquiry Unit Activation
Load the upcoming guiding inquiry theme ('How Energy Shapes Power') with pre-built graphic organizers and interactive coordinate grids.

[ Step 03 ] Tuition Recipe & Family Portal Onboarding
Set up custom tuition recipes (military/sibling discounts, tactile supply fees) and invite Katelynn's families to their private portal.
```

**Speaker notes**

We don't believe in months-long enterprise onboarding. During our 30-minute kickoff, we will set up Everroot Academy live. We will import your 9 students, configure your multi-age studios, load your decoupled phonics bands, and set up your weekly inquiry units. Then we’ll map your tuition formulas and generate invitation links for your families. By Friday's community project day, your entire studio can be running on Doodlepad without interrupting a single class.

**Key takeaway**

Everroot Academy can be fully operational on Doodlepad in less than one afternoon, with zero technical friction.

---

## 8. Everroot Academy Pilot Blueprint

- **Dedicated 4-Week Studio Pilot:** Run both hybrid inquiry pods (Tue–Thu online sessions and Friday community expeditions) on Doodlepad with white-glove founder support.
- **Target: Reclaim 12+ Hours/Week:** Eliminate double-entry across Google Classroom, spreadsheets, Whiteboard.chat, and Stripe.
- **Zero-Risk Guarantee:** Direct line to Doodlepad’s engineering and product team for custom rubric adjustments or template additions.
- **Kickoff Decision:** Select a start date, import your 9 learners, and experience the calm microschool operating system.

**Speaker notes**

Katelynn, your mission at Everroot Academy is too important to be weighed down by administrative software friction. You should be spending your energy mentoring students, designing transformative inquiry projects, and building partnerships with your 15 local organizations. We invite you to pilot Doodlepad with Everroot Academy for 4 weeks. We will measure the hours saved, verify that parent satisfaction increases, and ensure you never have to open that 20-tab spreadsheet again. When can we schedule your kickoff?

**Key takeaway**

A 4-week pilot will prove that Doodlepad saves 12+ hours every week while delivering a calmer, richer experience for Everroot’s families.
