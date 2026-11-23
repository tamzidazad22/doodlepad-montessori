#!/usr/bin/env python3
"""
Generate the Everroot Academy Pitch Deck (.pptx)
16:9 Widescreen (13.333 x 7.5 inches)
Doodlepad Tactile Editorial Design System - Brief & Modular Edition
"""

import os
import pptx
from pptx import Presentation
from pptx.util import Inches, Pt
from pptx.enum.text import PP_ALIGN
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE

# Design Tokens (Doodlepad Tactile Editorial)
COLOR_NAVY = RGBColor(15, 23, 42)       # #0f172a - Deep Slate
COLOR_NAVY_CARD = RGBColor(27, 38, 59)  # #1b263b - Dark Card
COLOR_EMERALD = RGBColor(16, 185, 129)  # #10b981 - Vivid Emerald
COLOR_MINT = RGBColor(101, 232, 184)    # #65e8b8 - Light Mint / Accent
COLOR_WHITE = RGBColor(248, 250, 252)   # #f8fafc - Ink / Light background
COLOR_SLATE_MUTED = RGBColor(170, 183, 202) # #aab7ca
COLOR_SLATE_DARK = RGBColor(67, 84, 106)   # #43546a - Support text in light slides
COLOR_BORDER_DARK = RGBColor(53, 66, 90)   # #35425a - Subtle rule
COLOR_BORDER_LIGHT = RGBColor(216, 226, 237) # #d8e2ed
COLOR_CARD_BG = RGBColor(255, 255, 255) # Clean White Card
COLOR_TINT_BG = RGBColor(224, 238, 230) # #e0eee6 - Soft mint tint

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
            "kicker": "DOODLEPAD FOR EVERROOT ACADEMY",
            "title": "The Composable Operating System for Modern Microschools",
            "subtitle": "Prepared for Katelynn Stone & Everroot Academy.\nA calm, modular workspace where you activate only what you need and leave the rest behind.",
            "type": "cover",
            "notes": (
                "Welcome Katelynn. Progressive microschools like Everroot need software that flexes around their educational "
                "philosophy—not rigid legacy enterprise suites built for conventional factory-model schools. Doodlepad is designed "
                "as a calm, modular foundation where you toggle on only the capabilities you need today and leave the rest behind. "
                "Today, we're sharing how Doodlepad's composable modules bring unity to your studio operations, inquiry curriculum, "
                "and student growth tracking.\n\n"
                "Key Takeaway: Doodlepad provides a calm, composable operating system where modern microschools activate only the modules they need."
            )
        },
        # Slide 2: The Problem: Tool Fragmentation (Light)
        {
            "theme": "light",
            "kicker": "THE OPERATIONAL CHALLENGE",
            "title": "Tool Fragmentation Slows Progressive Educators",
            "subtitle": "Juggling 5–6 disconnected software tools creates friction and fractures the learning journey.",
            "type": "grid_4",
            "cards": [
                ("Scattered Operations", "Running synchronous instruction, grading rubrics, visual whiteboards, billing, and parent communication across disconnected point solutions."),
                ("Administrative Drain", "Educators lose hours each week copying data between tabs, reformatting spreadsheets, and troubleshooting desynchronized tools."),
                ("Inflexible Architecture", "Traditional school software assumes rigid grade levels, standardized testing, and siloed classrooms that conflict with progressive learning."),
                ("Fractured Family Experience", "Guardians navigate fragmented portals, separate payment logins, and inconsistent progress reports across multiple apps.")
            ],
            "notes": (
                "When innovative educators build responsive learning environments, they often find themselves duct-taping half a dozen separate SaaS tools together. "
                "Every handoff between different apps introduces manual work, synchronization delays, and cognitive fatigue. Instead of spending your precious energy "
                "mentoring students and designing rich inquiry projects, you find yourself acting as a software administrator.\n\n"
                "Key Takeaway: Consolidating fragmented point solutions restores operational calm and keeps educators focused on teaching and mentorship."
            )
        },
        # Slide 3: The Composable Architecture: A Modular Foundation (Dark)
        {
            "theme": "dark",
            "kicker": "THE ARCHITECTURAL SHIFT",
            "title": "A Modular, Lego-Brick Foundation",
            "subtitle": "Built from independent building blocks. Toggle on what Everroot needs; leave the rest off.",
            "type": "grid_4",
            "cards": [
                ("Modular Lego Bricks", "Doodlepad is architected from decoupled, composable building blocks that work seamlessly together."),
                ("Toggle On What You Need", "Activate only the modules Everroot requires; keep everything else turned off for a clutter-free experience."),
                ("Unified Data Core", "Every active module connects to a single shared foundation—no duplicate entry, no sync pipelines, no CSV juggling."),
                ("Evolves With Your Studio", "Easily introduce additional modules as your community expands, programs diversify, or needs evolve.")
            ],
            "notes": (
                "We believe software should bend to your school’s vision, never the reverse. Traditional all-in-one software is bloated and overwhelming; "
                "point solutions create endless integration headaches. Doodlepad takes a modular lego-brick approach. You start with the exact building blocks "
                "Everroot needs today, creating an uncluttered, calm environment. When you're ready for new workflows, turning them on is seamless.\n\n"
                "Key Takeaway: A composable architecture provides complete flexibility: activate the modules you need and keep your workspace clean and focused."
            )
        },
        # Slide 4: Learning & Studio Modules (Light)
        {
            "theme": "light",
            "kicker": "PEDAGOGICAL CAPABILITIES",
            "title": "Learning & Studio Modules",
            "subtitle": "Empowering student agency, tactile inquiry, and authentic mastery.",
            "type": "grid_4",
            "cards": [
                ("Mastery & Assessment", "Flexible skill rubrics, visual artifact evidence, and multi-attempt progress tracking without arbitrary letter grades."),
                ("Interactive Whiteboard Studio", "Collaborative visual canvas, live student grid oversight, and real-time sketching and annotation."),
                ("Curriculum & Inquiry Quests", "Multi-age guiding themes, project blocks, and community-connected field investigations."),
                ("Living Student Portfolios", "Living digital portfolios supporting multi-modal student reflections across sketches, photos, documents, and voice.")
            ],
            "notes": (
                "Our learning modules are crafted to honor inquiry-driven, student-centered education. The Mastery & Assessment module captures true competence "
                "and continuous growth through multi-attempt trajectories rather than punitive averages. The Interactive Whiteboard module gives you an immediate "
                "visual window into student thinking during studio sessions. Inquiry Quests organize multidisciplinary themes, while Living Portfolios celebrate "
                "tactile work and multimodal reflections.\n\n"
                "Key Takeaway: Pedagogical modules designed for authentic inquiry, multi-modal expression, and mastery-based growth."
            )
        },
        # Slide 5: Operations & Community Modules (Light)
        {
            "theme": "light",
            "kicker": "ADMINISTRATIVE CALM",
            "title": "Operations & Community Modules",
            "subtitle": "Streamlined business mechanics and transparent guardian engagement.",
            "type": "grid_4",
            "cards": [
                ("Tuition & Billing", "Transparent fee structures, itemized family discounts (military, sibling), and clean invoice sorting."),
                ("Family Portal & Feed", "Streamlined guardian communication, curated photo streams, and real-time progress visibility."),
                ("Forms & Digital Intake", "Customizable digital intake forms, liability waivers, and automated onboarding packets."),
                ("Studio Scheduling & Attendance", "Studio session management, multi-age cohort groupings, and flexible attendance tracking.")
            ],
            "notes": (
                "Running an independent microschool requires reliable, transparent operational infrastructure. The Tuition & Billing module simplifies family "
                "accounting with clear fee formulas and organized invoice ledgers. The Family Portal gives guardians an intimate, real-time window into their child’s "
                "daily studio experiences. Forms & Enrollment streamline onboarding paperwork, while Attendance & Scheduling accommodates flexible, hybrid timetables.\n\n"
                "Key Takeaway: Operational modules engineered for administrative clarity, peace of mind, and transparent community engagement."
            )
        },
        # Slide 6: The Everroot Fit (Tint)
        {
            "theme": "tint",
            "kicker": "WHY IT FITS EVERROOT",
            "title": "Purpose-Built for Hybrid & Multi-Age Studios",
            "subtitle": "Designed around the unique dynamics of progressive microschool environments.",
            "type": "grid_4",
            "cards": [
                ("Multi-Age Cohort Flexibility", "Group learners by interest, developmental readiness, or inquiry themes rather than rigid birth-year batches."),
                ("Neurodivergent-First Pacing", "Decouple skill mastery from chronological age, allowing learners to advance at their natural rhythm without stigma."),
                ("Hybrid Schedule Harmony", "Effortlessly bridge virtual interactive sessions with in-person tactile workshops and community expeditions."),
                ("Calm, Low-Cognitive Load", "A clean, distraction-free environment built to prevent burnout for solo founders and agile teaching teams.")
            ],
            "notes": (
                "Everroot Academy’s progressive pedagogy requires software that understands non-linear learning journeys. Doodlepad supports multi-age "
                "groupings natively, allowing students to participate in advanced inquiry while receiving targeted support in foundational skills without stigma. "
                "Whether your day takes place online, in the tactile studio, or out in the community, Doodlepad keeps your school community connected and calm.\n\n"
                "Key Takeaway: Doodlepad naturally aligns with Everroot's multi-age, neurodivergent-friendly, and hybrid learning model."
            )
        },
        # Slide 7: Next Step: A Low-Friction Pilot (Dark)
        {
            "theme": "dark",
            "kicker": "GETTING STARTED",
            "title": "A Low-Friction Pilot",
            "subtitle": "Start with the modules that matter most. Up and running in an afternoon.",
            "type": "steps_3",
            "steps": [
                ("Step 01", "Select Your Modules", "Choose the essential learning and operational modules Everroot wants to test first—no unnecessary features."),
                ("Step 02", "Rapid Studio Setup", "Quickly import student cohorts, configure studio sessions, and invite families with personal onboarding support."),
                ("Step 03", "Experience the Calm", "Run your hybrid studio with direct founder support, zero administrative stress, and no long-term lock-in.")
            ],
            "notes": (
                "We invite Everroot Academy to experience Doodlepad through a low-friction pilot. We'll help you activate your preferred modules, "
                "set up your studio spaces, and welcome your families into a calmer digital environment. You can test the platform in your daily workflow "
                "with zero commitment and direct founder support. We would love to get your studio up and running this week.\n\n"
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
            card_body_color = COLOR_SLATE_MUTED
        elif theme == "tint":
            fill.fore_color.rgb = COLOR_TINT_BG
            text_title_color = COLOR_NAVY
            text_subtitle_color = COLOR_SLATE_DARK
            kicker_color = RGBColor(8, 104, 78) # Deep emerald
            card_bg_color = COLOR_CARD_BG
            card_border_color = COLOR_BORDER_LIGHT
            card_title_color = COLOR_NAVY
            card_body_color = COLOR_SLATE_DARK
        else: # light
            fill.fore_color.rgb = COLOR_WHITE
            text_title_color = COLOR_NAVY
            text_subtitle_color = COLOR_SLATE_DARK
            kicker_color = COLOR_EMERALD
            card_bg_color = COLOR_CARD_BG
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
            p.font.size = Pt(36)
            p.font.bold = True
            p.font.color.rgb = text_title_color

            # Subtitle
            box = slide.shapes.add_textbox(Inches(1.2), Inches(4.1), Inches(10.5), Inches(1.2))
            tf = box.text_frame
            tf.word_wrap = True
            p = tf.paragraphs[0]
            p.text = data["subtitle"]
            p.font.name = FONT_BODY
            p.font.size = Pt(16)
            p.font.color.rgb = text_subtitle_color

            # Pill Badge
            accent = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(1.2), Inches(5.6), Inches(3.6), Inches(0.5))
            accent.fill.solid()
            accent.fill.fore_color.rgb = COLOR_NAVY_CARD
            accent.line.color.rgb = COLOR_BORDER_DARK
            accent.line.width = Pt(1)
            tf_pill = accent.text_frame
            tf_pill.word_wrap = False
            p_pill = tf_pill.paragraphs[0]
            p_pill.text = "Modular Architecture  |  Everroot Pilot"
            p_pill.font.name = FONT_HEADING
            p_pill.font.size = Pt(11)
            p_pill.font.bold = True
            p_pill.font.color.rgb = COLOR_MINT
            p_pill.alignment = PP_ALIGN.CENTER

        else:
            # Standard Slide Header
            box = slide.shapes.add_textbox(Inches(0.8), Inches(0.65), Inches(11.5), Inches(0.4))
            tf = box.text_frame
            tf.word_wrap = True
            p = tf.paragraphs[0]
            p.text = data["kicker"]
            p.font.name = FONT_HEADING
            p.font.size = Pt(11)
            p.font.bold = True
            p.font.color.rgb = kicker_color

            box = slide.shapes.add_textbox(Inches(0.8), Inches(1.05), Inches(11.5), Inches(0.75))
            tf = box.text_frame
            tf.word_wrap = True
            p = tf.paragraphs[0]
            p.text = data["title"]
            p.font.name = FONT_HEADING
            p.font.size = Pt(26)
            p.font.bold = True
            p.font.color.rgb = text_title_color

            box = slide.shapes.add_textbox(Inches(0.8), Inches(1.8), Inches(11.5), Inches(0.55))
            tf = box.text_frame
            tf.word_wrap = True
            p = tf.paragraphs[0]
            p.text = data["subtitle"]
            p.font.name = FONT_BODY
            p.font.size = Pt(13)
            p.font.color.rgb = text_subtitle_color

        if data["type"] == "grid_4":
            # 2x2 Grid of polished Cards
            card_w = Inches(5.7)
            card_h = Inches(1.9)
            gap_x = Inches(0.333)
            gap_y = Inches(0.25)
            origin_x = Inches(0.8)
            origin_y = Inches(2.7)

            for idx, (title, desc) in enumerate(data["cards"]):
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
                tf.margin_left = Inches(0.3)
                tf.margin_top = Inches(0.25)
                tf.margin_right = Inches(0.3)

                p_title = tf.paragraphs[0]
                p_title.text = title
                p_title.font.name = FONT_HEADING
                p_title.font.size = Pt(15)
                p_title.font.bold = True
                p_title.font.color.rgb = card_title_color
                p_title.space_after = Pt(6)

                p_desc = tf.add_paragraph()
                p_desc.text = desc
                p_desc.font.name = FONT_BODY
                p_desc.font.size = Pt(12)
                p_desc.font.color.rgb = card_body_color

        elif data["type"] == "steps_3":
            # 3 Step Columns across the screen
            step_w = Inches(3.7)
            step_h = Inches(4.0)
            gap_x = Inches(0.316)
            origin_x = Inches(0.8)
            origin_y = Inches(2.7)

            for idx, (num, step_title, step_desc) in enumerate(data["steps"]):
                x = origin_x + idx * (step_w + gap_x)
                card = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, x, origin_y, step_w, step_h)
                card.fill.solid()
                card.fill.fore_color.rgb = card_bg_color
                card.line.color.rgb = card_border_color
                card.line.width = Pt(1.2)

                tf = card.text_frame
                tf.word_wrap = True
                tf.margin_left = Inches(0.3)
                tf.margin_top = Inches(0.3)
                tf.margin_right = Inches(0.3)

                p_num = tf.paragraphs[0]
                p_num.text = num.upper()
                p_num.font.name = FONT_HEADING
                p_num.font.size = Pt(11)
                p_num.font.bold = True
                p_num.font.color.rgb = card_title_color
                p_num.space_after = Pt(10)

                p_title = tf.add_paragraph()
                p_title.text = step_title
                p_title.font.name = FONT_HEADING
                p_title.font.size = Pt(17)
                p_title.font.bold = True
                p_title.font.color.rgb = text_title_color
                p_title.space_after = Pt(10)

                p_desc = tf.add_paragraph()
                p_desc.text = step_desc
                p_desc.font.name = FONT_BODY
                p_desc.font.size = Pt(13)
                p_desc.font.color.rgb = card_body_color

        # Embed Native PowerPoint Speaker Notes
        notes_slide = slide.notes_slide
        tf_notes = notes_slide.notes_text_frame
        tf_notes.text = data["notes"]

    output_path = "/Users/tamzidazad/Documents/Codebases/doodlepad-microschool/docs/presentations/everroot-pitch-deck.pptx"
    prs.save(output_path)
    print(f"Successfully generated PowerPoint presentation: {output_path}")

if __name__ == "__main__":
    create_everroot_deck()
