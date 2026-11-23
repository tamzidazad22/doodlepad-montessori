#!/usr/bin/env python3
"""
Generate the Everroot Academy Pitch Deck (.pptx)
16:9 Widescreen (13.333 x 7.5 inches)
Doodlepad Tactile Editorial Design System - 8-Slide Exact 1:1 Match Edition to Sage Montessori.
Ultra-crisp, minimalist aesthetic, typography, card shapes, table formatting, and slide structure.
"""

import os
import shutil
import pptx
from pptx import Presentation
from pptx.util import Inches, Pt
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.oxml import parse_xml
from pptx.oxml.ns import nsdecls

# Exact Design Tokens from Sage Montessori presentation
COLOR_NAVY = RGBColor(15, 23, 42)          # #0F172A - Deep Slate / Dark background
COLOR_NAVY_CARD = RGBColor(27, 42, 74)     # #1B2A4A - Dark Card fill
COLOR_EMERALD = RGBColor(11, 101, 79)      # #0B654F - Deep Forest Emerald (light slides kicker/accent)
COLOR_MINT = RGBColor(117, 222, 179)       # #75DEB3 - Light Mint (dark slides kicker/brand)
COLOR_BG_LIGHT = RGBColor(248, 250, 252)   # #F8FAFC - Light slide background
COLOR_BG_MINT = RGBColor(224, 238, 230)    # #E0EEE6 - Mint slide background / Card tint
COLOR_BG_SAND = RGBColor(241, 232, 219)    # #F1E8DB - Warm beige/sand card
COLOR_CARD_WHITE = RGBColor(255, 255, 255) # Clean White Card fill
COLOR_WHITE = RGBColor(255, 255, 255)      # Pure White text
COLOR_SLATE_MUTED = RGBColor(205, 215, 228)# #CDD7E4 - Slate muted (dark slides body)
COLOR_SLATE_DARK = RGBColor(67, 84, 106)   # #43546A - Support text in light slides
COLOR_BORDER_DARK = RGBColor(59, 74, 98)   # #3B4A62 - Divider line in dark slides
COLOR_BORDER_LIGHT = RGBColor(220, 229, 235)# #DCE5EB - Divider line & card border in light slides
COLOR_BLUE_TITLE = RGBColor(47, 95, 154)   # #2F5F9A - Operators card title
COLOR_BROWN_TITLE = RGBColor(136, 88, 33)  # #885821 - Families card title

FONT_FAMILY = "Plus Jakarta Sans"

def ensure_brand_mark(base_dir):
    """Ensures brand_mark.png exists, extracting from source reference if needed."""
    brand_mark_path = os.path.join(base_dir, "brand_mark.png")
    if os.path.exists(brand_mark_path):
        return brand_mark_path
    
    source_pptx = os.path.join(base_dir, "doodlepad-pitch-deck.pptx")
    if os.path.exists(source_pptx):
        prs = Presentation(source_pptx)
        for s in prs.slides[0].shapes:
            if s.shape_type == pptx.enum.shapes.MSO_SHAPE_TYPE.PICTURE:
                with open(brand_mark_path, "wb") as f:
                    f.write(s.image.blob)
                return brand_mark_path
    return None

def create_slide(prs, bg_color):
    """Creates a slide with custom solid background."""
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    slide.background.fill.solid()
    slide.background.fill.fore_color.rgb = bg_color
    return slide

def add_footer(slide, current_slide, total_slides=8, is_dark=False):
    """Adds minimalist rule and bottom branding/pagination matching Sage."""
    divider_color = COLOR_BORDER_DARK if is_dark else COLOR_BORDER_LIGHT
    text_color = COLOR_SLATE_MUTED if is_dark else COLOR_SLATE_DARK
    
    # Divider rule
    div = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, 723900, 6200775, 10744200, 9525)
    div.fill.solid()
    div.fill.fore_color.rgb = divider_color
    div.line.fill.background()
    
    # Left brand
    tb_left = slide.shapes.add_textbox(723900, 6343650, 2381250, 200025)
    tf_left = tb_left.text_frame
    tf_left.word_wrap = False
    tf_left.margin_left = tf_left.margin_right = tf_left.margin_top = tf_left.margin_bottom = 0
    p_left = tf_left.paragraphs[0]
    p_left.text = "Doodlepad"
    p_left.font.name = FONT_FAMILY
    p_left.font.size = Pt(9.75)
    p_left.font.bold = True
    p_left.font.color.rgb = text_color
    
    # Right pagination
    tb_right = slide.shapes.add_textbox(10477500, 6343650, 990600, 200025)
    tf_right = tb_right.text_frame
    tf_right.word_wrap = False
    tf_right.margin_left = tf_right.margin_right = tf_right.margin_top = tf_right.margin_bottom = 0
    p_right = tf_right.paragraphs[0]
    p_right.text = f"{current_slide:02d} / {total_slides:02d}"
    p_right.alignment = PP_ALIGN.RIGHT
    p_right.font.name = FONT_FAMILY
    p_right.font.size = Pt(9.75)
    p_right.font.bold = False
    p_right.font.color.rgb = text_color

def add_header(slide, kicker, title, is_dark=False, kicker_color=None, title_color=None, title_sz=38.25, title_top=838200):
    """Adds top kicker and large title."""
    k_color = kicker_color or (COLOR_MINT if is_dark else COLOR_EMERALD)
    t_color = title_color or (COLOR_WHITE if is_dark else COLOR_NAVY)
    
    # Kicker
    tb_k = slide.shapes.add_textbox(723900, 542925, 10648950, 219075)
    tf_k = tb_k.text_frame
    tf_k.word_wrap = True
    tf_k.margin_left = tf_k.margin_right = tf_k.margin_top = tf_k.margin_bottom = 0
    p_k = tf_k.paragraphs[0]
    p_k.text = kicker
    p_k.font.name = FONT_FAMILY
    p_k.font.size = Pt(11.25)
    p_k.font.bold = True
    p_k.font.color.rgb = k_color
    
    # Title
    tb_t = slide.shapes.add_textbox(723900, title_top, 10744200, 647700)
    tf_t = tb_t.text_frame
    tf_t.word_wrap = True
    tf_t.margin_left = tf_t.margin_right = tf_t.margin_top = tf_t.margin_bottom = 0
    p_t = tf_t.paragraphs[0]
    p_t.text = title
    p_t.font.name = FONT_FAMILY
    p_t.font.size = Pt(title_sz)
    p_t.font.bold = True
    p_t.font.color.rgb = t_color

def add_card(slide, left, top, width, height, fill_color, border_color=None):
    """Adds a rounded rectangle card with optional border."""
    card = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, left, top, width, height)
    card.fill.solid()
    card.fill.fore_color.rgb = fill_color
    if border_color:
        card.line.color.rgb = border_color
        card.line.width = 9525
    else:
        card.line.fill.background()
    return card

def add_bullet_list(slide, left, top, width, height, items, font_sz=17.25, color=COLOR_NAVY, space_after_pt=16):
    """Adds a clean bulleted list matching the Sage DrawingML styling."""
    tb = slide.shapes.add_textbox(left, top, width, height)
    tf = tb.text_frame
    tf.word_wrap = True
    tf.margin_left = tf.margin_right = tf.margin_top = tf.margin_bottom = 0
    
    for idx, item in enumerate(items):
        p = tf.paragraphs[0] if idx == 0 else tf.add_paragraph()
        pPr = p._p.get_or_add_pPr()
        pPr.append(parse_xml(f'<a:buChar {nsdecls("a")} char="•"/>'))
        pPr.append(parse_xml(f'<a:spcAft {nsdecls("a")}><a:spcPts val="{int(space_after_pt * 100)}"/></a:spcAft>'))
        pPr.set('marL', '241300')
        pPr.set('indent', '-152400')
        pPr.set('algn', 'l')
        
        r = p.add_run()
        r.text = item
        r.font.name = FONT_FAMILY
        r.font.size = Pt(font_sz)
        r.font.bold = False
        r.font.color.rgb = color
    return tb

def set_cell_borders(cell, border_color="DCE5EB", width="9525"):
    """Applies exact openxml cell borders."""
    tcPr = cell._tc.get_or_add_tcPr()
    for border_name in ['lnL', 'lnR', 'lnT', 'lnB']:
        ln = parse_xml(f'<a:{border_name} {nsdecls("a")} w="{width}"><a:solidFill><a:srgbClr val="{border_color}"/></a:solidFill><a:prstDash val="solid"/></a:{border_name}>')
        tcPr.append(ln)

def create_everroot_deck():
    prs = Presentation()
    prs.slide_width = 12192000
    prs.slide_height = 6858000
    
    base_dir = os.path.dirname(os.path.abspath(__file__))
    brand_mark_path = ensure_brand_mark(base_dir)

    # =========================================================================
    # SLIDE 1: Cover (Dark Navy)
    # =========================================================================
    s1 = create_slide(prs, COLOR_NAVY)
    
    # Header: Doodlepad
    tb_h = s1.shapes.add_textbox(723900, 714375, 4524375, 400050)
    tf_h = tb_h.text_frame
    tf_h.margin_left = tf_h.margin_right = tf_h.margin_top = tf_h.margin_bottom = 0
    p_h = tf_h.paragraphs[0]
    p_h.text = "Doodlepad"
    p_h.font.name = FONT_FAMILY
    p_h.font.size = Pt(23.25)
    p_h.font.bold = True
    p_h.font.color.rgb = COLOR_MINT
    
    # Title lines (3 distinct stacked auto-shapes matching Sage)
    title_lines = [
        ("The Composable Operating System", 1828800),
        ("for Modern Microschools", 2495550),
        ("& Hybrid Studios", 3162300)
    ]
    for text, top_pos in title_lines:
        tb_t = s1.shapes.add_textbox(704850, top_pos, 7258050, 790575)
        tf_t = tb_t.text_frame
        tf_t.margin_left = tf_t.margin_right = tf_t.margin_top = tf_t.margin_bottom = 0
        p_t = tf_t.paragraphs[0]
        p_t.text = text
        p_t.font.name = FONT_FAMILY
        p_t.font.size = Pt(40.0)
        p_t.font.bold = True
        p_t.font.color.rgb = COLOR_WHITE
        
    # Subtitle
    tb_sub1 = s1.shapes.add_textbox(733425, 4476750, 6667500, 342900)
    tf_sub1 = tb_sub1.text_frame
    tf_sub1.margin_left = tf_sub1.margin_right = tf_sub1.margin_top = tf_sub1.margin_bottom = 0
    p_sub1 = tf_sub1.paragraphs[0]
    p_sub1.text = "Demo for Everroot Academy"
    p_sub1.font.name = FONT_FAMILY
    p_sub1.font.size = Pt(18.0)
    p_sub1.font.bold = False
    p_sub1.font.color.rgb = COLOR_SLATE_MUTED
    
    tb_sub2 = s1.shapes.add_textbox(733425, 4810125, 6286500, 342900)
    tf_sub2 = tb_sub2.text_frame
    tf_sub2.margin_left = tf_sub2.margin_right = tf_sub2.margin_top = tf_sub2.margin_bottom = 0
    p_sub2 = tf_sub2.paragraphs[0]
    p_sub2.text = "and prospective microschool operators."
    p_sub2.font.name = FONT_FAMILY
    p_sub2.font.size = Pt(18.0)
    p_sub2.font.bold = False
    p_sub2.font.color.rgb = COLOR_SLATE_MUTED

    # Right brand mat
    add_card(s1, 8086725, 1266825, 3381375, 3886200, COLOR_BG_MINT)
    if brand_mark_path and os.path.exists(brand_mark_path):
        s1.shapes.add_picture(brand_mark_path, 8743950, 2133600, 2095500, 2095500)
        
    # Bottom divider
    div = s1.shapes.add_shape(MSO_SHAPE.RECTANGLE, 723900, 6200775, 10744200, 9525)
    div.fill.solid()
    div.fill.fore_color.rgb = COLOR_BORDER_DARK
    div.line.fill.background()

    s1.notes_slide.notes_text_frame.text = (
        "Open with Everroot Academy's day-to-day operations. Show how Katelynn and guides can run multi-age classrooms, "
        "decoupled tutoring, whiteboard sessions, and family updates in one composable workspace.\n\n"
        "Key Takeaway: Doodlepad provides a calm, composable operating system where modern microschools activate only the modules they need."
    )

    # =========================================================================
    # SLIDE 2: The fragmentation crisis (Light)
    # =========================================================================
    s2 = create_slide(prs, COLOR_BG_LIGHT)
    add_header(s2, "The fragmentation crisis", "One school. 5 disconnected tools.")
    
    # Left Table (6 rows x 2 cols)
    t_shape = s2.shapes.add_table(6, 2, 723900, 2076450, 7048500, 3143250)
    table = t_shape.table
    table.columns[0].width = 3295650
    table.columns[1].width = 3752850
    
    table_data = [
        ("Workflow", "Example tools"),
        ("Parent communication", "Newton by Kaipod"),
        ("Tuition & invoicing", "Stripe"),
        ("Interactive whiteboard", "whiteboard.chat"),
        ("Synchronous classes", "Google Classroom & Meet"),
        ("Progress & gradebook", "20-tab spreadsheet")
    ]
    
    row_height = 3143250 // 6
    for r_idx, (col0_text, col1_text) in enumerate(table_data):
        table.rows[r_idx].height = row_height
        is_hdr = (r_idx == 0)
        
        # Cell 0
        c0 = table.cell(r_idx, 0)
        c0.margin_left = 219075
        c0.margin_right = 133350
        c0.margin_top = 66675
        c0.margin_bottom = 66675
        c0.vertical_anchor = MSO_ANCHOR.MIDDLE
        c0.fill.solid()
        c0.fill.fore_color.rgb = COLOR_NAVY if is_hdr else COLOR_CARD_WHITE
        p0 = c0.text_frame.paragraphs[0]
        p0.text = col0_text
        p0.font.name = FONT_FAMILY
        p0.font.size = Pt(12.0 if is_hdr else 15.0)
        p0.font.bold = True
        p0.font.color.rgb = COLOR_WHITE if is_hdr else COLOR_NAVY
        set_cell_borders(c0, "0F172A" if is_hdr else "DCE5EB")
        
        # Cell 1
        c1 = table.cell(r_idx, 1)
        c1.margin_left = 219075
        c1.margin_right = 133350
        c1.margin_top = 66675
        c1.margin_bottom = 66675
        c1.vertical_anchor = MSO_ANCHOR.MIDDLE
        c1.fill.solid()
        c1.fill.fore_color.rgb = COLOR_NAVY if is_hdr else COLOR_CARD_WHITE
        p1 = c1.text_frame.paragraphs[0]
        p1.text = col1_text
        p1.font.name = FONT_FAMILY
        p1.font.size = Pt(12.0 if is_hdr else 15.0)
        p1.font.bold = True if is_hdr else False
        p1.font.color.rgb = COLOR_WHITE if is_hdr else COLOR_SLATE_DARK
        set_cell_borders(c1, "0F172A" if is_hdr else "DCE5EB")

    # Right Card: Administrative drain
    add_card(s2, 8067675, 2076450, 3400425, 3143250, COLOR_BG_SAND)
    
    tb_drain_t = s2.shapes.add_textbox(8324850, 2390775, 2905125, 428625)
    tf_drain_t = tb_drain_t.text_frame
    tf_drain_t.margin_left = tf_drain_t.margin_right = tf_drain_t.margin_top = tf_drain_t.margin_bottom = 0
    p_drain_t = tf_drain_t.paragraphs[0]
    p_drain_t.text = "Administrative drain"
    p_drain_t.font.name = FONT_FAMILY
    p_drain_t.font.size = Pt(22.0)
    p_drain_t.font.bold = True
    p_drain_t.font.color.rgb = COLOR_NAVY
    
    tb_drain_b = s2.shapes.add_textbox(8324850, 3000375, 2752725, 1362075)
    tf_drain_b = tb_drain_b.text_frame
    tf_drain_b.word_wrap = True
    tf_drain_b.margin_left = tf_drain_b.margin_right = tf_drain_b.margin_top = tf_drain_b.margin_bottom = 0
    p_drain_b = tf_drain_b.paragraphs[0]
    p_drain_b.text = "Copying data across five disconnected tools steals hours from students and curriculum every week."
    p_drain_b.font.name = FONT_FAMILY
    p_drain_b.font.size = Pt(16.5)
    p_drain_b.font.bold = False
    p_drain_b.font.color.rgb = COLOR_SLATE_DARK

    add_footer(s2, 2, 8, is_dark=False)
    s2.notes_slide.notes_text_frame.text = (
        "Walk through Everroot's current tool stack. When a student completes work in whiteboard.chat, someone copies notes into Google Classroom, "
        "tracks tuition in Stripe, and logs mastery in a 20-tab spreadsheet. Ask Katelynn where Everroot experiences the most double entry today.\n\n"
        "Key Takeaway: Disconnected point solutions force guides to spend hours copying data instead of mentoring students."
    )

    # =========================================================================
    # SLIDE 3: The unified solution (Light)
    # =========================================================================
    s3 = create_slide(prs, COLOR_BG_LIGHT)
    add_header(s3, "The unified solution", "One platform for the way you teach")
    
    # Subtitle
    tb_s3_sub = s3.shapes.add_textbox(733425, 1571625, 10715625, 400050)
    tf_s3_sub = tb_s3_sub.text_frame
    tf_s3_sub.margin_left = tf_s3_sub.margin_right = tf_s3_sub.margin_top = tf_s3_sub.margin_bottom = 0
    p_s3_sub = tf_s3_sub.paragraphs[0]
    p_s3_sub.text = "Built for independent, hybrid, and multi-age learning."
    p_s3_sub.font.name = FONT_FAMILY
    p_s3_sub.font.size = Pt(16.5)
    p_s3_sub.font.color.rgb = COLOR_SLATE_DARK

    # 3 White Rounded Cards (Operators, Guides, Families)
    cards_data = [
        ("Operators", "Manage enrollment, tuition, and guardian communications.", COLOR_BLUE_TITLE, 723900, 962025, 971550),
        ("Guides", "Lead multi-age inquiry, run whiteboards, and track mastery.", COLOR_EMERALD, 4371975, 4610100, 4619625),
        ("Families", "View living portfolios, pay clear invoices, and get school updates.", COLOR_BROWN_TITLE, 8020050, 8258175, 8267700)
    ]
    for role, desc, title_col, c_left, t_left, b_left in cards_data:
        add_card(s3, c_left, 2438400, 3448050, 1990725, COLOR_CARD_WHITE, COLOR_BORDER_LIGHT)
        
        tb_r = s3.shapes.add_textbox(t_left, 2714625, 2933700, 485775)
        tf_r = tb_r.text_frame
        tf_r.margin_left = tf_r.margin_right = tf_r.margin_top = tf_r.margin_bottom = 0
        pr = tf_r.paragraphs[0]
        pr.text = role
        pr.font.name = FONT_FAMILY
        pr.font.size = Pt(24.75)
        pr.font.bold = True
        pr.font.color.rgb = title_col
        
        tb_d = s3.shapes.add_textbox(b_left, 3371850, 2905125, 809625)
        tf_d = tb_d.text_frame
        tf_d.word_wrap = True
        tf_d.margin_left = tf_d.margin_right = tf_d.margin_top = tf_d.margin_bottom = 0
        pd = tf_d.paragraphs[0]
        pd.text = desc
        pd.font.name = FONT_FAMILY
        pd.font.size = Pt(17.25)
        pd.font.color.rgb = COLOR_SLATE_DARK

    # Bottom Full-Width Mint Banner
    add_card(s3, 723900, 4733925, 10744200, 790575, COLOR_BG_MINT)
    tb_banner = s3.shapes.add_textbox(952500, 4905375, 10287000, 438150)
    tf_banner = tb_banner.text_frame
    tf_banner.margin_left = tf_banner.margin_right = tf_banner.margin_top = tf_banner.margin_bottom = 0
    pb = tf_banner.paragraphs[0]
    pb.text = "All three work from the same student record."
    pb.font.name = FONT_FAMILY
    pb.font.size = Pt(19.5)
    pb.font.bold = True
    pb.font.color.rgb = COLOR_EMERALD

    add_footer(s3, 3, 8, is_dark=False)
    s3.notes_slide.notes_text_frame.text = (
        "Follow one Everroot student from enrollment to studio inquiry and family progress sharing. "
        "Show how operators, guides, and families all operate from one live student record.\n\n"
        "Key Takeaway: Doodlepad unifies the three core school constituencies around a single source of truth."
    )

    # =========================================================================
    # SLIDE 4: Advantage 1 / Architectural customization (Light)
    # =========================================================================
    s4 = create_slide(prs, COLOR_BG_LIGHT)
    add_header(s4, "Advantage 1  /  Architectural customization", "Configure the school you actually run")

    # Left: 3 Stacked White Rounded Cards
    left_cards = [
        ("Multi-age groups", "Group learners across Grades 3–5 and 6–8.", 2038350, 2162175, 2514600),
        ("Decoupled tutoring", "Target foundational skills without separating age peers.", 3114675, 3238500, 3590925),
        ("Transparent fees", "Clear tuition math with military and sibling discounts.", 4191000, 4314825, 4667250)
    ]
    for c_title, c_desc, c_top, t_top, b_top in left_cards:
        add_card(s4, 723900, c_top, 6848475, 914400, COLOR_CARD_WHITE, COLOR_BORDER_LIGHT)
        
        tb_ct = s4.shapes.add_textbox(962025, t_top, 6315075, 323850)
        tf_ct = tb_ct.text_frame
        tf_ct.margin_left = tf_ct.margin_right = tf_ct.margin_top = tf_ct.margin_bottom = 0
        pct = tf_ct.paragraphs[0]
        pct.text = c_title
        pct.font.name = FONT_FAMILY
        pct.font.size = Pt(18.75)
        pct.font.bold = True
        pct.font.color.rgb = COLOR_NAVY
        
        tb_cb = s4.shapes.add_textbox(962025, b_top, 6315075, 285750)
        tf_cb = tb_cb.text_frame
        tf_cb.margin_left = tf_cb.margin_right = tf_cb.margin_top = tf_cb.margin_bottom = 0
        pcb = tf_cb.paragraphs[0]
        pcb.text = c_desc
        pcb.font.name = FONT_FAMILY
        pcb.font.size = Pt(14.25)
        pcb.font.color.rgb = COLOR_SLATE_DARK

    # Right: Mint Rounded Card (Studio structure)
    add_card(s4, 7848600, 2038350, 3619500, 3067050, COLOR_BG_MINT)
    
    tb_st = s4.shapes.add_textbox(8115300, 2314575, 3076575, 400050)
    tf_st = tb_st.text_frame
    tf_st.margin_left = tf_st.margin_right = tf_st.margin_top = tf_st.margin_bottom = 0
    pst = tf_st.paragraphs[0]
    pst.text = "Studio structure"
    pst.font.name = FONT_FAMILY
    pst.font.size = Pt(21.75)
    pst.font.bold = True
    pst.font.color.rgb = COLOR_EMERALD

    studio_bullets = [
        "Multi-age inquiry",
        "Skill-level tutoring",
        "Friday community field quests"
    ]
    add_bullet_list(s4, 8115300, 3009900, 2924175, 1695450, studio_bullets, font_sz=18.75, color=COLOR_NAVY, space_after_pt=18)

    add_footer(s4, 4, 8, is_dark=False)
    s4.notes_slide.notes_text_frame.text = (
        "Demonstrate Everroot's exact multi-age cohorts (Grades 3–5 and 6–8) and decoupled tutoring structure. "
        "Show how tuition accommodates military and sibling discounts natively without manual spreadsheet calculations.\n\n"
        "Key Takeaway: Doodlepad molds to Everroot's progressive studio structure, not the other way around."
    )

    # =========================================================================
    # SLIDE 5: Advantage 2 / Tool consolidation (Dark Navy)
    # =========================================================================
    s5 = create_slide(prs, COLOR_NAVY)
    add_header(s5, "Advantage 2  /  Tool consolidation", "Composable modules. One dashboard.", is_dark=True, title_top=857250)

    # Left Navy Card
    add_card(s5, 723900, 2038350, 3552825, 3500000, COLOR_NAVY_CARD, COLOR_BORDER_DARK)
    
    tb_op = s5.shapes.add_textbox(952500, 2650000, 3095625, 600000)
    tf_op = tb_op.text_frame
    tf_op.margin_left = tf_op.margin_right = tf_op.margin_top = tf_op.margin_bottom = 0
    pop = tf_op.paragraphs[0]
    pop.text = "One platform"
    pop.font.name = FONT_FAMILY
    pop.font.size = Pt(36.0)
    pop.font.bold = True
    pop.font.color.rgb = COLOR_WHITE
    
    tb_for = s5.shapes.add_textbox(952500, 3350000, 3095625, 300000)
    tf_for = tb_for.text_frame
    tf_for.margin_left = tf_for.margin_right = tf_for.margin_top = tf_for.margin_bottom = 0
    pfor = tf_for.paragraphs[0]
    pfor.text = "for"
    pfor.font.name = FONT_FAMILY
    pfor.font.size = Pt(16.0)
    pfor.font.color.rgb = COLOR_SLATE_MUTED

    tb_cso = s5.shapes.add_textbox(952500, 3750000, 3095625, 600000)
    tf_cso = tb_cso.text_frame
    tf_cso.margin_left = tf_cso.margin_right = tf_cso.margin_top = tf_cso.margin_bottom = 0
    pcso = tf_cso.paragraphs[0]
    pcso.text = "Core studio operations"
    pcso.font.name = FONT_FAMILY
    pcso.font.size = Pt(22.0)
    pcso.font.bold = True
    pcso.font.color.rgb = COLOR_MINT

    # Right: Clean numbered list with horizontal dividers between each item
    modules = [
        "Mastery gradebook & skill rubrics",
        "Interactive whiteboard with student grid",
        "Weekly inquiry quests & curriculum",
        "Living student portfolios & artifacts",
        "Tuition, proration & invoice sorting",
        "Family portal, feed & newsletters",
        "Digital enrollment & custom forms",
        "Multi-age scheduling & attendance"
    ]
    
    row_h = 437500
    start_y = 2038350
    
    # 9 horizontal dividers (top of row 0 through bottom of row 7)
    for i in range(len(modules) + 1):
        div_y = start_y + i * row_h
        d = s5.shapes.add_shape(MSO_SHAPE.RECTANGLE, 4610100, div_y, 6858000, 9525)
        d.fill.solid()
        d.fill.fore_color.rgb = COLOR_BORDER_DARK
        d.line.fill.background()

    # Number + Module Title
    for idx, mod in enumerate(modules):
        item_top = start_y + idx * row_h
        
        # Number
        tb_num = s5.shapes.add_textbox(4638675, item_top + 45000, 581025, 330000)
        tf_num = tb_num.text_frame
        tf_num.margin_left = tf_num.margin_right = tf_num.margin_top = tf_num.margin_bottom = 0
        pnum = tf_num.paragraphs[0]
        pnum.text = f"{idx+1:02d}"
        pnum.font.name = FONT_FAMILY
        pnum.font.size = Pt(12.5)
        pnum.font.bold = True
        pnum.font.color.rgb = COLOR_MINT
        
        # Title
        tb_m = s5.shapes.add_textbox(5248275, item_top + 25000, 6172200, 360000)
        tf_m = tb_m.text_frame
        tf_m.word_wrap = False
        tf_m.margin_left = tf_m.margin_right = tf_m.margin_top = tf_m.margin_bottom = 0
        pm = tf_m.paragraphs[0]
        pm.text = mod
        pm.font.name = FONT_FAMILY
        pm.font.size = Pt(15.5)
        pm.font.bold = True
        pm.font.color.rgb = COLOR_WHITE

    add_footer(s5, 5, 8, is_dark=True)
    s5.notes_slide.notes_text_frame.text = (
        "Highlight how Doodlepad's composable modules replace 5+ separate subscriptions with one dashboard. "
        "Emphasize that Everroot can toggle on only what they need today—such as the mastery gradebook and interactive whiteboard—"
        "and add modules as they scale.\n\n"
        "Key Takeaway: Everroot gets all 8 essential studio modules under one cohesive roof without software bloat."
    )

    # =========================================================================
    # SLIDE 6: Advantage 3 / Mastery & time back (Light)
    # =========================================================================
    s6 = create_slide(prs, COLOR_BG_LIGHT)
    add_header(s6, "Advantage 3  /  Mastery & time back", "Replace the 20-tab spreadsheet")

    # Left White Card (Mastery-based progress)
    add_card(s6, 723900, 2066925, 6496050, 3238500, COLOR_CARD_WHITE, COLOR_BORDER_LIGHT)
    
    tb_m_title = s6.shapes.add_textbox(971550, 2343150, 5981700, 457200)
    tf_m_title = tb_m_title.text_frame
    tf_m_title.margin_left = tf_m_title.margin_right = tf_m_title.margin_top = tf_m_title.margin_bottom = 0
    pm_title = tf_m_title.paragraphs[0]
    pm_title.text = "Mastery-based progress"
    pm_title.font.name = FONT_FAMILY
    pm_title.font.size = Pt(23.25)
    pm_title.font.bold = True
    pm_title.font.color.rgb = COLOR_NAVY

    mastery_bullets = [
        "0–4 skill proficiency ratings",
        "Work screenshots & multi-attempt history",
        "Instant parent-ready progress summaries"
    ]
    add_bullet_list(s6, 962025, 3000000, 5857875, 1650000, mastery_bullets, font_sz=17.25, color=COLOR_NAVY, space_after_pt=18)

    tb_m_sub = s6.shapes.add_textbox(971550, 4810125, 5981700, 247650)
    tf_m_sub = tb_m_sub.text_frame
    tf_m_sub.margin_left = tf_m_sub.margin_right = tf_m_sub.margin_top = tf_m_sub.margin_bottom = 0
    pm_sub = tf_m_sub.paragraphs[0]
    pm_sub.text = "Parents see growth trajectories instead of letter grades."
    pm_sub.font.name = FONT_FAMILY
    pm_sub.font.size = Pt(13.0)
    pm_sub.font.color.rgb = COLOR_SLATE_DARK

    # Right Mint Card (Stat Card)
    add_card(s6, 7448550, 2066925, 4019550, 3238500, COLOR_BG_MINT)
    
    tb_stat_l = s6.shapes.add_textbox(7715250, 2381250, 3476625, 295275)
    tf_stat_l = tb_stat_l.text_frame
    tf_stat_l.margin_left = tf_stat_l.margin_right = tf_stat_l.margin_top = tf_stat_l.margin_bottom = 0
    pstat_l = tf_stat_l.paragraphs[0]
    pstat_l.text = "Founder time back"
    pstat_l.font.name = FONT_FAMILY
    pstat_l.font.size = Pt(15.0)
    pstat_l.font.bold = True
    pstat_l.font.color.rgb = COLOR_EMERALD

    tb_stat_num = s6.shapes.add_textbox(7667625, 2781300, 3524250, 1133475)
    tf_stat_num = tb_stat_num.text_frame
    tf_stat_num.margin_left = tf_stat_num.margin_right = tf_stat_num.margin_top = tf_stat_num.margin_bottom = 0
    pstat_num = tf_stat_num.paragraphs[0]
    pstat_num.text = "10+"
    pstat_num.font.name = FONT_FAMILY
    pstat_num.font.size = Pt(72.0)
    pstat_num.font.bold = True
    pstat_num.font.color.rgb = COLOR_EMERALD

    tb_stat_txt = s6.shapes.add_textbox(7724775, 3990975, 3476625, 390525)
    tf_stat_txt = tb_stat_txt.text_frame
    tf_stat_txt.margin_left = tf_stat_txt.margin_right = tf_stat_txt.margin_top = tf_stat_txt.margin_bottom = 0
    pstat_txt = tf_stat_txt.paragraphs[0]
    pstat_txt.text = "hours back per week"
    pstat_txt.font.name = FONT_FAMILY
    pstat_txt.font.size = Pt(20.25)
    pstat_txt.font.bold = True
    pstat_txt.font.color.rgb = COLOR_NAVY

    add_footer(s6, 6, 8, is_dark=False)
    s6.notes_slide.notes_text_frame.text = (
        "Show the mastery gradebook with 0–4 proficiency ratings and artifact uploads replacing traditional letter grades and chaotic spreadsheets. "
        "Contrast manual admin with 10+ hours saved per week for guides and leadership.\n\n"
        "Key Takeaway: Transparent mastery tracking saves 10+ hours weekly while giving parents crystal-clear learning progress."
    )

    # =========================================================================
    # SLIDE 7: Live experience / Everroot Academy pilot (Light)
    # =========================================================================
    s7 = create_slide(prs, COLOR_BG_MINT)
    add_header(s7, "Live experience  /  Everroot Academy pilot", "Set up an Everroot studio live")

    # 3 White Rounded Cards (STEP 1, STEP 2, STEP 3)
    steps_data = [
        ("STEP 1", "Studio setup", "Configure multi-age cohorts and inquiry themes on demand.", 723900, 962025),
        ("STEP 2", "Interactive studio", "Experience the live whiteboard grid and mastery rubrics.", 4371975, 4610100),
        ("STEP 3", "Family invitations", "Show how parents see portfolios and tuition invoices.", 8020050, 8258175)
    ]
    for step_num, step_title, step_desc, card_left, text_left in steps_data:
        add_card(s7, card_left, 2343150, 3448050, 2228850, COLOR_CARD_WHITE, COLOR_BORDER_LIGHT)
        
        # Step label
        tb_sn = s7.shapes.add_textbox(text_left, 2600325, 2914650, 238125)
        tf_sn = tb_sn.text_frame
        tf_sn.margin_left = tf_sn.margin_right = tf_sn.margin_top = tf_sn.margin_bottom = 0
        psn = tf_sn.paragraphs[0]
        psn.text = step_num
        psn.font.name = FONT_FAMILY
        psn.font.size = Pt(11.25)
        psn.font.bold = True
        psn.font.color.rgb = COLOR_EMERALD
        
        # Step title
        tb_st = s7.shapes.add_textbox(text_left, 3067050, 2943225, 409575)
        tf_st = tb_st.text_frame
        tf_st.margin_left = tf_st.margin_right = tf_st.margin_top = tf_st.margin_bottom = 0
        pst = tf_st.paragraphs[0]
        pst.text = step_title
        pst.font.name = FONT_FAMILY
        pst.font.size = Pt(18.75)
        pst.font.bold = True
        pst.font.color.rgb = COLOR_NAVY
        
        # Step description
        tb_sd = s7.shapes.add_textbox(text_left, 3676650, 2943225, 657225)
        tf_sd = tb_sd.text_frame
        tf_sd.word_wrap = True
        tf_sd.margin_left = tf_sd.margin_right = tf_sd.margin_top = tf_sd.margin_bottom = 0
        psd = tf_sd.paragraphs[0]
        psd.text = step_desc
        psd.font.name = FONT_FAMILY
        psd.font.size = Pt(14.25)
        psd.font.color.rgb = COLOR_SLATE_DARK

    # Bottom Callout Text
    tb_bottom = s7.shapes.add_textbox(723900, 4972050, 10744200, 419100)
    tf_bottom = tb_bottom.text_frame
    tf_bottom.margin_left = tf_bottom.margin_right = tf_bottom.margin_top = tf_bottom.margin_bottom = 0
    pb = tf_bottom.paragraphs[0]
    pb.text = "The demo follows Everroot from studio setup through family onboarding."
    pb.font.name = FONT_FAMILY
    pb.font.size = Pt(16.5)
    pb.font.bold = True
    pb.font.color.rgb = COLOR_EMERALD

    add_footer(s7, 7, 8, is_dark=False)
    s7.notes_slide.notes_text_frame.text = (
        "Walk Katelynn through a live studio setup, launch an interactive whiteboard quest with the live student grid, "
        "and preview the family portal experience.\n\n"
        "Key Takeaway: In 15 minutes, Everroot can configure a studio, run a class, and invite parents seamlessly."
    )

    # =========================================================================
    # SLIDE 8: Next steps / Pilot with one studio (Dark Navy)
    # =========================================================================
    s8 = create_slide(prs, COLOR_NAVY)
    add_header(s8, "Next steps", "Pilot with Everroot Academy", is_dark=True, title_sz=46.5, title_top=952500)

    # Left: One-studio kickoff
    tb_kick = s8.shapes.add_textbox(723900, 2009775, 4381500, 495300)
    tf_kick = tb_kick.text_frame
    tf_kick.margin_left = tf_kick.margin_right = tf_kick.margin_top = tf_kick.margin_bottom = 0
    pkick = tf_kick.paragraphs[0]
    pkick.text = "One-studio kickoff"
    pkick.font.name = FONT_FAMILY
    pkick.font.size = Pt(21.75)
    pkick.font.bold = True
    pkick.font.color.rgb = COLOR_SLATE_MUTED

    # Right: 3 items separated by divider lines
    next_steps = [
        ("Choose core modules to test", "Start with gradebook, whiteboard, or billing.", 2143125, 2276475, 2695575),
        ("Agree on workflows and success measures", "Track time saved and parent feedback.", 3257550, 3390900, 3810000),
        ("Schedule the kickoff", "Set a date with Katelynn and the teaching team.", 4371975, 4505325, 4924425)
    ]
    for step_t, step_sub, div_y, t_y, b_y in next_steps:
        # Divider line
        div = s8.shapes.add_shape(MSO_SHAPE.RECTANGLE, 5381625, div_y, 6086475, 9525)
        div.fill.solid()
        div.fill.fore_color.rgb = COLOR_BORDER_DARK
        div.line.fill.background()
        
        # Title
        tb_t = s8.shapes.add_textbox(5381625, t_y, 6086475, 419100)
        tf_t = tb_t.text_frame
        tf_t.margin_left = tf_t.margin_right = tf_t.margin_top = tf_t.margin_bottom = 0
        pt = tf_t.paragraphs[0]
        pt.text = step_t
        pt.font.name = FONT_FAMILY
        pt.font.size = Pt(18.75)
        pt.font.bold = True
        pt.font.color.rgb = COLOR_WHITE
        
        # Subtext
        tb_s = s8.shapes.add_textbox(5381625, b_y, 6086475, 342900)
        tf_s = tb_s.text_frame
        tf_s.margin_left = tf_s.margin_right = tf_s.margin_top = tf_s.margin_bottom = 0
        ps = tf_s.paragraphs[0]
        ps.text = step_sub
        ps.font.name = FONT_FAMILY
        ps.font.size = Pt(15.0)
        ps.font.bold = False
        ps.font.color.rgb = COLOR_SLATE_MUTED

    add_footer(s8, 8, 8, is_dark=True)
    s8.notes_slide.notes_text_frame.text = (
        "Propose a single studio pilot for Everroot Academy. Align on the initial core modules (e.g., mastery gradebook and whiteboard), "
        "identify success measures (time saved, guide satisfaction), and schedule the onboarding date with Katelynn and team.\n\n"
        "Key Takeaway: A low-risk, one-studio pilot lets Everroot validate time savings firsthand before broader rollout."
    )

    # Save output PPTX
    output_pptx = os.path.join(base_dir, "everroot-pitch-deck.pptx")
    prs.save(output_pptx)
    print(f"Generated {output_pptx} successfully ({len(prs.slides)} slides).")

    # Also copy to brain artifact path if requested
    artifact_path = "/Users/tamzidazad/.gemini/antigravity/brain/1a45541a-54e7-48e0-b8df-140530ee9838/everroot-pitch-deck.pptx"
    try:
        os.makedirs(os.path.dirname(artifact_path), exist_ok=True)
        shutil.copyfile(output_pptx, artifact_path)
        print(f"Copied to artifact path: {artifact_path}")
    except Exception as e:
        print(f"Could not copy to artifact path: {e}")

if __name__ == "__main__":
    create_everroot_deck()
