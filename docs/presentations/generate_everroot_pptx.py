#!/usr/bin/env python3
"""
Generate the Everroot Academy Pitch Deck (.pptx)
16:9 Widescreen (13.333 x 7.5 inches)
Doodlepad Tactile Editorial Design System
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
            "title": "The Calm Operating System for Hybrid, Inquiry-Driven Microschools",
            "subtitle": "Tailored for Katelynn Stone & Everroot Academy\nConsolidating 6 disconnected tools into one multi-age, neurodivergent-first workspace.",
            "type": "cover",
            "notes": "Welcome Katelynn. We know that after 18 years in K-12 leadership, curriculum consulting, and running Everroot Academy, your vision is crystal clear: provide neurodivergent learners with a deeply responsive, inquiry-driven environment where critical thinking thrives and skill gaps are supported without stigma. But right now, you are running an entire hybrid institution across six disconnected tools and a fragile 20-tab spreadsheet. Today, we're showing you how Doodlepad unifies Everroot's synchronous instruction, tactile projects, mastery tracking, and parent billing into one calm, purpose-built operating system.\n\nKey Takeaway: Doodlepad replaces fragmented SaaS duct tape with a calm, all-in-one microschool OS built for neurodivergent and multi-age learning."
        },
        # Slide 2: Problem / Fragmentation (Light)
        {
            "theme": "light",
            "kicker": "THE FRAGMENTATION CRISIS",
            "title": "One Hybrid Microschool. 6 Disconnected Tools.",
            "subtitle": "Katelynn spends 12–15 hours every week reconciling duplicate data across isolated apps.",
            "type": "table_cards",
            "rows": [
                ("Synchronous Instruction", "Google Classroom + Meet", "Disconnected from gradebook; hidden from guardians; zero built-in tactile scaffolding"),
                ("Pod Directory & Network", "Newton by Kaipod", "Isolated directory; doesn't manage live inquiry, daily observations, or skill bands"),
                ("Collaborative Visuals", "Whiteboard.chat", "Buggy synchronization; lost student annotations; no persistent archive to student portfolios"),
                ("Invoicing & Payroll", "Stripe, Wave, Gusto", "Invoices can't be sorted by family/date; voided drafts clutter feed; character limits hide math"),
                ("Mastery & Reassessments", "20-Tab Google Spreadsheet", "Manual 0–4 ratings, pasted screenshot links, manual reassessments, parent comms gap")
            ],
            "notes": "Katelynn, every single week you lose 12 to 15 hours copying student data, pasting screenshot links into your spreadsheet, and manually reconciling tuition adjustments. When a student completes an inquiry artifact on Tuesday, you have to photograph it, upload it, update your spreadsheet, and write a separate email to their family because Google Classroom refuses to show custom rubrics to guardians. When an invoice needs an active-duty military or sibling adjustment, Stripe limits your ability to explain the math. Every handoff between these six tools introduces human error and administrative exhaustion.\n\nKey Takeaway: Consolidating Everroot’s six fragmented tools eliminates 12+ hours of weekly administrative overhead and prevents data loss."
        },
        # Slide 3: Multi-Age & Decoupled Bands (Light)
        {
            "theme": "light",
            "kicker": "NEURODIVERGENT-FIRST ARCHITECTURE",
            "title": "Purpose-Built for Neurodivergent & Multi-Age Studios",
            "subtitle": "Decouple skill tutoring bands from chronological grade levels without stigma.",
            "type": "grid_4",
            "cards": [
                ("Multi-Age Studio Architecture", "Seamlessly manage Grades 3–5 (Inquiry Pod A, 4 learners) and Grades 6–8 (Inquiry Pod B, 5 learners) without arbitrary grade barriers or rigid silos."),
                ("Decoupled Skill Mastery Bands", "Deliver targeted Grades 1–2 foundational literacy and phonics tutoring while engaging the same student in Grade 6–8 analytical debates—free of grade stigma."),
                ("Weekly Guiding Inquiry Themes", "Structure multidisciplinary units ('How Energy Shapes Power', Holocaust studies) integrating project blocks, Socratic seminars, and tactile materials."),
                ("Friday Community Fieldwork Engine", "Organize, track, and log student investigations across Everroot’s 15 local partner organizations with offsite check-ins and field documentation.")
            ],
            "notes": "Many of your students arrive with spiky learning profiles: exceptional critical thinking paired with foundational reading challenges, ADHD, or dyslexia. Traditional systems force you to label a child by their chronological grade, which either locks them out of rigorous inquiry or humiliates them with babyish remedial materials. In Doodlepad, studios are multi-age by design. You can assign a student to the Grade 6–8 Humanities studio for guiding inquiry while placing them in a specialized literacy band for phonics and decoding. The student experiences dignity, and you track both trajectories seamlessly.\n\nKey Takeaway: Doodlepad decouples skill progression from chronological grade levels, giving neurodivergent learners individualized pacing without stigma."
        },
        # Slide 4: Mastery Gradebook (Light)
        {
            "theme": "light",
            "kicker": "MASTERY OVER ARBITRARY GRADES",
            "title": "Goodbye 20-Tab Spreadsheet: Built-In 0–4 Mastery",
            "subtitle": "Continuous growth trajectories with multimodal artifact evidence parents can celebrate.",
            "type": "grid_4",
            "cards": [
                ("Native 0–4 Mastery Rubrics", "Standardize competency ratings (0 = No Evidence, 1 = Emerging, 2 = Developing, 3 = Proficient, 4 = Exemplary) mapped directly to your custom micro-skills."),
                ("Multi-Attempt Trajectories", "Track learning chronologically: 'Initial Submission' → 'Attempt 2' → 'Re-assessed Mastery' without penalizing early mistakes or averaging away growth."),
                ("Multimodal Artifact Gallery", "Attach high-resolution photos of tactile student projects, handwritten drafts, and manipulatives directly to specific skill targets in seconds."),
                ("Calm Parent Visibility", "Guardians log into a dedicated portal that transparently displays their child’s mastery progress, teacher notes, and attached artifacts in real time.")
            ],
            "notes": "You spent months building and debugging a 20-tab spreadsheet because Google Classroom’s gradebook couldn't handle non-traditional 0–4 standards-based mastery. But spreadsheets don't support photo uploads, they break when formulas are overwritten, and sharing tabs with parents risks student privacy. Doodlepad’s mastery engine was built specifically for this. When an Everroot student demonstrates mastery during their second attempt on a Friday inquiry project, you simply log the observation, snap or attach the artifact, and record the rating. The guardian immediately sees real evidence of growth, not just a confusing letter grade.\n\nKey Takeaway: Replace fragile spreadsheets with an automated 0–4 mastery system that celebrates reassessment and displays visual evidence directly to parents."
        },
        # Slide 5: Whiteboard Studio (Dark)
        {
            "theme": "dark",
            "kicker": "REAL-TIME IN-SESSION SCAFFOLDING",
            "title": "Whiteboard Studio: Visual Learning & Grid Oversight",
            "subtitle": "High-fidelity visual collaboration built directly into Doodlepad—no buggy 3rd-party apps.",
            "type": "grid_4",
            "cards": [
                ("1-Click Template Distribution", "Instantly push number lines, coordinate grids, sentence frames, and graphic organizers to all student boards simultaneously in one click."),
                ("Live Mini-Board Instructor Grid", "Monitor all 4 or 5 student boards in real time on a single screen without lag, browser crashes, or desynchronized strokes."),
                ("Visual & Non-Reader Scaffolding", "Empower functionally non-reading and visual learners with high-contrast pens, geometric stamps, audio notes, and color-coded scaffolding."),
                ("1-Click Snapshot to Mastery", "Export active student whiteboard work directly into the student’s mastery evidence file with one click—no screenshots or file uploads required.")
            ],
            "notes": "During Tuesday and Thursday synchronous online sessions, visual and non-reading learners need immediate tactile and visual cues. Right now, Whiteboard.chat is laggy, frequently drops student connections, and makes you juggle multiple browser tabs. Doodlepad’s Whiteboard Studio is built directly into the operating system. With one click, you can push a sentence frame or a historical timeline template to every student. Your instructor grid view displays every student's work live side-by-side. When a learner has a breakthrough, you click 'Save Snapshot to Evidence' and it attaches immediately to their mastery rubric.\n\nKey Takeaway: Doodlepad’s Whiteboard Studio combines real-time multi-student grid oversight, structured template pushing, and instant gradebook archival."
        },
        # Slide 6: Invoicing & Tuition (Light)
        {
            "theme": "light",
            "kicker": "CALM FINANCIAL OPERATIONS",
            "title": "Transparent Tuition & Invoicing Built for Real Families",
            "subtitle": "Clear tuition math, itemized adjustments, and clean stream management.",
            "type": "grid_4",
            "cards": [
                ("Transparent Fee Recipes", "Automatically calculate and itemize base tuition, active-duty military discounts, multi-child sibling discounts, and tactile supply kit fees."),
                ("Proration & Unlimited Notes", "Add contextual notes explaining mid-term entry proration, Friday partner site fees, and custom family financial plans without character limits."),
                ("Family & Date Sorting", "Instantly search, filter, and organize tuition invoices by family name, student, or billing period in one click (via sortInvoices)."),
                ("Clean Stream Filtering", "Filter out voided drafts and historical refunds with a single toggle (BILLING_FILTERS), keeping your financial overview pristine and audit-ready.")
            ],
            "notes": "In Stripe and Wave, managing tuition for 9 families with individualized financial arrangements is surprisingly painful. You cannot cleanly sort your receivables by family, voided invoices clutter your ledger forever, and character limits force you to send awkward follow-up emails explaining tuition calculations. Doodlepad’s billing engine gives you full itemized transparency. You configure the formula once—such as base tuition minus a 10% active-duty military discount plus a $150 tactile materials fee—and the invoice generates a clean, professional breakdown that parents trust.\n\nKey Takeaway: Eliminate billing confusion and administrative headaches with customizable fee recipes, family sorting, and clean ledger filtering."
        },
        # Slide 7: Live Setup / Steps (Soft Mint Tint)
        {
            "theme": "tint",
            "kicker": "TURNKEY IMPLEMENTATION IN 30 MINUTES",
            "title": "Live Everroot Migration & Studio Setup",
            "subtitle": "From 6 disconnected tools to one calm microschool OS before your next Friday project.",
            "type": "steps_3",
            "steps": [
                ("Step 01", "Roster & Skill Bands Import", "Import Everroot's 9 founding learners into Inquiry Pod A (Grades 3–5) and Inquiry Pod B (Grades 6–8) with custom decoupled literacy support bands."),
                ("Step 02", "Whiteboard & Inquiry Theme Setup", "Load your upcoming guiding inquiry theme ('How Energy Shapes Power') with pre-built graphic organizers, coordinate grids, and tactile project guides."),
                ("Step 03", "Tuition Recipe & Parent Portal Activation", "Configure customized tuition recipes (military/sibling discounts, tactile supply fees) and invite Katelynn's families to their calm private portal.")
            ],
            "notes": "We don't believe in months-long enterprise onboarding. During our 30-minute kickoff, we will set up Everroot Academy live. We will import your 9 students, configure your multi-age studios, load your decoupled phonics bands, and set up your weekly inquiry units. Then we’ll map your tuition formulas and generate invitation links for your families. By Friday's community project day, your entire studio can be running on Doodlepad without interrupting a single class.\n\nKey Takeaway: Everroot Academy can be fully operational on Doodlepad in less than one afternoon, with zero technical friction."
        },
        # Slide 8: Close / Pilot Blueprint (Dark)
        {
            "theme": "dark",
            "kicker": "THE FOUR-WEEK FOUNDER PILOT",
            "title": "Everroot Academy Pilot Blueprint",
            "subtitle": "Reclaim 12+ hours every week and give neurodivergent learners the calm OS they deserve.",
            "type": "grid_4",
            "cards": [
                ("Dedicated 4-Week Studio Pilot", "Run both hybrid inquiry pods (Tue–Thu online sessions and Friday community expeditions) on Doodlepad with white-glove founder support."),
                ("Target: Reclaim 12+ Hours/Week", "Completely eliminate double-entry across Google Classroom, Google Sheets, Whiteboard.chat, and Stripe."),
                ("Direct Engineering Partnership", "Direct Slack/SMS access to Doodlepad founders for custom rubric adjustments, whiteboard templates, or specific workflow enhancements."),
                ("Kickoff Decision Today", "Pick your start date, import your 9 founding learners, and leave the 20-tab spreadsheet behind forever.")
            ],
            "notes": "Katelynn, your mission at Everroot Academy is too important to be weighed down by administrative software friction. You should be spending your energy mentoring students, designing transformative inquiry projects, and building partnerships with your 15 local organizations. We invite you to pilot Doodlepad with Everroot Academy for 4 weeks. We will measure the hours saved, verify that parent satisfaction increases, and ensure you never have to open that 20-tab spreadsheet again. When can we schedule your kickoff?\n\nKey Takeaway: A 4-week pilot will prove that Doodlepad saves 12+ hours every week while delivering a calmer, richer experience for Everroot’s families."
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
            kicker_color = RGBColor(8, 104, 78) # Deep emerald
            card_bg_color = COLOR_CARD_BG
            card_border_color = COLOR_BORDER_LIGHT
            card_title_color = COLOR_NAVY
            card_body_color = COLOR_SLATE_DARK

        # Top Bar (Brand & Counter)
        brand_box = slide.shapes.add_textbox(Inches(0.8), Inches(0.4), Inches(4.0), Inches(0.4))
        tf = brand_box.text_frame
        tf.word_wrap = True
        tf.margin_left = tf.margin_top = tf.margin_right = tf.margin_bottom = 0
        p = tf.paragraphs[0]
        p.text = "DOODLEPAD  //  TACTILE EDITORIAL"
        p.font.name = FONT_HEADING
        p.font.size = Pt(10)
        p.font.bold = True
        p.font.color.rgb = kicker_color

        counter_box = slide.shapes.add_textbox(Inches(10.5), Inches(0.4), Inches(2.0), Inches(0.4))
        tf = counter_box.text_frame
        tf.word_wrap = True
        tf.margin_left = tf.margin_top = tf.margin_right = tf.margin_bottom = 0
        p = tf.paragraphs[0]
        p.alignment = PP_ALIGN.RIGHT
        p.text = f"{index + 1:02d} / {len(slides_data):02d}"
        p.font.name = FONT_HEADING
        p.font.size = Pt(10)
        p.font.bold = True
        p.font.color.rgb = text_subtitle_color

        # Header: Kicker + Title + Subtitle
        header_box = slide.shapes.add_textbox(Inches(0.8), Inches(0.85), Inches(11.733), Inches(1.6))
        tf = header_box.text_frame
        tf.word_wrap = True
        tf.margin_left = tf.margin_top = tf.margin_right = tf.margin_bottom = 0

        # Kicker
        p0 = tf.paragraphs[0]
        p0.text = data["kicker"]
        p0.font.name = FONT_HEADING
        p0.font.size = Pt(11)
        p0.font.bold = True
        p0.font.color.rgb = kicker_color
        p0.space_after = Pt(6)

        # Title
        p1 = tf.add_paragraph()
        p1.text = data["title"]
        p1.font.name = FONT_HEADING
        p1.font.size = Pt(28 if data["type"] != "cover" else 36)
        p1.font.bold = True
        p1.font.color.rgb = text_title_color
        p1.space_after = Pt(8)

        # Subtitle
        p2 = tf.add_paragraph()
        p2.text = data["subtitle"]
        p2.font.name = FONT_BODY
        p2.font.size = Pt(14)
        p2.font.color.rgb = text_subtitle_color

        # Body Layout based on slide type
        if data["type"] == "cover":
            # Distinctive Cover Cards
            box_left = Inches(0.8)
            box_top = Inches(2.8)
            box_w = Inches(11.733)
            box_h = Inches(3.8)

            badge_shape = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, box_left, box_top, Inches(5.6), Inches(3.8))
            badge_shape.fill.solid()
            badge_shape.fill.fore_color.rgb = COLOR_NAVY_CARD
            badge_shape.line.color.rgb = COLOR_BORDER_DARK
            badge_shape.line.width = Pt(1.5)

            tf = badge_shape.text_frame
            tf.word_wrap = True
            tf.margin_left = Inches(0.4)
            tf.margin_top = Inches(0.4)
            tf.margin_right = Inches(0.4)

            p = tf.paragraphs[0]
            p.text = "EVERROOT ACADEMY PROFILE"
            p.font.name = FONT_HEADING
            p.font.size = Pt(11)
            p.font.bold = True
            p.font.color.rgb = COLOR_MINT
            p.space_after = Pt(12)

            bullets = [
                ("Founder", "Katelynn Stone (18 yrs K-12, former curriculum consultant & assistant principal)"),
                ("Hybrid Model", "Tue–Thu synchronous online + Friday community inquiry projects"),
                ("Learner Profile", "Neurodivergent focus, foundational reading needs + high critical debate"),
                ("Studios", "Grades 3–5 (Pod A, 4 learners) & Grades 6–8 (Pod B, 5 learners)"),
                ("Key Partners", "15 local community partner organizations for Friday fieldwork")
            ]
            for label, val in bullets:
                p = tf.add_paragraph()
                p.text = f"• {label}: {val}"
                p.font.name = FONT_BODY
                p.font.size = Pt(12)
                p.font.color.rgb = COLOR_WHITE
                p.space_after = Pt(8)

            # Right card: Solution highlights
            right_shape = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(6.8), box_top, Inches(5.733), Inches(3.8))
            right_shape.fill.solid()
            right_shape.fill.fore_color.rgb = COLOR_NAVY_CARD
            right_shape.line.color.rgb = COLOR_EMERALD
            right_shape.line.width = Pt(1.5)

            tf = right_shape.text_frame
            tf.word_wrap = True
            tf.margin_left = Inches(0.4)
            tf.margin_top = Inches(0.4)
            tf.margin_right = Inches(0.4)

            p = tf.paragraphs[0]
            p.text = "DOODLEPAD CONSOLIDATION"
            p.font.name = FONT_HEADING
            p.font.size = Pt(11)
            p.font.bold = True
            p.font.color.rgb = COLOR_EMERALD
            p.space_after = Pt(12)

            sol_bullets = [
                ("Calm Unified OS", "Replaces 6 disconnected tools (Classroom, Meet, Newton, Stripe, Wave, Sheets)"),
                ("Built-in 0–4 Mastery", "No more 20-tab spreadsheets. Continuous growth & reassessments"),
                ("Whiteboard Studio", "Push number lines & sentence frames live; grid view of all student boards"),
                ("Transparent Tuition", "Itemized formulas for military, sibling discounts & supply kits"),
                ("Guardians in the Loop", "Real-time artifact photo view without confusing letter grade stigma")
            ]
            for label, val in sol_bullets:
                p = tf.add_paragraph()
                p.text = f"✓ {label}: {val}"
                p.font.name = FONT_BODY
                p.font.size = Pt(12)
                p.font.color.rgb = COLOR_WHITE
                p.space_after = Pt(8)

        elif data["type"] == "table_cards":
            # Slide 2: 5 Horizontal rows comparing workflows
            start_y = Inches(2.7)
            row_h = Inches(0.8)
            gap = Inches(0.12)

            # Column headers
            header_w1 = Inches(2.5)
            header_w2 = Inches(2.8)
            header_w3 = Inches(6.433)

            hdr_box = slide.shapes.add_textbox(Inches(0.8), Inches(2.35), Inches(11.733), Inches(0.3))
            tf = hdr_box.text_frame
            p = tf.paragraphs[0]
            p.text = "FRAGMENTED WORKFLOW                   CURRENT TOOL STACK                      EVERROOT OPERATIONAL FRICTION"
            p.font.name = FONT_HEADING
            p.font.size = Pt(10)
            p.font.bold = True
            p.font.color.rgb = RGBColor(8, 104, 78)

            for i, (wf, tools, friction) in enumerate(data["rows"]):
                y = start_y + i * (row_h + gap)
                card = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(0.8), y, Inches(11.733), row_h)
                card.fill.solid()
                card.fill.fore_color.rgb = COLOR_CARD_BG
                card.line.color.rgb = COLOR_BORDER_LIGHT
                card.line.width = Pt(1)

                tf = card.text_frame
                tf.word_wrap = True
                tf.margin_left = Inches(0.25)
                tf.margin_top = Inches(0.15)
                tf.margin_right = Inches(0.25)

                p = tf.paragraphs[0]
                p.text = f"• {wf}"
                p.font.name = FONT_HEADING
                p.font.size = Pt(13)
                p.font.bold = True
                p.font.color.rgb = COLOR_NAVY

                p_sub = tf.add_paragraph()
                p_sub.text = f"Tools: {tools}  —  Friction: {friction}"
                p_sub.font.name = FONT_BODY
                p_sub.font.size = Pt(11)
                p_sub.font.color.rgb = COLOR_SLATE_DARK

        elif data["type"] == "grid_4":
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
                p_num.font.color.rgb = RGBColor(8, 104, 78)
                p_num.space_after = Pt(10)

                p_title = tf.add_paragraph()
                p_title.text = step_title
                p_title.font.name = FONT_HEADING
                p_title.font.size = Pt(17)
                p_title.font.bold = True
                p_title.font.color.rgb = COLOR_NAVY
                p_title.space_after = Pt(10)

                p_desc = tf.add_paragraph()
                p_desc.text = step_desc
                p_desc.font.name = FONT_BODY
                p_desc.font.size = Pt(13)
                p_desc.font.color.rgb = COLOR_SLATE_DARK

        # Embed Native PowerPoint Speaker Notes
        notes_slide = slide.notes_slide
        tf_notes = notes_slide.notes_text_frame
        tf_notes.text = data["notes"]

    output_path = "/Users/tamzidazad/Documents/Codebases/doodlepad-microschool/docs/presentations/everroot-pitch-deck.pptx"
    prs.save(output_path)
    print(f"Successfully generated PowerPoint presentation: {output_path}")

if __name__ == "__main__":
    create_everroot_deck()
