#!/usr/bin/env python3
"""
Builds the standalone, interactive HTML presentation for Everroot Academy:
docs/presentations/everroot-pitch-deck.html
5-Slide Composable Modules Edition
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
<title>Doodlepad | Everroot Academy Pitch Deck</title>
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
  padding: 4.8cqi 5.5cqi;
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
  margin: 0 0 1.2rem;
  color: var(--accent);
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
}}
h1, h2, p {{ margin: 0; }}
h1, h2 {{
  font-size: clamp(1.85rem, 4.2cqi, 3.6rem);
  letter-spacing: -.045em;
  line-height: 1.1;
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
  margin-top: 1.15rem;
  max-width: 52ch;
  font-size: clamp(.95rem, 1.55cqi, 1.3rem);
  line-height: 1.55;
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

/* Card Grids */
.card-grid-4 {{
  margin-top: 2.2cqi;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1.8cqi;
}}
.tactile-card {{
  padding: 1.8cqi 2.2cqi;
  border: 1px solid var(--line);
  border-radius: 0.75rem;
  background: rgba(255, 255, 255, 0.95);
}}
.slide:not(.light):not(.tint) .tactile-card {{
  background: var(--card-dark);
  border-color: var(--line);
}}
.tactile-card h3 {{
  margin: 0 0 0.45rem;
  font-size: clamp(1rem, 1.65cqi, 1.35rem);
  font-weight: 800;
  letter-spacing: -.03em;
  color: var(--text);
}}
.slide:not(.light):not(.tint) .tactile-card h3 {{
  color: #65e8b8;
}}
.tactile-card p {{
  margin: 0;
  font-size: clamp(.85rem, 1.25cqi, 1.05rem);
  line-height: 1.5;
  color: var(--support);
}}

/* 8-Card Compact Grid */
.card-grid-8 {{
  margin-top: 1.6cqi;
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 1.1cqi;
}}
.tactile-card-compact {{
  padding: 1.1cqi 1.2cqi;
  border: 1px solid var(--line);
  border-radius: 0.65rem;
  background: rgba(255, 255, 255, 0.95);
}}
.slide:not(.light):not(.tint) .tactile-card-compact {{
  background: var(--card-dark);
  border-color: var(--line);
}}
.tactile-card-compact h3 {{
  margin: 0 0 0.35rem;
  font-size: clamp(0.85rem, 1.2cqi, 1.05rem);
  font-weight: 800;
  letter-spacing: -.025em;
  color: var(--text);
}}
.slide:not(.light):not(.tint) .tactile-card-compact h3 {{
  color: #65e8b8;
}}
.tactile-card-compact p {{
  margin: 0;
  font-size: clamp(.72rem, 0.95cqi, .85rem);
  line-height: 1.4;
  color: var(--support);
}}

/* Step Columns */
.step-columns {{
  margin-top: 2.2cqi;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 1.8cqi;
}}
.step-card {{
  padding: 2.2cqi 2cqi;
  border: 1px solid var(--line);
  border-radius: 0.75rem;
  background: #ffffff;
}}
.slide:not(.light):not(.tint) .step-card {{
  background: var(--card-dark);
  border-color: var(--line);
}}
.step-num {{
  font-size: .72rem;
  font-weight: 800;
  letter-spacing: .12em;
  text-transform: uppercase;
  color: var(--accent);
  margin-bottom: 0.6rem;
}}
.step-card h3 {{
  margin: 0 0 0.6rem;
  font-size: clamp(1.05rem, 1.75cqi, 1.4rem);
  font-weight: 800;
  letter-spacing: -.03em;
  color: var(--text);
}}
.step-card p {{
  margin: 0;
  font-size: clamp(.85rem, 1.25cqi, 1.05rem);
  line-height: 1.5;
  color: var(--support);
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
      data-notes="Welcome Katelynn. Progressive microschools like Everroot need software that flexes around their educational philosophy—not rigid legacy enterprise suites built for conventional factory-model schools. Doodlepad is designed as a calm, modular foundation where you toggle on only the capabilities you need today and leave the rest behind. Today, we're sharing how Doodlepad's composable modules bring unity to your studio operations, inquiry curriculum, and student growth tracking."
      data-takeaway="Doodlepad provides a calm, composable operating system where modern microschools activate only the modules they need.">
      <div>
        <p class="label">Everroot Academy Architecture</p>
        <h1 id="title-1" tabindex="-1">The Composable Operating System for Modern Microschools</h1>
        <p class="lead">Prepared for Katelynn Stone &amp; Everroot Academy. A calm, modular workspace where you activate only what you need and leave the rest behind.</p>
      </div>
      <div class="cover-art" aria-hidden="true"><svg><use href="#brand-mark"/></svg></div>
    </section>

    <!-- Slide 2: The Problem -->
    <section class="slide light" aria-labelledby="title-2"
      data-notes="When innovative educators build responsive learning environments, they often find themselves duct-taping half a dozen separate SaaS tools together. Every handoff between different apps introduces manual work, synchronization delays, and cognitive fatigue. Instead of spending your precious energy mentoring students and designing rich inquiry projects, you find yourself acting as a software administrator."
      data-takeaway="Consolidating fragmented point solutions restores operational calm and keeps educators focused on teaching and mentorship.">
      <p class="label">The Operational Challenge</p>
      <h2 id="title-2" tabindex="-1">Tool Fragmentation Slows Progressive Educators</h2>
      <p class="lead" style="margin-top:0.6rem;">Juggling 5–6 disconnected software tools creates friction and fractures the learning journey.</p>
      <div class="card-grid-4">
        <div class="tactile-card">
          <h3>Scattered Operations</h3>
          <p>Running synchronous instruction, grading rubrics, visual whiteboards, billing, and parent communication across disconnected point solutions.</p>
        </div>
        <div class="tactile-card">
          <h3>Administrative Drain</h3>
          <p>Educators lose hours each week copying data between tabs, reformatting spreadsheets, and troubleshooting desynchronized tools.</p>
        </div>
        <div class="tactile-card">
          <h3>Inflexible Architecture</h3>
          <p>Traditional school software assumes rigid grade levels, standardized testing, and siloed classrooms that conflict with progressive learning.</p>
        </div>
        <div class="tactile-card">
          <h3>Fractured Family Experience</h3>
          <p>Guardians navigate fragmented portals, separate payment logins, and inconsistent progress reports across multiple apps.</p>
        </div>
      </div>
    </section>

    <!-- Slide 3: Composable Modules (8 modules in 2x4 grid) -->
    <section class="slide" aria-labelledby="title-3"
      data-notes="Rather than forcing Everroot to adopt a rigid all-in-one monolith or stitch together eight disconnected subscription apps, Doodlepad provides a single composable platform. Every module—from mastery tracking and interactive whiteboards to tuition billing and family communications—plugs into the same shared data core. You activate only the modules that serve your studio model today, ensuring zero bloat for educators and a clean, unified experience for students and families."
      data-takeaway="Eight purpose-built modules unified on one composable foundation—activate only what you need with zero bloat.">
      <p class="label">A Composable Operating System</p>
      <h2 id="title-3" tabindex="-1">Composable Modules, <span class="emphasis">Zero Bloat</span></h2>
      <p class="lead" style="margin-top:0.6rem;">Activate only the modules Everroot needs; leave the rest behind. All unified on a single data core.</p>
      <div class="card-grid-8">
        <div class="tactile-card-compact">
          <h3>Mastery Gradebook &amp; Assessment</h3>
          <p>Flexible skill rubrics, multi-attempt evidence tracking, and authentic growth trajectories without arbitrary letter grades.</p>
        </div>
        <div class="tactile-card-compact">
          <h3>Interactive Whiteboard Studio</h3>
          <p>Real-time collaborative canvas with live student grid oversight, visual sketches, and interactive annotations.</p>
        </div>
        <div class="tactile-card-compact">
          <h3>Curriculum &amp; Inquiry Quests</h3>
          <p>Interdisciplinary guiding themes, multi-age project milestones, and community-connected field expeditions.</p>
        </div>
        <div class="tactile-card-compact">
          <h3>Living Student Portfolios</h3>
          <p>Dynamic digital showcases capturing multimodal student reflections across sketches, audio, photos, and writing.</p>
        </div>
        <div class="tactile-card-compact">
          <h3>Tuition, Invoicing &amp; Billing</h3>
          <p>Automated tuition schedules, itemized family discounts (military, sibling), and transparent invoice sorting.</p>
        </div>
        <div class="tactile-card-compact">
          <h3>Family Portal &amp; Communication</h3>
          <p>Curated studio updates, real-time photo feeds, transparent progress visibility, and unified parent messaging.</p>
        </div>
        <div class="tactile-card-compact">
          <h3>Digital Forms &amp; Enrolment Intake</h3>
          <p>Customizable digital admissions, emergency contacts, medical releases, and automated onboarding packets.</p>
        </div>
        <div class="tactile-card-compact">
          <h3>Studio Scheduling &amp; Attendance</h3>
          <p>Flexible session management, mixed-age cohort tracking, and friction-free check-ins for hybrid schedules.</p>
        </div>
      </div>
    </section>

    <!-- Slide 4: The Everroot Fit -->
    <section class="slide tint" aria-labelledby="title-4"
      data-notes="Everroot Academy’s progressive pedagogy requires software that understands non-linear learning journeys. Doodlepad supports multi-age groupings natively, allowing students to participate in advanced inquiry while receiving targeted support in foundational skills without stigma. Whether your day takes place online, in the tactile studio, or out in the community, Doodlepad keeps your school community connected and calm."
      data-takeaway="Doodlepad naturally aligns with Everroot's multi-age, neurodivergent-friendly, and hybrid learning model.">
      <p class="label">Why It Fits Everroot</p>
      <h2 id="title-4" tabindex="-1">Purpose-Built for <span class="emphasis">Hybrid &amp; Multi-Age</span> Studios</h2>
      <p class="lead" style="margin-top:0.6rem;">Designed around the unique dynamics of progressive microschool environments.</p>
      <div class="card-grid-4">
        <div class="tactile-card">
          <h3>Multi-Age Cohort Flexibility</h3>
          <p>Group learners by interest, developmental readiness, or inquiry themes rather than rigid birth-year batches.</p>
        </div>
        <div class="tactile-card">
          <h3>Neurodivergent-First Pacing</h3>
          <p>Decouple skill mastery from chronological age, allowing learners to advance at their natural rhythm without stigma.</p>
        </div>
        <div class="tactile-card">
          <h3>Hybrid Schedule Harmony</h3>
          <p>Effortlessly bridge virtual interactive sessions with in-person tactile workshops and community expeditions.</p>
        </div>
        <div class="tactile-card">
          <h3>Calm, Low-Cognitive Load</h3>
          <p>A clean, distraction-free environment built to prevent burnout for solo founders and agile teaching teams.</p>
        </div>
      </div>
    </section>

    <!-- Slide 5: Next Step -->
    <section class="slide" aria-labelledby="title-5"
      data-notes="We invite Everroot Academy to experience Doodlepad through a low-friction pilot. We'll help you activate your preferred modules, set up your studio spaces, and welcome your families into a calmer digital environment. You can test the platform in your daily workflow with zero commitment and direct founder support. We would love to get your studio up and running this week."
      data-takeaway="Start with only the modules that matter most. Up and running in an afternoon with zero friction.">
      <p class="label">Getting Started</p>
      <h2 id="title-5" tabindex="-1">A Low-Friction Pilot</h2>
      <p class="lead" style="margin-top:0.6rem;">Start with the modules that matter most. Up and running in an afternoon.</p>
      <div class="step-columns">
        <div class="step-card">
          <div class="step-num">Step 01</div>
          <h3>Select Your Modules</h3>
          <p>Choose the essential learning and operational modules Everroot wants to test first—no unnecessary features.</p>
        </div>
        <div class="step-card">
          <div class="step-num">Step 02</div>
          <h3>Rapid Studio Setup</h3>
          <p>Quickly import student cohorts, configure studio sessions, and invite families with personal onboarding support.</p>
        </div>
        <div class="step-card">
          <div class="step-num">Step 03</div>
          <h3>Experience the Calm</h3>
          <p>Run your hybrid studio with direct founder support, zero administrative stress, and no long-term lock-in.</p>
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
