#!/usr/bin/env python3
"""Generate the Sage Montessori alignment deck as PPTX and standalone HTML."""

from __future__ import annotations

import html
from pathlib import Path

from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import MSO_ANCHOR, PP_ALIGN
from pptx.util import Inches, Pt


ROOT = Path(__file__).resolve().parent
PPTX_OUT = ROOT / "Doodlepad_Sage_Montessori_Comprehensive_Alignment.pptx"
HTML_OUT = ROOT / "Doodlepad_Sage_Montessori_Comprehensive_Alignment.html"

SLIDE_W = 12_192_000
SLIDE_H = 6_858_000
FONT = "Plus Jakarta Sans"

NAVY = "1E293B"
SLATE = "64748B"
MUTED = "94A3B8"
LINE = "E2E8F0"
BG = "F8FAFC"
WHITE = "FFFFFF"
EMERALD = "10B981"
EMERALD_DARK = "0E9E72"
EMERALD_TINT = "E8F8F2"
BLUE = "3B82F6"
BLUE_TINT = "EFF6FF"
VIOLET = "8B5CF6"
VIOLET_TINT = "F5F3FF"
AMBER = "F59E0B"
AMBER_TINT = "FFFBEB"


SLIDES = [
    {
        "kind": "title",
        "title": "Doodlepad x Sage Montessori:\nComprehensive Feedback & Shipped Roadmap",
        "subtitle": "A detailed account of every observation, requirement, and critique from Ed Stanford (Nov 19 - Nov 26, 2026) mapped to working production software.",
        "meta": [
            ("School", "Sage Montessori School · Hyannis, MA"),
            ("Lead Guide", "Ed Stanford"),
            ("Presenters", "Tamzid Azad & Abrar Mahmud Hasan"),
        ],
        "notes": "Open with the Nov 19 demo and the Nov 26 implementation review. Explain that green means implemented and tested in the repository, while blue or violet indicates a next step. Avoid saying every item is deployed until production activation has been verified.",
    },
    {
        "kind": "table",
        "title": "Onboarding, Setup & Platform Terminology",
        "kicker": "01 · SETUP CLARITY",
        "rows": [
            {
                "topic": "School type definitions",
                "feedback": "The setup flow did not explain what choosing Microschool, Hybrid, Childcare, Elementary, or Custom would change.",
                "shipped": "Each type now explains its starting feature set and notes that features remain editable later.",
                "next": "Add a before/after feature preview before the school confirms its type.",
                "next_tone": "blue",
            },
            {
                "topic": "Operator jargon",
                "feedback": "“Operator” did not match how founders and guides describe their roles.",
                "shipped": "Setup copy now uses “school owner,” “admin,” and “teacher,” with clearer visibility boundaries.",
                "next": "Complete a product-wide terminology audit; some internal/admin surfaces still use “operator.”",
                "next_tone": "blue",
            },
            {
                "topic": "Class setup / “Step 0”",
                "feedback": "Users needed to understand that class count comes before creating and configuring each class.",
                "shipped": "The flow now says: set the number, create each class, then choose same-age or mixed-age.",
                "next": "Show progress such as “2 of 3 classes created” and add a first-class walkthrough.",
                "next_tone": "violet",
            },
            {
                "topic": "US English",
                "feedback": "Sage expects “Enrollment,” not “Enrolment,” in user-facing copy.",
                "shipped": "Customer-facing labels now use Enrollment; routes, database fields, and internal identifiers remain unchanged.",
                "next": "Add copy checks to prevent regional spelling regressions.",
                "next_tone": "blue",
            },
        ],
        "notes": "Evidence: commits 94ac054, 8d8605f, and the onboarding/class setup implementation. Clarify that internal routes and schema still use enrolment by design. The terminology audit remains open because some administrative surfaces still use operator.",
    },
    {
        "kind": "table",
        "title": "Direct Messaging & Gmail/Slack Parity",
        "kicker": "02 · COMMUNICATION",
        "rows": [
            {
                "topic": "Communication was difficult to scan",
                "feedback": "Messages, announcements, and newsletters needed distinct destinations.",
                "shipped": "A dedicated Communication group now separates Messages, Announcements, and Newsletters.",
                "next": "Add universal search, unread counts, and configurable notification preferences.",
                "next_tone": "blue",
            },
            {
                "topic": "Community welcome ≠ private paperwork",
                "feedback": "Public announcements should not expose onboarding or family-specific tasks.",
                "shipped": "Welcome announcements are community-only; paperwork and private steps remain in direct/form workflows.",
                "next": "Add an audience/privacy preview before publishing.",
                "next_tone": "violet",
            },
            {
                "topic": "Repeated outreach",
                "feedback": "Guides need reusable wording for common family communications.",
                "shipped": "Save and reuse message and announcement templates, including starter templates and placeholders.*",
                "next": "Shared template folders, version history, and school-approved templates.",
                "next_tone": "blue",
            },
            {
                "topic": "Gmail/Slack parity",
                "feedback": "Rich formatting, links, attachments, emoji, and modern message bubbles were expected.",
                "shipped": "Bold, italic, underline, indentation, hyperlinks, PDF/MP3/MP4/image attachments, emoji picker, and rich bubbles.",
                "next": "Thread search, reactions, read receipts, and attachment retention controls.",
                "next_tone": "violet",
            },
        ],
        "caveat": "* Activation check: verify the message-template migration is applied in production before presenting templates as live.",
        "notes": "Evidence: commits bb1caa6, 89d92f1, e89028d, dba9399, 3f65a99, and f63ef0b. Keep the distinction between code-complete and production-active visible. Do not imply that community announcements can contain private family paperwork.",
    },
    {
        "kind": "table",
        "title": "Newsletters & Montessori Pedagogical Adaptations",
        "kicker": "03 · FAMILY STORYTELLING",
        "rows": [
            {
                "topic": "“Weekly Theme” is not universal",
                "feedback": "Sage may organize communication around Cooking, Practical Life, or Field Trips.",
                "shipped": "Schools can hide the Weekly Theme section or give it a custom heading.",
                "next": "Support multiple reusable named sections—not only one renamed theme section.",
                "next_tone": "violet",
            },
            {
                "topic": "“Skills Recorded” may not fit Sage",
                "feedback": "The skills section should not be forced into the school’s family voice.",
                "shipped": "The skills section can be disabled per school without leaving empty-state copy.",
                "next": "Add per-newsletter overrides and saved Montessori layouts.",
                "next_tone": "blue",
            },
            {
                "topic": "Deliberate delivery timing",
                "feedback": "Newsletters need scheduling that respects the school’s local time.",
                "shipped": "Schedule, reschedule, cancel, or send now using the school’s time zone, with delivery-state handling.*",
                "next": "Delivery history, recipient preview, bounce reporting, and approval workflow.",
                "next_tone": "blue",
            },
            {
                "topic": "Speak ideas instead of typing",
                "feedback": "Guides wanted voice dictation into the assistant.",
                "shipped": "Continuous voice dictation now resumes through natural pauses and preserves the transcript.",
                "next": "Browser-independent transcription, language selection, and direct dictation inside newsletter sections.",
                "next_tone": "violet",
            },
        ],
        "caveat": "* Activation check: confirm the schedule migration and production job runner are active. Dictation depends on browser support and microphone permission.",
        "notes": "Evidence: commits dc61118, 6019700, 7f35902, ae8d486, and 74ce825. The custom label applies to one theme section; it does not yet create several independent Montessori modules. Voice dictation uses the browser Web Speech API.",
    },
    {
        "kind": "table",
        "title": "Family Profiles, Custody & Admissions",
        "kicker": "04 · FAMILY DATA",
        "rows": [
            {
                "topic": "Modern households are complex",
                "feedback": "Divorced, remarried, and multi-guardian families cannot be represented as one generic parent.",
                "shipped": "Secondary guardian identity, relationship, contact details, and split-payment notes are stored and surfaced.",
                "status": "PARTIAL",
                "next": "Model multiple households, custody schedules, legal restrictions, and more than two guardians.",
                "next_tone": "violet",
            },
            {
                "topic": "Pickup authority ≠ private access",
                "feedback": "Ed requested separation between pickup authority and billing/medical access, with three permission tiers.",
                "shipped": "Guardians, emergency contacts, and authorized pickup people are stored as distinct record types.",
                "status": "PARTIAL",
                "next": "Implement full, limited billing/medical, and pickup-only access after Ed confirms exact tier semantics.",
                "next_tone": "violet",
            },
            {
                "topic": "Account-free first contact",
                "feedback": "Prospective families should not create an account just to express interest.",
                "shipped": "Public, account-free EOI forms feed directly into the admissions pipeline.",
                "next": "Configurable lead stages, reminders, source tracking, and conversion reporting.",
                "next_tone": "blue",
            },
            {
                "topic": "Enter information once",
                "feedback": "Approved intake should populate records and future forms.",
                "shipped": "Approval creates or links family and student records; the Central Student Record pre-fills recognized fields in later forms.",
                "next": "Show exactly which fields will be created, merged, or overwritten before approval.",
                "next_tone": "blue",
            },
        ],
        "caveat": "Boundary: secondary-guardian records exist; a complete custody and guardian-specific permission model does not.",
        "notes": "Evidence: secondary guardian migration and family/enrollment code; account-free EOI routes and tests; Central Student Record and prefill tests. Say partial for custody and permissions. The existing platform role system is not the requested guardian-specific three-tier model.",
    },
    {
        "kind": "table",
        "title": "Compliance, Attendance & Studio Operations",
        "kicker": "05 · DAILY OPERATIONS",
        "rows": [
            {
                "topic": "MA EEC/DESE paperwork",
                "feedback": "Compliance records must be printable and inspection-ready.",
                "shipped": "Age-routed EEC/DESE packets, emergency cards, guardian/pickup lists, medical alerts, and print views derive from one student record.*",
                "next": "Match Sage’s exact binder order and obtain external review of every field and citation.",
                "next_tone": "violet",
            },
            {
                "topic": "$300 holding deposit + offline payments",
                "feedback": "Sage needs auditable deposits, cash/check recording, and receipts.",
                "shipped": "Holding deposits, family credits, cash/check/offline payment recording, coverage periods, and receipts are implemented.",
                "next": "Add approval thresholds and reconciliation exports tailored to Sage bookkeeping.",
                "next_tone": "blue",
            },
            {
                "topic": "Microschool attendance rhythms",
                "feedback": "Academic studios should not be forced into a rigid daycare-kiosk workflow.",
                "shipped": "Academic models use calm arrival/departure roster actions; fast kiosk and batch check-in are reserved for care models.",
                "next": "Configure attendance rhythm by studio, weekday, and program block.",
                "next_tone": "violet",
            },
            {
                "topic": "Parent education",
                "feedback": "Family learning should live alongside school operations.",
                "shipped": "Parent Education supports courses, modules, articles/videos, quizzes, and progress tracking.",
                "next": "Import Sage-authored orientation content and define completion expectations.",
                "next_tone": "blue",
            },
            {
                "topic": "Calm visual system",
                "feedback": "The interface should feel grey, spacious, restrained, and free of decorative sparkle.",
                "shipped": "Slate neutrals, whitespace, simplified controls, restrained accents, and automated no-sparkle coverage are in place.",
                "next": "Run a joint Sage design QA on high-frequency mobile and tablet workflows.",
                "next_tone": "blue",
            },
        ],
        "caveat": "* Legal caveat: these are application-generated packet templates, not certification of regulatory compliance.",
        "notes": "Evidence: licensing-report and emergency-sheet implementation/tests, Sage billing and receipt tests, attendance archetype logic, Parent Education course tests, and no-sparkles coverage. Do not call the packet legally compliant until Sage or counsel validates it. Confirm the $300 amount is Sage’s configured/default amount rather than a universal platform constant.",
    },
    {
        "kind": "summary",
        "title": "Fall 2027 Design Partnership",
        "kicker": "06 · PROPOSED PATH FORWARD",
        "sections": [
            {
                "title": "Executive summary",
                "tone": "emerald",
                "body": "12 implementation groups completed in the Nov 19–26 response window—from setup and communication to family intake, MA operations, attendance, and Parent Education.",
                "foot": "Boundary: complex custody permissions remain a design-partnership item, not a shipped claim.",
            },
            {
                "title": "Fall 2027 collaboration terms",
                "tone": "blue",
                "bullets": [
                    "One-school design partnership for Sage’s Fall 2027 launch",
                    "Joint workflow discovery and agreed success measures",
                    "Sage validates terminology; Doodlepad configures and iterates",
                    "Pricing, support, data terms, duration, and launch date require a written agreement",
                ],
            },
            {
                "title": "White-glove onboarding",
                "tone": "violet",
                "bullets": [
                    "Clean, map, validate, and import the Sage roster",
                    "Preserve guardians, pickups, health fields, and tuition settings",
                    "Configure custom MA EEC/DESE binder and emergency-sheet layouts",
                    "Private data review and Sage sign-off before go-live",
                ],
            },
            {
                "title": "Immediate next actions",
                "tone": "amber",
                "bullets": [
                    "Ed confirms permission tiers and the top three workflows",
                    "Sage shares a redacted roster and sample compliance sheets",
                    "Hold a 45-minute workflow and data-mapping session",
                    "Doodlepad returns scope, responsibility matrix, security review, and timeline",
                    "Joint go / no-go decision",
                ],
            },
        ],
        "notes": "Present these as proposed terms, not a signed offer. The 12 groups are implementation categories across the Nov 19–26 window, not 12 independently production-accepted releases. Ask Ed to confirm the guardian permission semantics and provide redacted source materials before scoping import or compliance work.",
    },
]


def rgb(value: str) -> RGBColor:
    return RGBColor.from_string(value)


def set_fill(shape, color: str) -> None:
    shape.fill.solid()
    shape.fill.fore_color.rgb = rgb(color)


def set_line(shape, color: str = LINE, width: float = 0.8) -> None:
    shape.line.color.rgb = rgb(color)
    shape.line.width = Pt(width)


def set_textbox_margins(shape, left=0.08, right=0.08, top=0.05, bottom=0.05) -> None:
    shape.text_frame.margin_left = Inches(left)
    shape.text_frame.margin_right = Inches(right)
    shape.text_frame.margin_top = Inches(top)
    shape.text_frame.margin_bottom = Inches(bottom)


def add_text(slide, x, y, w, h, text, size, color=NAVY, bold=False, align=PP_ALIGN.LEFT,
             valign=MSO_ANCHOR.TOP, font=FONT, line_spacing=1.0):
    box = slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    set_textbox_margins(box, 0, 0, 0, 0)
    tf = box.text_frame
    tf.clear()
    tf.vertical_anchor = valign
    p = tf.paragraphs[0]
    p.alignment = align
    p.line_spacing = line_spacing
    run = p.add_run()
    run.text = text
    run.font.name = font
    run.font.size = Pt(size)
    run.font.bold = bold
    run.font.color.rgb = rgb(color)
    return box


def add_badge(slide, x, y, text, tone="emerald", width=None):
    palette = {
        "emerald": (EMERALD_TINT, EMERALD_DARK),
        "blue": (BLUE_TINT, BLUE),
        "violet": (VIOLET_TINT, VIOLET),
        "amber": (AMBER_TINT, AMBER),
    }
    bg, fg = palette[tone]
    width = width or max(0.72, 0.10 * len(text) + 0.30)
    pill = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(x), Inches(y), Inches(width), Inches(0.28))
    set_fill(pill, bg)
    pill.line.fill.background()
    set_textbox_margins(pill, 0.08, 0.08, 0.01, 0)
    tf = pill.text_frame
    tf.clear()
    tf.vertical_anchor = MSO_ANCHOR.MIDDLE
    p = tf.paragraphs[0]
    p.alignment = PP_ALIGN.CENTER
    r = p.add_run()
    r.text = text
    r.font.name = FONT
    r.font.size = Pt(7.2)
    r.font.bold = True
    r.font.color.rgb = rgb(fg)
    return pill


def add_brand(slide, page_no: int) -> None:
    add_text(slide, 0.62, 7.08, 2.2, 0.20, "Doodlepad × Sage Montessori", 7.5, MUTED, bold=True)
    add_text(slide, 12.35, 7.08, 0.35, 0.20, f"{page_no:02d}", 7.5, MUTED, bold=True, align=PP_ALIGN.RIGHT)


def add_slide_heading(slide, data, page_no: int) -> None:
    add_text(slide, 0.62, 0.36, 4.0, 0.22, data["kicker"], 7.8, EMERALD_DARK, bold=True)
    add_text(slide, 0.62, 0.68, 12.05, 0.55, data["title"], 23, NAVY, bold=True)
    rule = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(0.62), Inches(1.30), Inches(12.05), Inches(0.012))
    set_fill(rule, LINE)
    rule.line.fill.background()
    add_brand(slide, page_no)


def add_notes(slide, notes: str) -> None:
    frame = slide.notes_slide.notes_text_frame
    frame.text = notes


def add_title_slide(prs: Presentation, data) -> None:
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    bg = slide.background.fill
    bg.solid()
    bg.fore_color.rgb = rgb(WHITE)
    accent = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, 0, 0, Inches(0.16), SLIDE_H)
    set_fill(accent, EMERALD)
    accent.line.fill.background()
    add_text(slide, 0.76, 0.60, 4.0, 0.25, "SAGE MONTESSORI · ALIGNMENT REVIEW", 8.5, EMERALD_DARK, bold=True)
    add_text(slide, 0.76, 1.18, 11.65, 1.50, data["title"], 31, NAVY, bold=True, line_spacing=0.95)
    add_text(slide, 0.76, 2.98, 10.95, 0.75, data["subtitle"], 15, SLATE, line_spacing=1.15)
    y = 4.28
    for label, value in data["meta"]:
        add_text(slide, 0.76, y, 1.10, 0.24, label.upper(), 7.5, MUTED, bold=True)
        add_text(slide, 1.92, y - 0.02, 6.80, 0.28, value, 10.5, NAVY, bold=True)
        y += 0.46
    timeline = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(9.55), Inches(4.33), Inches(2.82), Inches(1.08))
    set_fill(timeline, BG)
    set_line(timeline, LINE)
    add_text(slide, 9.84, 4.58, 2.25, 0.22, "NOV 19 DEMO", 8, SLATE, bold=True)
    add_text(slide, 9.84, 4.92, 2.25, 0.22, "→  NOV 26 RESPONSE", 8, NAVY, bold=True)
    add_badge(slide, 0.76, 6.38, "SHIPPED / IMPLEMENTED", "emerald", 1.72)
    add_badge(slide, 2.63, 6.38, "NEXT UP", "blue", 0.90)
    add_text(slide, 9.70, 6.40, 2.66, 0.20, "Implementation evidence · activation caveats", 7.5, MUTED, align=PP_ALIGN.RIGHT)
    add_notes(slide, data["notes"])


def format_cell(cell, fill: str, text_color: str = NAVY):
    cell.fill.solid()
    cell.fill.fore_color.rgb = rgb(fill)
    cell.margin_left = Inches(0.12)
    cell.margin_right = Inches(0.12)
    cell.margin_top = Inches(0.09)
    cell.margin_bottom = Inches(0.06)
    for border in ("lnL", "lnR", "lnT", "lnB"):
        tc = cell._tc
        tcPr = tc.get_or_add_tcPr()
        ln = tcPr.find(f"{{http://schemas.openxmlformats.org/drawingml/2006/main}}{border}")
        if ln is None:
            from lxml import etree
            ln = etree.SubElement(tcPr, f"{{http://schemas.openxmlformats.org/drawingml/2006/main}}{border}")
        ln.set("w", "9525")
        solid = ln.find("{http://schemas.openxmlformats.org/drawingml/2006/main}solidFill")
        if solid is None:
            from lxml import etree
            solid = etree.SubElement(ln, "{http://schemas.openxmlformats.org/drawingml/2006/main}solidFill")
            srgb = etree.SubElement(solid, "{http://schemas.openxmlformats.org/drawingml/2006/main}srgbClr")
            srgb.set("val", LINE)
    tf = cell.text_frame
    tf.word_wrap = True
    tf.vertical_anchor = MSO_ANCHOR.TOP
    for p in tf.paragraphs:
        for r in p.runs:
            r.font.color.rgb = rgb(text_color)


def set_cell_copy(cell, topic: str | None, body: str, font_size: float, tag: str | None = None, tag_color: str = EMERALD_DARK):
    tf = cell.text_frame
    tf.clear()
    p = tf.paragraphs[0]
    p.space_after = Pt(2)
    p.line_spacing = 1.0
    if tag:
        r = p.add_run()
        r.text = f"{tag}  "
        r.font.name = FONT
        r.font.size = Pt(font_size - 1)
        r.font.bold = True
        r.font.color.rgb = rgb(tag_color)
    if topic:
        r = p.add_run()
        r.text = topic
        r.font.name = FONT
        r.font.size = Pt(font_size)
        r.font.bold = True
        r.font.color.rgb = rgb(NAVY)
        p2 = tf.add_paragraph()
        p2.space_before = Pt(2)
        p2.line_spacing = 1.0
        r2 = p2.add_run()
        r2.text = body
        r2.font.name = FONT
        r2.font.size = Pt(font_size - 0.5)
        r2.font.color.rgb = rgb(SLATE)
    else:
        r = p.add_run()
        r.text = body
        r.font.name = FONT
        r.font.size = Pt(font_size)
        r.font.color.rgb = rgb(NAVY)


def add_table_slide(prs: Presentation, data, page_no: int) -> None:
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    slide.background.fill.solid()
    slide.background.fill.fore_color.rgb = rgb(WHITE)
    add_slide_heading(slide, data, page_no)
    rows = data["rows"]
    caveat_h = 0.38 if data.get("caveat") else 0.0
    table_y = 1.50
    table_h = 5.12 - caveat_h
    table_shape = slide.shapes.add_table(len(rows) + 1, 3, Inches(0.62), Inches(table_y), Inches(12.05), Inches(table_h))
    table = table_shape.table
    table.columns[0].width = Inches(3.77)
    table.columns[1].width = Inches(4.12)
    table.columns[2].width = Inches(4.16)
    header_h = 0.48
    table.rows[0].height = Inches(header_h)
    body_h = (table_h - header_h) / len(rows)
    for i, row in enumerate(table.rows):
        if i == 0:
            continue
        row.height = Inches(body_h)
    headers = ["Feedback & Origin", "What Has Been Shipped", "Next Up"]
    for col, header in enumerate(headers):
        cell = table.cell(0, col)
        format_cell(cell, NAVY, WHITE)
        tf = cell.text_frame
        tf.clear()
        tf.vertical_anchor = MSO_ANCHOR.MIDDLE
        p = tf.paragraphs[0]
        p.alignment = PP_ALIGN.LEFT
        r = p.add_run()
        r.text = header
        r.font.name = FONT
        r.font.size = Pt(10.5)
        r.font.bold = True
        r.font.color.rgb = rgb(WHITE)
    font_size = 10.0 if len(rows) == 5 else 10.6
    for idx, item in enumerate(rows, start=1):
        alt = WHITE if idx % 2 else BG
        c0, c1, c2 = table.cell(idx, 0), table.cell(idx, 1), table.cell(idx, 2)
        format_cell(c0, alt)
        format_cell(c1, EMERALD_TINT)
        tone = item.get("next_tone", "blue")
        format_cell(c2, BLUE_TINT if tone == "blue" else VIOLET_TINT)
        set_cell_copy(c0, item["topic"], item["feedback"], font_size)
        status = item.get("status", "SHIPPED")
        set_cell_copy(c1, None, item["shipped"], font_size, status, EMERALD_DARK)
        set_cell_copy(c2, None, item["next"], font_size, "NEXT UP", BLUE if tone == "blue" else VIOLET)
    if data.get("caveat"):
        y = table_y + table_h + 0.09
        caveat = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(0.62), Inches(y), Inches(12.05), Inches(0.34))
        set_fill(caveat, AMBER_TINT)
        caveat.line.fill.background()
        set_textbox_margins(caveat, 0.13, 0.13, 0.03, 0.01)
        tf = caveat.text_frame
        tf.clear()
        tf.vertical_anchor = MSO_ANCHOR.MIDDLE
        p = tf.paragraphs[0]
        r = p.add_run()
        r.text = data["caveat"]
        r.font.name = FONT
        r.font.size = Pt(7.3)
        r.font.color.rgb = rgb(SLATE)
    add_notes(slide, data["notes"])


def add_summary_slide(prs: Presentation, data, page_no: int) -> None:
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    slide.background.fill.solid()
    slide.background.fill.fore_color.rgb = rgb(WHITE)
    add_slide_heading(slide, data, page_no)
    positions = [(0.62, 1.55), (6.78, 1.55), (0.62, 4.12), (6.78, 4.12)]
    palettes = {
        "emerald": (EMERALD_TINT, EMERALD_DARK),
        "blue": (BLUE_TINT, BLUE),
        "violet": (VIOLET_TINT, VIOLET),
        "amber": (AMBER_TINT, AMBER),
    }
    for section, (x, y) in zip(data["sections"], positions):
        bg, accent = palettes[section["tone"]]
        card = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(x), Inches(y), Inches(5.89), Inches(2.28))
        set_fill(card, bg)
        set_line(card, LINE)
        marker = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(x), Inches(y), Inches(0.08), Inches(2.28))
        set_fill(marker, accent)
        marker.line.fill.background()
        add_text(slide, x + 0.28, y + 0.22, 5.24, 0.30, section["title"], 13, NAVY, bold=True)
        if section.get("body"):
            add_text(slide, x + 0.28, y + 0.68, 5.22, 0.82, section["body"], 10.5, SLATE, line_spacing=1.12)
            add_text(slide, x + 0.28, y + 1.73, 5.18, 0.32, section["foot"], 7.5, accent, bold=True)
        else:
            box = slide.shapes.add_textbox(Inches(x + 0.28), Inches(y + 0.64), Inches(5.24), Inches(1.42))
            set_textbox_margins(box, 0, 0, 0, 0)
            tf = box.text_frame
            tf.clear()
            tf.word_wrap = True
            for n, bullet in enumerate(section["bullets"]):
                p = tf.paragraphs[0] if n == 0 else tf.add_paragraph()
                p.text = bullet
                p.level = 0
                p.font.name = FONT
                p.font.size = Pt(8.5 if len(section["bullets"]) >= 5 else 9.2)
                p.font.color.rgb = rgb(SLATE)
                p.space_after = Pt(2.5)
                p.bullet = True
    add_notes(slide, data["notes"])


def build_pptx() -> None:
    prs = Presentation()
    prs.slide_width = SLIDE_W
    prs.slide_height = SLIDE_H
    prs.core_properties.title = "Doodlepad x Sage Montessori: Comprehensive Feedback & Shipped Roadmap"
    prs.core_properties.subject = "Feedback alignment and Fall 2027 design partnership"
    prs.core_properties.author = "Doodlepad"
    for page_no, data in enumerate(SLIDES, start=1):
        if data["kind"] == "title":
            add_title_slide(prs, data)
        elif data["kind"] == "table":
            add_table_slide(prs, data, page_no)
        else:
            add_summary_slide(prs, data, page_no)
    prs.save(PPTX_OUT)


def esc(text: str) -> str:
    return html.escape(text, quote=True)


def html_badge(label: str, tone: str) -> str:
    return f'<span class="badge {tone}">{esc(label)}</span>'


def html_table_slide(data, page_no: int) -> str:
    rows = []
    for item in data["rows"]:
        status = item.get("status", "SHIPPED")
        tone = item.get("next_tone", "blue")
        rows.append(f"""
          <tr>
            <td><strong>{esc(item['topic'])}</strong><span>{esc(item['feedback'])}</span></td>
            <td class="shipped">{html_badge(status, 'emerald')}<span>{esc(item['shipped'])}</span></td>
            <td class="next {tone}">{html_badge('NEXT UP', tone)}<span>{esc(item['next'])}</span></td>
          </tr>""")
    caveat = f'<p class="caveat">{esc(data["caveat"])}</p>' if data.get("caveat") else ""
    return f"""
    <section class="slide table-slide" aria-labelledby="slide-{page_no}-title">
      <header><p class="kicker">{esc(data['kicker'])}</p><h2 id="slide-{page_no}-title">{esc(data['title'])}</h2></header>
      <div class="rule"></div>
      <table>
        <thead><tr><th>Feedback &amp; Origin</th><th>What Has Been Shipped</th><th>Next Up</th></tr></thead>
        <tbody>{''.join(rows)}</tbody>
      </table>
      {caveat}
      <footer><span>Doodlepad × Sage Montessori</span><span>{page_no:02d}</span></footer>
    </section>"""


def html_title_slide(data, page_no: int) -> str:
    meta = ''.join(f'<div><dt>{esc(label)}</dt><dd>{esc(value)}</dd></div>' for label, value in data["meta"])
    return f"""
    <section class="slide title-slide" aria-labelledby="slide-{page_no}-title">
      <div class="title-accent"></div>
      <p class="kicker">SAGE MONTESSORI · ALIGNMENT REVIEW</p>
      <h1 id="slide-{page_no}-title">{esc(data['title']).replace(chr(10), '<br>')}</h1>
      <p class="subtitle">{esc(data['subtitle'])}</p>
      <dl>{meta}</dl>
      <aside class="timeline"><b>NOV 19 DEMO</b><strong>→ NOV 26 RESPONSE</strong></aside>
      <div class="legend">{html_badge('SHIPPED / IMPLEMENTED', 'emerald')}{html_badge('NEXT UP', 'blue')}</div>
    </section>"""


def html_summary_slide(data, page_no: int) -> str:
    sections = []
    for section in data["sections"]:
        if section.get("body"):
            content = f'<p>{esc(section["body"])}</p><small>{esc(section["foot"])}</small>'
        else:
            content = '<ul>' + ''.join(f'<li>{esc(item)}</li>' for item in section["bullets"]) + '</ul>'
        sections.append(f'<article class="summary-card {section["tone"]}"><h3>{esc(section["title"])}</h3>{content}</article>')
    return f"""
    <section class="slide summary-slide" aria-labelledby="slide-{page_no}-title">
      <header><p class="kicker">{esc(data['kicker'])}</p><h2 id="slide-{page_no}-title">{esc(data['title'])}</h2></header>
      <div class="rule"></div><div class="summary-grid">{''.join(sections)}</div>
      <footer><span>Doodlepad × Sage Montessori</span><span>{page_no:02d}</span></footer>
    </section>"""


def build_html() -> None:
    rendered = []
    for page_no, data in enumerate(SLIDES, start=1):
        if data["kind"] == "title":
            rendered.append(html_title_slide(data, page_no))
        elif data["kind"] == "table":
            rendered.append(html_table_slide(data, page_no))
        else:
            rendered.append(html_summary_slide(data, page_no))
    doc = f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Doodlepad × Sage Montessori — Comprehensive Alignment</title>
<style>
@import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap');
:root{{--navy:#1E293B;--slate:#64748B;--muted:#94A3B8;--line:#E2E8F0;--bg:#F8FAFC;--white:#fff;--emerald:#10B981;--emerald-dark:#0E9E72;--emerald-tint:#E8F8F2;--blue:#3B82F6;--blue-tint:#EFF6FF;--violet:#8B5CF6;--violet-tint:#F5F3FF;--amber:#F59E0B;--amber-tint:#FFFBEB}}
*{{box-sizing:border-box}}html{{scroll-behavior:smooth}}body{{margin:0;background:#E7ECF2;color:var(--navy);font-family:'Plus Jakarta Sans',Arial,sans-serif}}main{{display:grid;gap:4vh;padding:4vh 0}}
.slide{{position:relative;width:min(96vw,177.78vh);aspect-ratio:16/9;margin:auto;background:#fff;overflow:hidden;padding:4.9% 4.65% 3.8%;box-shadow:0 18px 60px rgba(15,23,42,.16)}}
header .kicker,.title-slide>.kicker{{margin:0;color:var(--emerald-dark);font-size:clamp(8px,.63vw,12px);font-weight:800;letter-spacing:.08em}}h1,h2,h3,p{{margin-top:0}}h2{{font-size:clamp(19px,2vw,36px);line-height:1.1;margin:.9% 0 1.1%;letter-spacing:-.025em}}.rule{{height:1px;background:var(--line);margin-bottom:1.7%}}footer{{position:absolute;left:4.65%;right:4.65%;bottom:2.1%;display:flex;justify-content:space-between;color:var(--muted);font-size:clamp(7px,.55vw,10px);font-weight:700}}
.badge{{display:inline-block;border-radius:999px;padding:.23em .65em;font-size:.68em;line-height:1.1;font-weight:800;letter-spacing:.03em;margin:0 .45em .38em 0;white-space:nowrap}}.badge.emerald{{background:var(--emerald-tint);color:var(--emerald-dark)}}.badge.blue{{background:var(--blue-tint);color:var(--blue)}}.badge.violet{{background:var(--violet-tint);color:var(--violet)}}
.title-slide{{padding-left:5.7%}}.title-accent{{position:absolute;left:0;top:0;bottom:0;width:1.15%;background:var(--emerald)}}h1{{font-size:clamp(26px,3vw,54px);line-height:1.07;letter-spacing:-.04em;margin:4.4% 0 2.2%;max-width:88%}}.subtitle{{max-width:82%;color:var(--slate);font-size:clamp(11px,1.22vw,22px);line-height:1.5}}dl{{margin:3.4% 0 0;display:grid;gap:.65em}}dl div{{display:flex;gap:1.2em;align-items:baseline}}dt{{width:8em;color:var(--muted);font-size:clamp(7px,.58vw,10px);font-weight:800;letter-spacing:.06em}}dd{{margin:0;font-size:clamp(9px,.82vw,15px);font-weight:700}}.timeline{{position:absolute;right:7%;bottom:24%;width:21%;padding:1.4em;border:1px solid var(--line);border-radius:14px;background:var(--bg);font-size:clamp(7px,.64vw,12px);display:grid;gap:.8em}}.timeline strong{{color:var(--emerald-dark)}}.legend{{position:absolute;left:5.7%;bottom:7%}}
table{{width:100%;height:69%;table-layout:fixed;border-collapse:collapse;font-size:clamp(7.2px,.69vw,12px)}}th{{background:var(--navy);color:#fff;text-align:left;padding:.8em 1em;font-size:1.02em}}td{{border:1px solid var(--line);padding:.72em 1em;vertical-align:top;line-height:1.27}}td strong{{display:block;margin-bottom:.35em}}td span:not(.badge){{display:block;color:var(--slate)}}td.shipped{{background:var(--emerald-tint)}}td.next.blue{{background:var(--blue-tint)}}td.next.violet{{background:var(--violet-tint)}}tbody tr:nth-child(even) td:first-child{{background:var(--bg)}}.caveat{{margin:.8% 0 0;padding:.55em 1em;border-radius:9px;background:var(--amber-tint);color:var(--slate);font-size:clamp(6.5px,.55vw,10px)}}
.summary-grid{{display:grid;grid-template-columns:1fr 1fr;gap:4%;height:68%}}.summary-card{{position:relative;border:1px solid var(--line);border-radius:15px;padding:4.2% 5%;overflow:hidden}}.summary-card:before{{content:'';position:absolute;left:0;top:0;bottom:0;width:7px}}.summary-card.emerald{{background:var(--emerald-tint)}}.summary-card.emerald:before{{background:var(--emerald)}}.summary-card.blue{{background:var(--blue-tint)}}.summary-card.blue:before{{background:var(--blue)}}.summary-card.violet{{background:var(--violet-tint)}}.summary-card.violet:before{{background:var(--violet)}}.summary-card.amber{{background:var(--amber-tint)}}.summary-card.amber:before{{background:var(--amber)}}.summary-card h3{{font-size:clamp(11px,1.08vw,19px);margin-bottom:.75em}}.summary-card p,.summary-card li{{color:var(--slate);font-size:clamp(7.2px,.67vw,12px);line-height:1.35}}.summary-card ul{{padding-left:1.25em;margin:0;display:grid;gap:.35em}}.summary-card small{{display:block;color:var(--emerald-dark);font-size:clamp(6.5px,.55vw,10px);font-weight:700}}
.controls{{position:fixed;z-index:5;right:16px;bottom:16px;display:flex;gap:8px;padding:8px;border-radius:999px;background:rgba(30,41,59,.9)}}.controls button{{border:0;border-radius:999px;background:#fff;color:var(--navy);font:700 13px 'Plus Jakarta Sans',sans-serif;padding:8px 12px;cursor:pointer}}.controls button:focus-visible{{outline:3px solid var(--emerald);outline-offset:2px}}
@media(max-width:800px){{main{{gap:16px;padding:16px 0}}.slide{{width:calc(100vw - 16px);box-shadow:0 6px 24px rgba(15,23,42,.12)}}}}
@media print{{@page{{size:13.333333in 7.5in;margin:0}}body{{background:#fff}}main{{display:block;padding:0}}.slide{{width:13.333333in;height:7.5in;aspect-ratio:auto;margin:0;box-shadow:none;break-after:page;page-break-after:always}}.slide:last-child{{break-after:auto;page-break-after:auto}}.controls{{display:none}}}}
</style>
</head>
<body><main id="deck">{''.join(rendered)}</main>
<nav class="controls" aria-label="Slide navigation"><button id="prev" type="button" aria-label="Previous slide">←</button><button id="next" type="button" aria-label="Next slide">→</button></nav>
<script>
const slides=[...document.querySelectorAll('.slide')];let index=0;
function go(next){{index=Math.max(0,Math.min(slides.length-1,next));slides[index].scrollIntoView({{behavior:'smooth',block:'center'}})}}
document.getElementById('prev').addEventListener('click',()=>go(index-1));document.getElementById('next').addEventListener('click',()=>go(index+1));
addEventListener('keydown',event=>{{if(event.key==='ArrowRight'||event.key==='PageDown'){{event.preventDefault();go(index+1)}}else if(event.key==='ArrowLeft'||event.key==='PageUp'){{event.preventDefault();go(index-1)}}else if(event.key==='Home'){{event.preventDefault();go(0)}}else if(event.key==='End'){{event.preventDefault();go(slides.length-1)}}}});
const observer=new IntersectionObserver(entries=>entries.forEach(entry=>{{if(entry.isIntersecting)index=slides.indexOf(entry.target)}}),{{threshold:.55}});slides.forEach(slide=>observer.observe(slide));
</script></body></html>"""
    HTML_OUT.write_text(doc, encoding="utf-8")


def main() -> None:
    build_pptx()
    build_html()
    print(PPTX_OUT)
    print(HTML_OUT)


if __name__ == "__main__":
    main()
