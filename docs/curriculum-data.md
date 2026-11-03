# Curriculum data

Operators choose **Use Doodlepad curriculum** or **Choose subjects and topics** on Curriculum (also embedded in onboarding). Select a jurisdiction and reference level, choose subjects, then bulk-select topics. Selection works across all subjects, one whole subject, or search matches. Save another level later for a mixed-age school. A plan holds up to 60 topics and one import up to 30 subjects.

School copies are editable and independent of the source. Plans contain topic goals and references; Activities contains copied lesson text, editable instructions and uploads. Assign a plan to a class, schedule its activities, then deliver them through the existing Teacher/Student workflow. Parents receive explicitly published updates. Source private media, full interactive lesson engines and answer keys are not transferred to students. Topics without prepared lesson text receive an explicit editable outline.

Custom subjects can use library topics with school-specific names, bulk-entered topics, or AI-generated drafts. AI previews do not save curriculum until reviewed and accepted. Requests are limited to 20 per school per database day, with a bounded timeout and output validation. `CURRICULUM_AI_MODEL` can override the verified default `gemini-3.5-flash`; `GEMINI_API_KEY` is required.

## Connection

`CURRICULUM_DATABASE_URL` is server-only. Use the dedicated `microschool_curriculum_reader` PostgreSQL login with SELECT on the explicitly granted educational columns in `curriculum_jurisdictions`, `curriculum_subjects`, `curriculum_grade_entries`, and `block_content`. The account defaults to read-only transactions, an 8-second statement timeout and five connections; each application instance pools at most one connection. No family, child, account, authentication or progress tables are accessible. Do not substitute the source administrator URL.

Only completed jurisdictions and non-failed subjects appear. Ready/text-ready lessons match the exact grade entry first, otherwise a matching title, subject and grade within the source country-sharing group; each UK jurisdiction remains separate. There is no cross-country fallback and no automatic content generation on import. Source IDs, original block indices, lesson IDs and copy time are stored in private provenance. Atomic imports are keyed by source selection and school; retries do not overwrite edited copies.

Source audit on October 8, 2026: 64,571 blocks (US 39,250; Canada 12,305; Australia 7,995; UK 5,021), across 76 completed jurisdictions. The 16,779 ready content records are distinct from curriculum block definitions.
