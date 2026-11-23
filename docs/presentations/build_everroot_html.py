#!/usr/bin/env python3
"""
Builds the standalone, interactive HTML presentation for Everroot Academy:
docs/presentations/everroot-pitch-deck.html
5-Slide Composable Modules Edition (Crisp, scannable, punchy bullet points)
"""

import os

def build_html():
    source_html_path = "/Users/tamzidazad/Documents/Codebases/doodlepad-microschool/docs/presentations/doodlepad-pitch-deck.html"
    output_html_path = "/Users/tamzidazad/Documents/Codebases/doodlepad-microschool/docs/presentations/everroot-pitch-deck.html"

    with open(source_html_path, "r", encoding="utf-8") as f:
        src = f.read()

    font_start = src.find("@font-face {")
    font_end = src.find("}", font_start) + 1
    font_face_css = src[font_start:font_end]

    html_content = f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#0f172a">
<title>Doodlepad for Everroot Academy | Pitch Deck</title>
<style>
{font_face_css}
:root {{
  color-scheme: dark;
  --navy: #0f172a;
  --emerald: #10b981;
  --emerald-dark: #08684e;
  --emerald-tint: #e0eee6;
  --ink: #f8fafc;
  --muted: #aab7ca;
  --rule: #35425a;
  --card-dark: #1b263b;
  font-family: "Plus Jakarta Sans", system-ui, sans-serif;
}}
* {{ box-sizing: border-box; }}
body {{ margin: 0; background: #080e1b; color: var(--ink); font-family: inherit; }}
button {{ font: inherit; }}
[hidden] {{ display: none !important; }}

.deck {{
  width: min(100% - 3rem, 1280px, max(830px, calc((100svh - 124px) * 1.85)));
  margin: auto;
  min-height: 100svh;
  display: grid;
  grid-template-rows: auto 1fr auto;
  align-items: center;
  padding: 0.8rem 0;
}}

.masthead, .navigation {{
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}}
.masthead {{ min-height: 52px; }}
.brand {{
  display: inline-flex;
  align-items: center;
  gap: .55rem;
  font-size: 1.05rem;
  font-weight: 800;
  letter-spacing: -.045em;
  color: #fff;
}}
.brand svg {{ width: 26px; height: 24px; }}
.context, .label, .position {{
  font-size: .69rem;
  font-weight: 800;
  letter-spacing: .15em;
  text-transform: uppercase;
}}
.context {{ color: var(--muted); text-align: right; }}

.stage {{ container-type: inline-size; }}
.slide {{
  --paper: var(--navy);
  --text: var(--ink);
  --support: #b5c1d3;
  --line: var(--rule);
  --accent: #65e8b8;
  position: relative;
  isolation: isolate;
  min-height: 55cqi;
  display: flex;
  flex-direction: column;
  justify-content: center;
  padding: 4.2cqi 5.2cqi;
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: 1rem;
  color: var(--text);
  background: var(--paper);
}}

.slide.light {{
  --paper: #f8fafc;
  --text: #0f172a;
  --support: #43546a;
  --line: #d8e2ed;
  --accent: #08684e;
}}

.slide.tint {{
  --paper: var(--emerald-tint);
  --text: #0f172a;
  --support: #334155;
  --line: #cbd5e1;
  --accent: #08684e;
}}

.split {{
  display: grid;
  grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr);
  align-items: center;
  gap: 4cqi;
}}

.label {{
  margin: 0 0 1rem;
  color: var(--accent);
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
}}
h1, h2, p {{ margin: 0; }}
h1, h2 {{
  font-size: clamp(1.85rem, 4cqi, 3.4rem);
  letter-spacing: -.045em;
  line-height: 1.12;
  font-weight: 800;
  text-wrap: balance;
}}
h2:focus, h1:focus {{ outline: none; }}

.cover {{
  background: radial-gradient(ellipse at 85% 34%, #1e3a5f, transparent 65%), var(--paper);
}}
.cover .label {{
  text-transform: uppercase;
  font-size: .8rem;
  letter-spacing: .12em;
  color: var(--accent);
}}
.lead {{
  margin-top: 0.8rem;
  max-width: 58ch;
  font-size: clamp(.92rem, 1.45cqi, 1.25rem);
  line-height: 1.5;
  color: var(--support);
}}

.cover-art {{
  position: relative;
  min-width: 0;
  aspect-ratio: 1;
  align-self: center;
  background-image: linear-gradient(#40516e55 1px, transparent 1px), linear-gradient(90deg, #40516e55 1px, transparent 1px);
  background-size: 12.5% 12.5%;
  border: 1px solid #40516e72;
  border-radius: 50% 50% 5% 5%;
}}
.cover-art::before, .cover-art::after {{
  content: "";
  position: absolute;
  inset: 12.5%;
  border: 1px solid #637797;
  border-radius: 50% 50% 5% 5%;
}}
.cover-art::after {{ inset: 25%; border-color: #637797aa; }}
.cover-art svg {{ position: absolute; inset: 31% 27%; width: 46%; height: 46%; }}

.emphasis {{ color: var(--accent); }}

/* Slide 2: Comparison Table */
.comparison-table-wrap {{
  margin-top: 1.4cqi;
  display: flex;
  flex-direction: column;
  gap: 1cqi;
}}
.comparison-table {{
  width: 100%;
  border-collapse: collapse;
  border-radius: 0.75rem;
  overflow: hidden;
  border: 1px solid var(--line);
  background: #ffffff;
}}
.comparison-table th {{
  background: var(--navy);
  color: #ffffff;
  font-size: clamp(.75rem, 1.15cqi, .95rem);
  font-weight: 800;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  text-align: left;
  padding: 0.9cqi 1.4cqi;
}}
.comparison-table td {{
  padding: 0.85cqi 1.4cqi;
  font-size: clamp(.8rem, 1.2cqi, 1rem);
  border-bottom: 1px solid #e2e8f0;
}}
.comparison-table tr:last-child td {{
  border-bottom: none;
}}
.comparison-table tr:nth-child(even) td {{
  background: #f8fafc;
}}
.comparison-table .cell-workflow {{
  font-weight: 800;
  color: var(--navy);
  width: 28%;
}}
.comparison-table .cell-tool {{
  font-weight: 600;
  color: #1e293b;
  width: 28%;
}}
.comparison-table .cell-friction {{
  color: #475569;
  width: 44%;
}}
.takeaway-callout {{
  padding: 0.8cqi 1.4cqi;
  background: var(--emerald-tint);
  border: 1.5px solid var(--emerald);
  border-radius: 0.65rem;
  font-size: clamp(.82rem, 1.2cqi, 1rem);
  font-weight: 700;
  color: var(--emerald-dark);
  display: flex;
  align-items: center;
  gap: 0.5rem;
}}
.callout-bullet {{
  font-size: 1.2em;
  color: var(--emerald-dark);
}}

/* Slide 3: 8 Core Modules Grid */
.card-grid-8 {{
  margin-top: 1.4cqi;
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 1cqi;
}}
.tactile-card-compact {{
  padding: 1.1cqi 1.2cqi;
  border: 1px solid var(--line);
  border-radius: 0.65rem;
  background: var(--card-dark);
}}
.tactile-card-compact h3 {{
  margin: 0 0 0.4cqi;
  font-size: clamp(0.85rem, 1.22cqi, 1.05rem);
  font-weight: 800;
  letter-spacing: -.025em;
  color: #65e8b8;
}}
.tactile-card-compact ul {{
  margin: 0;
  padding-left: 1.1rem;
  list-style-type: disc;
}}
.tactile-card-compact li {{
  font-size: clamp(.72rem, 1cqi, .88rem);
  line-height: 1.4;
  color: #cbd5e1;
  margin-bottom: 0.2cqi;
}}
.tactile-card-compact li:last-child {{
  margin-bottom: 0;
}}

/* Slide 4: 2x2 Grid */
.card-grid-4 {{
  margin-top: 1.5cqi;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1.4cqi;
}}
.tactile-card {{
  padding: 1.4cqi 1.8cqi;
  border: 1px solid var(--line);
  border-radius: 0.75rem;
  background: rgba(255, 255, 255, 0.98);
}}
.tactile-card h3 {{
  margin: 0 0 0.4cqi;
  font-size: clamp(1rem, 1.55cqi, 1.3rem);
  font-weight: 800;
  letter-spacing: -.03em;
  color: var(--navy);
}}
.tactile-card ul {{
  margin: 0;
  padding-left: 1.1rem;
  list-style-type: disc;
}}
.tactile-card li {{
  font-size: clamp(.82rem, 1.18cqi, 1rem);
  line-height: 1.45;
  color: var(--support);
  margin-bottom: 0.25cqi;
}}
.tactile-card li:last-child {{
  margin-bottom: 0;
}}

/* Slide 5: Step Columns */
.step-columns {{
  margin-top: 1.6cqi;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 1.5cqi;
}}
.step-card {{
  padding: 1.8cqi 1.8cqi;
  border: 1px solid var(--line);
  border-radius: 0.75rem;
  background: var(--card-dark);
}}
.step-num {{
  font-size: .75rem;
  font-weight: 800;
  letter-spacing: .12em;
  text-transform: uppercase;
  color: var(--accent);
  margin-bottom: 0.4rem;
}}
.step-card h3 {{
  margin: 0 0 0.8cqi;
  font-size: clamp(1.05rem, 1.65cqi, 1.35rem);
  font-weight: 800;
  letter-spacing: -.03em;
  color: #ffffff;
}}
.step-card ul {{
  margin: 0;
  padding-left: 1.1rem;
  list-style-type: disc;
}}
.step-card li {{
  font-size: clamp(.82rem, 1.18cqi, 1rem);
  line-height: 1.5;
  color: #cbd5e1;
  margin-bottom: 0.35cqi;
}}
.step-card li:last-child {{
  margin-bottom: 0;
}}

/* Navigation & Controls */
.navigation {{
  min-height: 62px;
  display: grid;
  grid-template-columns: auto 1fr auto;
  gap: 1rem;
}}
.position {{ color: var(--muted); font-variant-numeric: tabular-nums; white-space: nowrap; }}
.progress {{ display: flex; gap: .32rem; justify-content: center; }}
.progress button {{
  display: grid;
  place-items: center;
  width: clamp(19px, 3.5vw, 36px);
  height: 38px;
  background: transparent;
  border: 0;
  padding: 0;
  cursor: pointer;
}}
.progress button::before {{ content: ""; height: 3px; width: 100%; border-radius: 20px; background: #3d4a61; }}
.progress button[aria-current="step"]::before {{ background: var(--emerald); }}
.progress button:hover::before {{ background: #97a9bc; }}

.controls-right {{ display: flex; align-items: center; gap: .6rem; }}
.notes-toggle {{
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.45rem 0.85rem;
  font-size: 0.75rem;
  font-weight: 700;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: #fff;
  background: #1b263b;
  border: 1px solid #42516a;
  border-radius: 0.58rem;
  cursor: pointer;
  transition: all 0.15s ease;
}}
.notes-toggle:hover {{ background: #22324e; border-color: var(--emerald); }}
.notes-toggle.active {{ background: #064e3b; border-color: var(--emerald); color: #65e8b8; }}

.arrows {{ display: flex; gap: .4rem; }}
.arrows button {{
  width: 42px;
  height: 40px;
  border: 1px solid #42516a;
  border-radius: .58rem;
  color: #fff;
  background: var(--navy);
  cursor: pointer;
  display: grid;
  place-items: center;
}}
.arrows button:hover:not(:disabled) {{ background: #1b2a4a; }}
.arrows button:disabled {{ opacity: .35; cursor: default; }}
.arrows svg {{ width: 18px; height: 18px; }}

/* Speaker Notes Drawer */
.notes-drawer {{
  margin-top: 1rem;
  padding: 1.25rem 1.6rem;
  background: #0f172a;
  border: 1px solid #2a3a54;
  border-radius: 0.85rem;
  box-shadow: 0 12px 28px rgba(0, 0, 0, 0.4);
}}
.notes-header {{
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 0.6rem;
}}
.notes-kicker {{
  font-size: 0.7rem;
  font-weight: 800;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: #65e8b8;
}}
.notes-takeaway {{
  padding: 0.55rem 0.85rem;
  background: rgba(16, 185, 129, 0.12);
  border-left: 3px solid var(--emerald);
  border-radius: 0 0.4rem 0.4rem 0;
  font-size: 0.88rem;
  font-weight: 600;
  color: #e2e8f0;
  margin-bottom: 0.8rem;
}}
.notes-body {{
  font-size: 0.88rem;
  line-height: 1.65;
  color: #cbd5e1;
}}

@media (max-width: 960px) {{
  .card-grid-8 {{ grid-template-columns: repeat(2, minmax(0, 1fr)); }}
}}

@media (max-width: 840px) {{
  .deck {{ width: calc(100% - 1.5rem); }}
  .split {{ grid-template-columns: 1fr; }}
  .cover-art {{ display: none; }}
  .card-grid-4, .step-columns {{ grid-template-columns: 1fr; }}
  .comparison-table .cell-workflow, .comparison-table .cell-tool {{ width: auto; }}
}}

@media (max-width: 600px) {{
  .card-grid-8 {{ grid-template-columns: 1fr; }}
}}

@media print {{
  @page {{ size: landscape; margin: 0; }}
  body {{ background: white; }}
  .deck {{ width: 100%; display: block; }}
  .masthead, .navigation, .notes-drawer {{ display: none !important; }}
  .slide, .slide[hidden] {{
    display: flex !important;
    min-height: 100vh;
    border: 0;
    border-radius: 0;
    break-after: page;
    break-inside: avoid;
  }}
}}
</style>
</head>
<body>
<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0" aria-hidden="true" style="position:absolute">
  <symbol id="brand-mark" viewBox="0 0 180 160" fill="none">
    <path d="M10 114V55Q10 44 20 37L69 4Q78-2 87 4L136 37Q146 44 146 55V88M10 114Q10 130 27 130H63" stroke="currentColor" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M79 106Q99 96 119 106V144Q99 134 79 144V106ZM119 106Q139 96 159 106V144Q139 134 119 144V106Z" stroke="#10b981" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>
  </symbol>
  <symbol id="arrow-left" viewBox="0 0 24 24" fill="none">
    <path d="M19 12H5m6-6-6 6 6 6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
  </symbol>
  <symbol id="arrow-right" viewBox="0 0 24 24" fill="none">
    <path d="M5 12h14m-6-6 6 6-6 6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
  </symbol>
</svg>

<div class="deck">
  <header class="masthead">
    <div class="brand"><svg aria-hidden="true"><use href="#brand-mark"/></svg>Doodlepad</div>
    <div class="context">Everroot Academy • Katelynn Stone</div>
  </header>

  <main class="stage" aria-label="Everroot Academy Pitch Deck">
    <!-- Slide 1: Cover -->
    <section class="slide split cover" aria-labelledby="title-1"
      data-notes="Open with Everroot's day-to-day operations. Show how Katelynn and guides can run multi-age classrooms, decoupled tutoring, and family updates in one composable workspace."
      data-takeaway="Doodlepad provides a calm, composable operating system where modern microschools activate only the modules they need.">
      <div>
        <p class="label">DOODLEPAD DEMO</p>
        <h1 id="title-1" tabindex="-1">Doodlepad for Everroot Academy</h1>
        <p class="lead"><strong>The Composable Operating System for Modern Microschools</strong><br>A calm, modular workspace where you activate only what you need and leave the rest off.</p>
      </div>
      <div class="cover-art" aria-hidden="true"><svg><use href="#brand-mark"/></svg></div>
    </section>

    <!-- Slide 2: One School. 5 Disconnected Tools. -->
    <section class="slide light" aria-labelledby="title-2"
      data-notes="Walk through Everroot's current toolchain. Show how moving between Newton, Stripe, whiteboard.chat, Google Classroom, and spreadsheets wastes guide time and fractures student records."
      data-takeaway="Every handoff creates duplicate data entry and administrative fatigue.">
      <p class="label">CURRENT OPERATIONAL REALITY</p>
      <h2 id="title-2" tabindex="-1">One School. <span class="emphasis">5 Disconnected Tools.</span></h2>
      <p class="lead" style="margin-top:0.4rem;">Everroot's current reality: juggling fragmented point solutions across daily operations.</p>
      <div class="comparison-table-wrap">
        <table class="comparison-table">
          <thead>
            <tr>
              <th>Workflow / Need</th>
              <th>Everroot Current Tool</th>
              <th>Limitation &amp; Friction</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td class="cell-workflow">Parent Communication</td>
              <td class="cell-tool">Newton by Kaipod</td>
              <td class="cell-friction">Siloed messaging &amp; announcements</td>
            </tr>
            <tr>
              <td class="cell-workflow">Invoicing &amp; Tuition</td>
              <td class="cell-tool">Stripe</td>
              <td class="cell-friction">Cluttered voided bills, limited text</td>
            </tr>
            <tr>
              <td class="cell-workflow">Interactive Whiteboard</td>
              <td class="cell-tool">whiteboard.chat</td>
              <td class="cell-friction">Buggy, disconnected canvas</td>
            </tr>
            <tr>
              <td class="cell-workflow">Live Classrooms</td>
              <td class="cell-tool">Google Classroom &amp; Meet</td>
              <td class="cell-friction">Fragmented assignments &amp; video</td>
            </tr>
            <tr>
              <td class="cell-workflow">Progress &amp; Gradebook</td>
              <td class="cell-tool">20-Tab Spreadsheet</td>
              <td class="cell-friction">Manual, cumbersome data entry</td>
            </tr>
          </tbody>
        </table>
        <div class="takeaway-callout">
          <span class="callout-bullet">&bull;</span> Every handoff creates duplicate data entry and administrative fatigue.
        </div>
      </div>
    </section>

    <!-- Slide 3: Composable Modules & Capabilities -->
    <section class="slide" aria-labelledby="title-3"
      data-notes="Walk through the 8 composable modules. Emphasize that Everroot activates only what they need today, eliminating unnecessary features and tool clutter."
      data-takeaway="Turn on what Everroot needs. Leave the rest off.">
      <p class="label">COMPOSABLE ARCHITECTURE</p>
      <h2 id="title-3" tabindex="-1">Composable Modules &amp; <span class="emphasis">Capabilities</span></h2>
      <p class="lead" style="margin-top:0.4rem;">Turn on what Everroot needs. Leave the rest off.</p>
      <div class="card-grid-8">
        <div class="tactile-card-compact">
          <h3>1. Mastery Gradebook</h3>
          <ul>
            <li>0–4 skill ratings</li>
            <li>Work screenshots &amp; artifacts</li>
            <li>Multi-attempt reassessments</li>
            <li>Parent progress notes</li>
          </ul>
        </div>
        <div class="tactile-card-compact">
          <h3>2. Interactive Whiteboard</h3>
          <ul>
            <li>Live teacher grid view</li>
            <li>Student drawing &amp; writing</li>
            <li>Real-time annotation &amp; templates</li>
            <li>Multi-modal student thinking</li>
          </ul>
        </div>
        <div class="tactile-card-compact">
          <h3>3. Inquiry &amp; Curriculum</h3>
          <ul>
            <li>Weekly inquiry themes</li>
            <li>Multi-age project blocks</li>
            <li>Community field quests</li>
            <li>Pedagogical checklists</li>
          </ul>
        </div>
        <div class="tactile-card-compact">
          <h3>4. Student Portfolios</h3>
          <ul>
            <li>Photos, video &amp; audio recordings</li>
            <li>Sketches &amp; written work</li>
            <li>Student reflections</li>
            <li>Longitudinal growth record</li>
          </ul>
        </div>
        <div class="tactile-card-compact">
          <h3>5. Tuition &amp; Invoicing</h3>
          <ul>
            <li>Itemized math (proration, discounts)</li>
            <li>Hide voided invoices</li>
            <li>Sort by family, date &amp; status</li>
            <li>Automated payment tracking</li>
          </ul>
        </div>
        <div class="tactile-card-compact">
          <h3>6. Family Portal &amp; Feed</h3>
          <ul>
            <li>Curated classroom photo stream</li>
            <li>Direct guardian messaging</li>
            <li>Weekly inquiry newsletters</li>
            <li>Real-time progress updates</li>
          </ul>
        </div>
        <div class="tactile-card-compact">
          <h3>7. Forms &amp; Digital Intake</h3>
          <ul>
            <li>Custom enrollment packets</li>
            <li>Digital waivers &amp; signatures</li>
            <li>Emergency contacts &amp; allergies</li>
            <li>Automated student onboarding</li>
          </ul>
        </div>
        <div class="tactile-card-compact">
          <h3>8. Scheduling &amp; Attendance</h3>
          <ul>
            <li>Multi-age cohort scheduling</li>
            <li>Decoupled skill-level tutoring</li>
            <li>Daily check-in &amp; room logs</li>
            <li>Hybrid calendar (online + field)</li>
          </ul>
        </div>
      </div>
    </section>

    <!-- Slide 4: Built for Everroot's Model -->
    <section class="slide tint" aria-labelledby="title-4"
      data-notes="Show how Doodlepad flexes around Everroot's specific pedagogical structure: mixed-age studio cohorts, separate skill-level tutoring, hybrid schedules, and mastery rubrics."
      data-takeaway="Software built around how Everroot teaches, not factory-school constraints.">
      <p class="label">PEDAGOGICAL ALIGNMENT</p>
      <h2 id="title-4" tabindex="-1">Built for <span class="emphasis">Everroot's Model</span></h2>
      <p class="lead" style="margin-top:0.4rem;">Designed around multi-age cohorts, decoupled tutoring, and hybrid rhythms.</p>
      <div class="card-grid-4">
        <div class="tactile-card">
          <h3>Multi-Age Classrooms</h3>
          <ul>
            <li>Native support for Grades 3–5 and 6–8 cohorts</li>
            <li>Shared inquiry themes across mixed-age peers</li>
          </ul>
        </div>
        <div class="tactile-card">
          <h3>Decoupled Tutoring</h3>
          <ul>
            <li>Target foundational literacy &amp; math skills</li>
            <li>Students stay with age peers for studio projects</li>
          </ul>
        </div>
        <div class="tactile-card">
          <h3>Hybrid Week Harmony</h3>
          <ul>
            <li>Tue–Thu synchronous online classroom sessions</li>
            <li>Fri in-person community expeditions &amp; field quests</li>
          </ul>
        </div>
        <div class="tactile-card">
          <h3>Neurodivergent-First</h3>
          <ul>
            <li>Growth-focused pacing without arbitrary letter grades</li>
            <li>Zero stigma for asynchronous skill advancement</li>
          </ul>
        </div>
      </div>
    </section>

    <!-- Slide 5: Low-Friction Pilot -->
    <section class="slide" aria-labelledby="title-5"
      data-notes="Offer a low-friction pilot. Everroot chooses their starter modules, sets up cohorts in an afternoon, and receives direct founder onboarding support."
      data-takeaway="Start with only the modules that matter most. Up and running in an afternoon with zero friction.">
      <p class="label">GETTING STARTED</p>
      <h2 id="title-5" tabindex="-1">A Low-Friction <span class="emphasis">Pilot</span></h2>
      <p class="lead" style="margin-top:0.4rem;">Start with only what matters most. Up and running in an afternoon.</p>
      <div class="step-columns">
        <div class="step-card">
          <div class="step-num">Step 01</div>
          <h3>Pick Your Modules</h3>
          <ul>
            <li>Activate only the tools you want to test</li>
            <li>Leave unused capabilities switched off</li>
            <li>Zero clutter for guides and families</li>
          </ul>
        </div>
        <div class="step-card">
          <div class="step-num">Step 02</div>
          <h3>Live Studio Setup</h3>
          <ul>
            <li>Import cohorts and student rosters</li>
            <li>Customize mastery rubrics in an afternoon</li>
            <li>Personal guided onboarding walkthrough</li>
          </ul>
        </div>
        <div class="step-card">
          <div class="step-num">Step 03</div>
          <h3>Launch with Direct Support</h3>
          <ul>
            <li>Direct founder support &amp; dedicated channel</li>
            <li>Zero long-term lock-in or contracts</li>
            <li>Immediate relief from administrative fatigue</li>
          </ul>
        </div>
      </div>
    </section>
  </main>

  <!-- Speaker Notes Drawer -->
  <aside id="speaker-notes" class="notes-drawer" hidden aria-live="polite">
    <div class="notes-header">
      <span class="notes-kicker">Presenter Guide</span>
      <span style="font-size: 0.72rem; color: var(--muted);">Press 'N' to dismiss</span>
    </div>
    <div id="notes-takeaway" class="notes-takeaway"></div>
    <div id="notes-content" class="notes-body"></div>
  </aside>

  <footer class="navigation" hidden>
    <div class="position" aria-live="polite">01 / 05</div>
    <div class="progress" role="tablist" aria-label="Slides">
      <button type="button" role="tab" aria-label="Slide 1" aria-current="step"></button>
      <button type="button" role="tab" aria-label="Slide 2"></button>
      <button type="button" role="tab" aria-label="Slide 3"></button>
      <button type="button" role="tab" aria-label="Slide 4"></button>
      <button type="button" role="tab" aria-label="Slide 5"></button>
    </div>
    <div class="controls-right">
      <button type="button" id="notes-toggle" class="notes-toggle" aria-expanded="false" aria-controls="speaker-notes" title="Toggle Speaker Notes (N)">
        Notes
      </button>
      <div class="arrows">
        <button type="button" class="prev" aria-label="Previous slide" disabled><svg><use href="#arrow-left"/></svg></button>
        <button type="button" class="next" aria-label="Next slide"><svg><use href="#arrow-right"/></svg></button>
      </div>
    </div>
  </footer>
</div>

<script>
const slides = Array.from(document.querySelectorAll(".slide"));
const pageButtons = Array.from(document.querySelectorAll(".progress button"));
const position = document.querySelector(".position");
const previous = document.querySelector(".prev");
const next = document.querySelector(".next");
const navigation = document.querySelector(".navigation");
const notesToggle = document.getElementById("notes-toggle");
const notesDrawer = document.getElementById("speaker-notes");
const notesContent = document.getElementById("notes-content");
const notesTakeaway = document.getElementById("notes-takeaway");

let current = 0;
let notesVisible = false;

pageButtons.forEach((button, index) => {{
  button.addEventListener("click", () => showSlide(index, true));
}});

function updateNotes(index) {{
  const slide = slides[index];
  const notes = slide.getAttribute("data-notes") || "No speaker notes for this slide.";
  const takeaway = slide.getAttribute("data-takeaway") || "";
  notesContent.textContent = notes;
  if (takeaway) {{
    notesTakeaway.textContent = "Takeaway: " + takeaway;
    notesTakeaway.hidden = false;
  }} else {{
    notesTakeaway.hidden = true;
  }}
}}

function toggleNotes() {{
  notesVisible = !notesVisible;
  notesDrawer.hidden = !notesVisible;
  notesToggle.setAttribute("aria-expanded", String(notesVisible));
  notesToggle.classList.toggle("active", notesVisible);
  if (notesVisible) {{
    updateNotes(current);
  }}
}}

function showSlide(index, moveFocus = false) {{
  const destination = Math.max(0, Math.min(index, slides.length - 1));
  if (destination === current && moveFocus === false) return;

  current = destination;
  slides.forEach((slide, slideIndex) => {{
    slide.hidden = slideIndex !== current;
    pageButtons[slideIndex].setAttribute("aria-current", slideIndex === current ? "step" : "false");
  }});
  position.textContent = `${{String(current + 1).padStart(2, "0")}} / ${{String(slides.length).padStart(2, "0")}}`;
  previous.disabled = current === 0;
  next.disabled = current === slides.length - 1;

  if (notesVisible) {{
    updateNotes(current);
  }}

  if (moveFocus) {{
    slides[current].querySelector("h1, h2").focus({{ preventScroll: true }});
    window.scrollTo(0, 0);
  }}
}}

previous.addEventListener("click", () => showSlide(current - 1, true));
next.addEventListener("click", () => showSlide(current + 1, true));
notesToggle.addEventListener("click", toggleNotes);

document.addEventListener("keydown", (event) => {{
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  if (event.key === "n" || event.key === "N") {{
    event.preventDefault();
    toggleNotes();
    return;
  }}
  const destinations = {{ ArrowLeft: current - 1, ArrowRight: current + 1, " ": current + 1, Home: 0, End: slides.length - 1 }};
  if (!Object.hasOwn(destinations, event.key)) return;
  event.preventDefault();
  showSlide(destinations[event.key], true);
}});

showSlide(0);
navigation.hidden = false;
</script>
</body>
</html>
"""

    with open(output_html_path, "w", encoding="utf-8") as f:
        f.write(html_content)

    print(f"Successfully generated HTML presentation: {output_html_path}")

if __name__ == "__main__":
    build_html()
