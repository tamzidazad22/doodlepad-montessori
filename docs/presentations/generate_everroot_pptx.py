#!/usr/bin/env python3
"""
Generate the Everroot Academy Pitch Deck (.pptx)
16:9 Widescreen (13.333 x 7.5 inches)
Doodlepad Tactile Editorial Design System - 5-Slide Composable Modules Edition
Ultra-crisp, scannable, punchy bullet points (zero prose paragraphs)
"""

import os
import pptx
from pptx import Presentation
from pptx.util import Inches, Pt
from pptx.enum.text import PP_ALIGN
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE

# Design Tokens (Doodlepad Tactile Editorial)
COLOR_NAVY = RGBColor(15, 23, 42)          # #0f172a - Deep Slate
COLOR_NAVY_CARD = RGBColor(27, 38, 59)     # #1b263b - Dark Card
COLOR_EMERALD = RGBColor(16, 185, 129)     # #10b981 - Vivid Emerald
COLOR_EMERALD_DARK = RGBColor(8, 104, 78)  # #08684e - Deep Forest Emerald
COLOR_MINT = RGBColor(101, 232, 184)       # #65e8b8 - Light Mint / Accent
COLOR_WHITE = RGBColor(248, 250, 252)      # #f8fafc - Light background / Ink
COLOR_CARD_WHITE = RGBColor(255, 255, 255) # Clean White Card
COLOR_SLATE_MUTED = RGBColor(170, 183, 202)# #aab7ca - Subtitle muted
COLOR_SLATE_DARK = RGBColor(51, 65, 85)    # #334155 - Support text in light slides
COLOR_BORDER_DARK = RGBColor(53, 66, 90)   # #35425a - Subtle dark rule
COLOR_BORDER_LIGHT = RGBColor(216, 226, 237)# #d8e2ed - Subtle light rule
COLOR_TINT_BG = RGBColor(224, 238, 230)    # #e0eee6 - Soft mint tint
COLOR_ROW_ALT = RGBColor(241, 245, 249)    # #f1f5f9 - Alternating table row

FONT_HEADING = "Plus Jakarta Sans"
FONT_BODY = "Plus Jakarta Sans"

def create_everroot_deck():
    prs = Presentation()
    prs.slide_width = Inches(13.333)
    prs.slide_height = Inches(7.5)
    blank_layout = prs.slide_layouts[6]

    slides_data = [
        # Slide 1: Cover (Dark)
        {
            "theme": "dark",
            "kicker": "DOODLEPAD DEMO",
            "title": "Doodlepad for Everroot Academy",
            "subtitle": "The Composable Operating System for Modern Microschools",
            "type": "cover",
            "notes": (
                "Open with Everroot's day-to-day operations. Show how Katelynn and guides can run multi-age classrooms, "
                "decoupled tutoring, and family updates in one composable workspace.\n\n"
                "Key Takeaway: Doodlepad provides a calm, composable operating system where modern microschools activate only the modules they need."
            )
        },
        # Slide 2: One School. 5 Disconnected Tools. (Light)
        {
            "theme": "light",
            "kicker": "CURRENT OPERATIONAL REALITY",
            "title": "One School. 5 Disconnected Tools.",
            "subtitle": "Everroot's current reality: juggling fragmented point solutions across daily operations.",
            "type": "table_comparison",
            "table_headers": ["Workflow / Need", "Everroot Current Tool", "Limitation & Friction"],
            "table_rows": [
                ("Parent Communication", "Newton by Kaipod", "Siloed messaging & announcements"),
                ("Invoicing & Tuition", "Stripe", "Cluttered voided bills, limited text"),
                ("Interactive Whiteboard", "whiteboard.chat", "Buggy, disconnected canvas"),
                ("Live Classrooms", "Google Classroom & Meet", "Fragmented assignments & video"),
                ("Progress & Gradebook", "20-Tab Spreadsheet", "Manual, cumbersome data entry")
            ],
            "takeaway": "Every handoff creates duplicate data entry and administrative fatigue.",
            "notes": (
                "Walk through Everroot's current toolchain. Show how moving between Newton, Stripe, whiteboard.chat, "
                "Google Classroom, and spreadsheets wastes guide time and fractures student records.\n\n"
                "Key Takeaway: Every handoff creates duplicate data entry and administrative fatigue."
            )
        },
        # Slide 3: Modules & Capabilities (Dark) - 8 Core Modules in 2x4 Grid
        {
            "theme": "dark",
            "kicker": "COMPOSABLE ARCHITECTURE",
            "title": "Composable Modules & Capabilities",
            "subtitle": "Turn on what Everroot needs. Leave the rest off.",
            "type": "modules_grid_8",
            "modules": [
                {
                    "title": "1. Mastery Gradebook",
                    "bullets": [
                        "0–4 skill ratings",
                        "Work screenshots & artifacts",
                        "Multi-attempt reassessments",
                        "Parent progress notes"
                    ]
                },
                {
                    "title": "2. Interactive Whiteboard",
                    "bullets": [
                        "Live teacher grid view",
                        "Student drawing & writing",
                        "Real-time annotation & templates",
                        "Multi-modal student thinking"
                    ]
                },
                {
                    "title": "3. Inquiry & Curriculum",
                    "bullets": [
                        "Weekly inquiry themes",
                        "Multi-age project blocks",
                        "Community field quests",
                        "Pedagogical checklists"
                    ]
                },
                {
                    "title": "4. Student Portfolios",
                    "bullets": [
                        "Photos, video & audio recordings",
                        "Sketches & written work",
                        "Student reflections",
                        "Longitudinal growth record"
                    ]
                },
                {
                    "title": "5. Tuition & Invoicing",
                    "bullets": [
                        "Itemized math (proration, discounts)",
                        "Hide voided invoices",
                        "Sort by family, date & status",
                        "Automated payment tracking"
                    ]
                },
                {
                    "title": "6. Family Portal & Feed",
                    "bullets": [
                        "Curated classroom photo stream",
                        "Direct guardian messaging",
                        "Weekly inquiry newsletters",
                        "Real-time progress updates"
                    ]
                },
                {
                    "title": "7. Forms & Digital Intake",
                    "bullets": [
                        "Custom enrollment packets",
                        "Digital waivers & signatures",
                        "Emergency contacts & allergies",
                        "Automated student onboarding"
                    ]
                },
                {
                    "title": "8. Scheduling & Attendance",
                    "bullets": [
                        "Multi-age cohort scheduling",
                        "Decoupled skill-level tutoring",
                        "Daily check-in & room logs",
                        "Hybrid calendar (online + field)"
                    ]
                }
            ],
            "notes": (
                "Walk through the 8 composable modules. Emphasize that Everroot activates only what they need today, "
                "eliminating unnecessary features and tool clutter.\n\n"
                "Key Takeaway: Turn on what Everroot needs. Leave the rest off."
            )
        },
        # Slide 4: Built for Everroot's Model (Tint)
        {
            "theme": "tint",
            "kicker": "PEDAGOGICAL ALIGNMENT",
            "title": "Built for Everroot's Model",
            "subtitle": "Designed around multi-age cohorts, decoupled tutoring, and hybrid rhythms.",
            "type": "model_grid_4",
            "cards": [
                {
                    "title": "Multi-Age Classrooms",
                    "bullets": [
                        "Native support for Grades 3–5 and 6–8 cohorts",
                        "Shared inquiry themes across mixed-age peers"
                    ]
                },
                {
                    "title": "Decoupled Tutoring",
                    "bullets": [
                        "Target foundational literacy & math skills",
                        "Students stay with age peers for studio projects"
                    ]
                },
                {
                    "title": "Hybrid Week Harmony",
                    "bullets": [
                        "Tue–Thu synchronous online classroom sessions",
                        "Fri in-person community expeditions & field quests"
                    ]
                },
                {
                    "title": "Neurodivergent-First",
                    "bullets": [
                        "Growth-focused pacing without arbitrary letter grades",
                        "Zero stigma for asynchronous skill advancement"
                    ]
                }
            ],
            "takeaway": "Software built around how Everroot teaches, not factory-school constraints.",
            "notes": (
                "Show how Doodlepad flexes around Everroot's specific pedagogical structure: mixed-age studio cohorts, "
                "separate skill-level tutoring, hybrid schedules, and mastery rubrics.\n\n"
                "Key Takeaway: Software built around how Everroot teaches, not factory-school constraints."
            )
        },
        # Slide 5: Low-Friction Pilot (Dark)
        {
            "theme": "dark",
            "kicker": "GETTING STARTED",
            "title": "A Low-Friction Pilot",
            "subtitle": "Start with only what matters most. Up and running in an afternoon.",
            "type": "steps_3",
            "steps": [
                {
                    "num": "01",
                    "title": "Pick Your Modules",
                    "bullets": [
                        "Activate only the tools you want to test",
                        "Leave unused capabilities switched off",
                        "Zero clutter for guides and families"
                    ]
                },
                {
                    "num": "02",
                    "title": "Live Studio Setup",
                    "bullets": [
                        "Import cohorts and student rosters",
                        "Customize mastery rubrics in an afternoon",
                        "Personal guided onboarding walkthrough"
                    ]
                },
                {
                    "num": "03",
                    "title": "Launch with Direct Support",
                    "bullets": [
                        "Direct founder support & dedicated channel",
                        "Zero long-term lock-in or contracts",
                        "Immediate relief from administrative fatigue"
                    ]
                }
            ],
            "notes": (
                "Offer a low-friction pilot. Everroot chooses their starter modules, sets up cohorts in an afternoon, "
                "and receives direct founder onboarding support.\n\n"
                "Key Takeaway: Start with only the modules that matter most. Up and running in an afternoon with zero friction."
            )
        }
    ]

    for index, data in enumerate(slides_data):
        slide = prs.slides.add_slide(blank_layout)
        theme = data["theme"]

        # Background color
        bg = slide.background
        fill = bg.fill
        fill.solid()
        if theme == "dark":
            fill.fore_color.rgb = COLOR_NAVY
            text_title_color = COLOR_WHITE
            text_subtitle_color = COLOR_SLATE_MUTED
            kicker_color = COLOR_MINT
            card_bg_color = COLOR_NAVY_CARD
            card_border_color = COLOR_BORDER_DARK
            card_title_color = COLOR_MINT
            card_body_color = COLOR_WHITE
        elif theme == "tint":
            fill.fore_color.rgb = COLOR_TINT_BG
            text_title_color = COLOR_NAVY
            text_subtitle_color = COLOR_SLATE_DARK
            kicker_color = COLOR_EMERALD_DARK
            card_bg_color = COLOR_CARD_WHITE
            card_border_color = COLOR_BORDER_LIGHT
            card_title_color = COLOR_NAVY
            card_body_color = COLOR_SLATE_DARK
        else: # light
            fill.fore_color.rgb = COLOR_WHITE
            text_title_color = COLOR_NAVY
            text_subtitle_color = COLOR_SLATE_DARK
            kicker_color = COLOR_EMERALD
            card_bg_color = COLOR_CARD_WHITE
            card_border_color = COLOR_BORDER_LIGHT
            card_title_color = COLOR_NAVY
            card_body_color = COLOR_SLATE_DARK

        if data["type"] == "cover":
            # Header Badge / Kicker
            box = slide.shapes.add_textbox(Inches(1.2), Inches(1.8), Inches(11.0), Inches(0.4))
            tf = box.text_frame
            tf.word_wrap = True
            p = tf.paragraphs[0]
            p.text = data["kicker"]
            p.font.name = FONT_HEADING
            p.font.size = Pt(12)
            p.font.bold = True
            p.font.color.rgb = kicker_color

            # Large Title
            box = slide.shapes.add_textbox(Inches(1.2), Inches(2.3), Inches(11.0), Inches(1.6))
            tf = box.text_frame
            tf.word_wrap = True
            p = tf.paragraphs[0]
            p.text = data["title"]
            p.font.name = FONT_HEADING
            p.font.size = Pt(38)
            p.font.bold = True
            p.font.color.rgb = text_title_color

            # Subtitle
            box = slide.shapes.add_textbox(Inches(1.2), Inches(4.1), Inches(10.5), Inches(1.0))
            tf = box.text_frame
            tf.word_wrap = True
            p = tf.paragraphs[0]
            p.text = data["subtitle"]
            p.font.name = FONT_BODY
            p.font.size = Pt(18)
            p.font.color.rgb = text_subtitle_color

            # Pill Badge
            accent = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(1.2), Inches(5.4), Inches(4.0), Inches(0.52))
            accent.fill.solid()
            accent.fill.fore_color.rgb = COLOR_NAVY_CARD
            accent.line.color.rgb = COLOR_BORDER_DARK
            accent.line.width = Pt(1)
            tf_pill = accent.text_frame
            tf_pill.word_wrap = False
            p_pill = tf_pill.paragraphs[0]
            p_pill.text = "Modular Architecture  •  Everroot Pilot"
            p_pill.font.name = FONT_HEADING
            p_pill.font.size = Pt(11)
            p_pill.font.bold = True
            p_pill.font.color.rgb = COLOR_MINT
            p_pill.alignment = PP_ALIGN.CENTER

        else:
            # Standard Slide Header
            box = slide.shapes.add_textbox(Inches(0.8), Inches(0.6), Inches(11.733), Inches(0.35))
            tf = box.text_frame
            tf.word_wrap = True
            p = tf.paragraphs[0]
            p.text = data["kicker"]
            p.font.name = FONT_HEADING
            p.font.size = Pt(11)
            p.font.bold = True
            p.font.color.rgb = kicker_color

            box = slide.shapes.add_textbox(Inches(0.8), Inches(0.95), Inches(11.733), Inches(0.65))
            tf = box.text_frame
            tf.word_wrap = True
            p = tf.paragraphs[0]
            p.text = data["title"]
            p.font.name = FONT_HEADING
            p.font.size = Pt(26)
            p.font.bold = True
            p.font.color.rgb = text_title_color

            box = slide.shapes.add_textbox(Inches(0.8), Inches(1.62), Inches(11.733), Inches(0.45))
            tf = box.text_frame
            tf.word_wrap = True
            p = tf.paragraphs[0]
            p.text = data["subtitle"]
            p.font.name = FONT_BODY
            p.font.size = Pt(13)
            p.font.color.rgb = text_subtitle_color

        if data["type"] == "table_comparison":
            # Scannable Table (Slide 2)
            rows = len(data["table_rows"]) + 1
            cols = len(data["table_headers"])
            table_shape = slide.shapes.add_table(rows, cols, Inches(0.8), Inches(2.3), Inches(11.733), Inches(3.6))
            table = table_shape.table

            table.columns[0].width = Inches(2.9)
            table.columns[1].width = Inches(3.2)
            table.columns[2].width = Inches(5.633)

            # Header Row
            for col_idx, header_text in enumerate(data["table_headers"]):
                cell = table.cell(0, col_idx)
                cell.fill.solid()
                cell.fill.fore_color.rgb = COLOR_NAVY
                tf = cell.text_frame
                tf.word_wrap = True
                tf.margin_top = Inches(0.12)
                tf.margin_bottom = Inches(0.12)
                tf.margin_left = Inches(0.18)
                tf.margin_right = Inches(0.18)
                p = tf.paragraphs[0]
                p.text = header_text
                p.font.name = FONT_HEADING
                p.font.size = Pt(12)
                p.font.bold = True
                p.font.color.rgb = COLOR_WHITE

            # Data Rows
            for row_idx, row_values in enumerate(data["table_rows"]):
                bg_col = COLOR_CARD_WHITE if row_idx % 2 == 0 else COLOR_ROW_ALT
                for col_idx, val in enumerate(row_values):
                    cell = table.cell(row_idx + 1, col_idx)
                    cell.fill.solid()
                    cell.fill.fore_color.rgb = bg_col
                    tf = cell.text_frame
                    tf.word_wrap = True
                    tf.margin_top = Inches(0.10)
                    tf.margin_bottom = Inches(0.10)
                    tf.margin_left = Inches(0.18)
                    tf.margin_right = Inches(0.18)
                    p = tf.paragraphs[0]
                    p.text = val
                    p.font.name = FONT_BODY
                    if col_idx == 0:
                        p.font.size = Pt(11)
                        p.font.bold = True
                        p.font.color.rgb = COLOR_NAVY
                    elif col_idx == 1:
                        p.font.size = Pt(11)
                        p.font.bold = False
                        p.font.color.rgb = COLOR_NAVY
                    else:
                        p.font.size = Pt(11)
                        p.font.bold = False
                        p.font.color.rgb = COLOR_SLATE_DARK

            # Bottom Callout Box (Takeaway)
            callout = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(0.8), Inches(6.25), Inches(11.733), Inches(0.55))
            callout.fill.solid()
            callout.fill.fore_color.rgb = COLOR_TINT_BG
            callout.line.color.rgb = COLOR_EMERALD
            callout.line.width = Pt(1.2)
            tf_call = callout.text_frame
            tf_call.word_wrap = True
            p_call = tf_call.paragraphs[0]
            p_call.text = f"•  {data['takeaway']}"
            p_call.font.name = FONT_HEADING
            p_call.font.size = Pt(11.5)
            p_call.font.bold = True
            p_call.font.color.rgb = COLOR_EMERALD_DARK
            p_call.alignment = PP_ALIGN.CENTER

        elif data["type"] == "modules_grid_8":
            # 2 rows x 4 columns Grid of Modules (Slide 3)
            card_w = Inches(2.75)
            card_h = Inches(2.15)
            gap_x = Inches(0.24)
            gap_y = Inches(0.20)
            origin_x = Inches(0.8)
            origin_y = Inches(2.28)

            for idx, mod in enumerate(data["modules"]):
                col = idx % 4
                row = idx // 4
                x = origin_x + col * (card_w + gap_x)
                y = origin_y + row * (card_h + gap_y)

                card = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, x, y, card_w, card_h)
                card.fill.solid()
                card.fill.fore_color.rgb = card_bg_color
                card.line.color.rgb = card_border_color
                card.line.width = Pt(1.1)

                tf = card.text_frame
                tf.word_wrap = True
                tf.margin_left = Inches(0.18)
                tf.margin_top = Inches(0.16)
                tf.margin_right = Inches(0.18)
                tf.margin_bottom = Inches(0.12)

                p_title = tf.paragraphs[0]
                p_title.text = mod["title"]
                p_title.font.name = FONT_HEADING
                p_title.font.size = Pt(12.5)
                p_title.font.bold = True
                p_title.font.color.rgb = card_title_color
                p_title.space_after = Pt(4)

                for b in mod["bullets"]:
                    p_b = tf.add_paragraph()
                    p_b.text = f"•  {b}"
                    p_b.font.name = FONT_BODY
                    p_b.font.size = Pt(10)
                    p_b.font.color.rgb = COLOR_WHITE
                    p_b.space_after = Pt(2)

        elif data["type"] == "model_grid_4":
            # 2x2 Grid for Slide 4 (Built for Everroot's Model)
            card_w = Inches(5.7)
            card_h = Inches(1.85)
            gap_x = Inches(0.333)
            gap_y = Inches(0.22)
            origin_x = Inches(0.8)
            origin_y = Inches(2.32)

            for idx, card_item in enumerate(data["cards"]):
                col = idx % 2
                row = idx // 2
                x = origin_x + col * (card_w + gap_x)
                y = origin_y + row * (card_h + gap_y)

                card = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, x, y, card_w, card_h)
                card.fill.solid()
                card.fill.fore_color.rgb = card_bg_color
                card.line.color.rgb = card_border_color
                card.line.width = Pt(1.2)

                tf = card.text_frame
                tf.word_wrap = True
                tf.margin_left = Inches(0.28)
                tf.margin_top = Inches(0.22)
                tf.margin_right = Inches(0.28)
                tf.margin_bottom = Inches(0.18)

                p_title = tf.paragraphs[0]
                p_title.text = card_item["title"]
                p_title.font.name = FONT_HEADING
                p_title.font.size = Pt(15)
                p_title.font.bold = True
                p_title.font.color.rgb = card_title_color
                p_title.space_after = Pt(6)

                for b in card_item["bullets"]:
                    p_b = tf.add_paragraph()
                    p_b.text = f"•  {b}"
                    p_b.font.name = FONT_BODY
                    p_b.font.size = Pt(11)
                    p_b.font.color.rgb = card_body_color
                    p_b.space_after = Pt(3)

            # Bottom Callout Box (Takeaway)
            callout = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(0.8), Inches(6.45), Inches(11.733), Inches(0.48))
            callout.fill.solid()
            callout.fill.fore_color.rgb = COLOR_CARD_WHITE
            callout.line.color.rgb = COLOR_EMERALD_DARK
            callout.line.width = Pt(1.1)
            tf_call = callout.text_frame
            tf_call.word_wrap = True
            p_call = tf_call.paragraphs[0]
            p_call.text = f"Takeaway: {data['takeaway']}"
            p_call.font.name = FONT_HEADING
            p_call.font.size = Pt(11)
            p_call.font.bold = True
            p_call.font.color.rgb = COLOR_EMERALD_DARK
            p_call.alignment = PP_ALIGN.CENTER

        elif data["type"] == "steps_3":
            # 3 Step Columns (Slide 5)
            step_w = Inches(3.7)
            step_h = Inches(4.3)
            gap_x = Inches(0.316)
            origin_x = Inches(0.8)
            origin_y = Inches(2.35)

            for idx, step in enumerate(data["steps"]):
                x = origin_x + idx * (step_w + gap_x)
                card = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, x, origin_y, step_w, step_h)
                card.fill.solid()
                card.fill.fore_color.rgb = card_bg_color
                card.line.color.rgb = card_border_color
                card.line.width = Pt(1.2)

                tf = card.text_frame
                tf.word_wrap = True
                tf.margin_left = Inches(0.28)
                tf.margin_top = Inches(0.28)
                tf.margin_right = Inches(0.28)
                tf.margin_bottom = Inches(0.22)

                p_num = tf.paragraphs[0]
                p_num.text = f"STEP {step['num']}"
                p_num.font.name = FONT_HEADING
                p_num.font.size = Pt(11)
                p_num.font.bold = True
                p_num.font.color.rgb = card_title_color
                p_num.space_after = Pt(8)

                p_title = tf.add_paragraph()
                p_title.text = step["title"]
                p_title.font.name = FONT_HEADING
                p_title.font.size = Pt(16.5)
                p_title.font.bold = True
                p_title.font.color.rgb = text_title_color
                p_title.space_after = Pt(12)

                for b in step["bullets"]:
                    p_b = tf.add_paragraph()
                    p_b.text = f"•  {b}"
                    p_b.font.name = FONT_BODY
                    p_b.font.size = Pt(11.5)
                    p_b.font.color.rgb = COLOR_SLATE_MUTED
                    p_b.space_after = Pt(6)

        # Embed Native PowerPoint Speaker Notes
        notes_slide = slide.notes_slide
        tf_notes = notes_slide.notes_text_frame
        tf_notes.text = data["notes"]

    output_path = "/Users/tamzidazad/Documents/Codebases/doodlepad-microschool/docs/presentations/everroot-pitch-deck.pptx"
    prs.save(output_path)
    print(f"Successfully generated PowerPoint presentation: {output_path}")

if __name__ == "__main__":
    create_everroot_deck()
