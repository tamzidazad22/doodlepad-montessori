# Giving Gardens of Indiana: Product Roadmap & Sprint Backlog

**Document Reference**: Giving Gardens Delivery & Roadmap Specification  
**Customer Profile**: Giving Gardens of Indiana (501(c)(3) Nature & Forest Microschool)  
**Campus**: 27-Acre Nature Campus, Indiana  
**Stakeholders**:
- Rachel Alexander (Founder & Executive Director)
- Jessica (Educational Director & Lead Guide)
- Tamzid Azad (Founder & Lead Architect, Doodlepad Microschools)

**Key Milestones**:
- **Monday, December 28, 2026 @ 11:00 AM EST**: Checkpoint Verification Demo
- **January 2027**: White-Glove Data Ingestion & Sandbox Setup
- **February 2027**: **Priority 1 Launch** — Wild Willow Pre-K Open Enrollment
- **March / April 2027**: **Priority 2 Launch** — Summer Camp Rolling Registration
- **May / June 2027**: Full Brightwheel Sunset at Academic Year Conclusion

---

## 1. Active Sprint Backlog (Target Demo: Dec 28, 2026)

| Ticket | Module | Title | Scope & Acceptance Criteria |
| :--- | :--- | :--- | :--- |
| **GG-101** | Programs | **Wild Willow Pre-K Baseline** | Configure Wild Willow Pre-K with exact operating hours (M/W/F 9:00 AM – 12:00 PM, 9 hrs/wk), age span (3–6), and 37-week academic calendar. |
| **GG-102** | Admissions | **1-Week Deposit Application Flow** | Upfront 1-week tuition deposit ($127 for Pre-K) charged at registration checkout and recorded as credited against total term balance. |
| **GG-103** | Tuition / Billing | **Recurring Weekly Invoicing Engine** | Automated weekly billing schedule supporting N weeks minus 1 prepaid deposit week (37 weeks − 1 deposit = 36 weekly invoices at $127/wk). |
| **GG-104** | Tuition / Billing | **Sibling Discount Rules & Consolidated Checkout** | Configurable tiered discounts: Child 1 (0%), Child 2 (10%), Child 3+ (15%). Consolidated family checkout across programs on a single weekly statement. |
| **GG-105** | Staff / Timeclock | **Non-Instructional Clock-In Buckets** | Support staff clock-ins for non-class roles (`Admin`, `Farm`, `Media`, `Substitutes`, `Professional Development`) without requiring roster permission churn. |

---

## 2. The 8 Core Success Criteria & Feature Items

### Feature 1: Multi-Program Architecture & Independent Cohort Logic
- Supports 5 program types:
  1. `PRE_SCHOOL`: Wild Willow Pre-K (Ages 3–6, 9 hrs/wk, 37 weeks).
  2. `FARM_AND_FOREST`: Semester cohorts (Tuesdays / Thursdays, Ages 6–12, 5 hrs/day).
  3. `SUMMER_CAMP`: Modular 6–7 week summer day camps.
  4. `ADULT_WORKSHOP`: Monthly community workshops (Sourdough, Broth, Food Forest).
  5. `COMMUNITY_PARTNER`: Visiting alternative school weekly cohort.
- Isolated rosters, tuition rates, and attendance logs rolling into the master operator view.

### Feature 2: Frictionless Public Enrollment & Multi-Child / Sibling Flow
- Zero-login public application links (no forced Brightwheel account creation).
- Seamless sibling re-enrollment using existing parent email without form lockups.
- Independent signed liability waivers, emergency contacts, and medical profiles per child.

### Feature 3: Adult Workshops & Public Card Checkout
- Dedicated public registration pages for adult classes with seat capacity limits.
- Integrated Stripe card checkout, retiring Google Forms + Sheets + PayPal Giving Fund.
- Workshop income cleanly categorized under `ADULT_WORKSHOPS` in the financial ledger.

### Feature 4: Grant Outcome Tracking & Custom SEL / Nature Taxonomies
- Custom domain taxonomies for 501(c)(3) reporting: Social-Emotional Learning (SEL), Bushcraft, and Regenerative Agriculture.
- Rapid field observation tagging for guides (`Emerging`, `Developing`, `Mastered`).
- 1-click quantitative outcome reports showing cohort mastery percentages for grantors.

### Feature 5: Multi-Role Staff Timecards & Differential Pay Rates
- Staff profiles support multiple roles with distinct hourly pay rates (e.g., Farm Manager at $24/hr vs Forest Guide at $19/hr).
- Simple role selection at clock-in.
- Operator retroactive timestamp overrides and program-filtered payroll reports.

### Feature 6: External Audience Newsletters & Outreach (Mailchimp Replacement)
- Dedicated broadcast campaigns and audience segmentation (`Enrolled Families`, `Waitlist`, `Donors & Sponsors`, `Community`).
- Custom audience groups and bulk CSV imports.
- CAN-SPAM compliant 1-click unsubscribe links *(Shipped in `Newsletters & Outreach`)*.

### Feature 7: Outdoor Safety & Role-Based Communication
- 1-click native phone dialer (`tel:<phone>`) on all mobile student rosters and emergency cards.
- Message routing options: "Class Guides + Admin" vs "Admin Only" (private for billing and medical disclosures).
- Multi-channel emergency broadcast alerts (SMS, email, in-app banner).

### Feature 8: White-Glove Migration & Staged Sunset
- Phased dual-system operation:
  - **Dec 28, 2026**: Verification checkpoint demo.
  - **January 2027**: Roster, medical, and staff data ingestion from Brightwheel exports.
  - **February 2027**: Public enrollment go-live for 2027–2028 Preschool.
  - **March / April 2027**: Summer Camp enrollment launch.
  - **May / June 2027**: Final Brightwheel shutdown; full Doodlepad cutover at locked $49.95/month.

---

## 3. Explicitly Out of Scope
- Standard academic gradebooks, state standards tracking, and formal curriculum milestones. Giving Gardens operates a self-directed, place-based nature model and strictly requires enrollment, automated billing, attendance, staff timesheets, and communications.
