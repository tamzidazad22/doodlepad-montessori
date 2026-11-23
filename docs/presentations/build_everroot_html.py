#!/usr/bin/env python3
"""
Builds the standalone, interactive HTML presentation for Everroot Academy:
docs/presentations/everroot-pitch-deck.html
8-Slide Sage Montessori Minimalist Edition tailored for Everroot Academy (Katelynn Stone).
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
  --navy-card: #1b263b;
  --emerald: #10b981;
  --emerald-dark: #08684e;
  --emerald-tint: #e0eee6;
  --ink: #f8fafc;
  --muted: #aab7ca;
  --rule: #35425a;
  --card-light: #ffffff;
  --border-light: #dce5eb;
  --sand-card: #f5ebe0;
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

.light {{
  --paper: #f8fafc;
  --text: #0f172a;
  --support: #43546a;
  --line: #d8e2ed;
  --accent: #08684e;
}}

.mint-bg {{
  --paper: #e0eee6;
  --text: #0f172a;
  --support: #334e44;
  --line: #c4d9ce;
  --accent: #08684e;
}}

.label {{
  margin: 0 0 0.8rem;
  color: var(--accent);
  font-size: .69rem;
  font-weight: 800;
  letter-spacing: .14em;
  text-transform: uppercase;
}}

h1, h2, p {{ margin: 0; }}
h1, h2 {{
  font-size: clamp(1.8rem, 4.2cqi, 3.4rem);
  letter-spacing: -.04em;
  line-height: 1.12;
  font-weight: 800;
  text-wrap: balance;
}}
h2:focus, h1:focus {{ outline: none; }}
.lead {{
  margin-top: 1rem;
  max-width: 44ch;
  font-size: clamp(.92rem, 1.55cqi, 1.3rem);
  line-height: 1.5;
  color: var(--support);
}}

.emphasis {{ display: block; color: var(--accent); }}

.cover {{
  display: grid;
  grid-template-columns: minmax(0, 1.45fr) minmax(0, 1fr);
  align-items: center;
  gap: 2cqi;
  background: radial-gradient(ellipse at 85% 34%, #192b46, transparent 60%), var(--paper);
}}
.cover h1 {{ font-size: clamp(2.1rem, 4.8cqi, 3.8rem); line-height: 1.1; }}
.cover .label {{ text-transform: none; font-size: 1.35rem; letter-spacing: -.03em; color: var(--emerald); font-weight: 800; }}
.cover-art {{
  position: relative;
  min-width: 0;
  aspect-ratio: 1;
  max-width: 320px;
  justify-self: center;
  align-self: center;
  background: #e0eee6;
  border-radius: 1.25rem;
  display: grid;
  place-items: center;
  box-shadow: 0 20px 40px rgba(0,0,0,0.3);
}}
.cover-art svg {{ width: 55%; height: 55%; }}

.split-grid {{
  display: grid;
  grid-template-columns: minmax(0, 1.2fr) minmax(0, 0.8fr);
  gap: 3.5cqi;
  align-items: center;
  margin-top: 1.8cqi;
}}

/* Tables */
.minimal-table {{
  width: 100%;
  border-collapse: collapse;
  font-size: clamp(.85rem, 1.35cqi, 1.1rem);
  border-radius: .75rem;
  overflow: hidden;
  box-shadow: 0 2px 8px rgba(0,0,0,0.03);
}}
.minimal-table th {{
  background: #0f172a;
  color: #fff;
  text-align: left;
  padding: .85rem 1.1rem;
  font-weight: 700;
  font-size: .85em;
  letter-spacing: .05em;
  text-transform: uppercase;
}}
.minimal-table td {{
  padding: .85rem 1.1rem;
  border-bottom: 1px solid var(--line);
  background: #fff;
  color: var(--text);
}}
.minimal-table tr:last-child td {{ border-bottom: 0; }}
.minimal-table td strong {{ color: #0f172a; font-weight: 700; }}

/* Callout Sand Card */
.sand-card {{
  background: var(--sand-card);
  border-radius: 1rem;
  padding: 2.2cqi 2.5cqi;
  border: 1px solid #ebd9c8;
}}
.sand-card h3 {{
  margin: 0 0 .8rem;
  font-size: clamp(1.1rem, 2cqi, 1.5rem);
  color: #0f172a;
  font-weight: 800;
}}
.sand-card p {{
  color: #43546a;
  font-size: clamp(.85rem, 1.4cqi, 1.15rem);
  line-height: 1.5;
  margin: 0;
}}

/* 3-Card Columns */
.three-cards {{
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 2cqi;
  margin-top: 2cqi;
}}
.white-card {{
  background: #fff;
  border-radius: .85rem;
  padding: 1.8cqi;
  border: 1px solid var(--line);
  box-shadow: 0 2px 8px rgba(0,0,0,0.02);
  display: flex;
  flex-direction: column;
}}
.white-card h3 {{
  margin: 0 0 .7rem;
  font-size: clamp(1rem, 1.8cqi, 1.4rem);
  font-weight: 800;
}}
.white-card p {{
  margin: 0;
  color: var(--support);
  font-size: clamp(.82rem, 1.3cqi, 1.05rem);
  line-height: 1.45;
}}
.banner-mint {{
  margin-top: 2cqi;
  background: #e0eee6;
  border-radius: .85rem;
  padding: 1cqi 1.8cqi;
  color: #08684e;
  font-weight: 700;
  font-size: clamp(.88rem, 1.4cqi, 1.15rem);
  text-align: center;
}}

/* Customization Slide */
.stack-cards {{
  display: flex;
  flex-direction: column;
  gap: 1.2cqi;
}}
.stack-card {{
  background: #fff;
  border-radius: .75rem;
  padding: 1.2cqi 1.6cqi;
  border: 1px solid var(--line);
}}
.stack-card strong {{
  display: block;
  font-size: clamp(.92rem, 1.5cqi, 1.2rem);
  color: #0f172a;
  margin-bottom: .3rem;
}}
.stack-card span {{
  font-size: clamp(.8rem, 1.25cqi, 1rem);
  color: var(--support);
  line-height: 1.4;
}}
.mint-card {{
  background: #e0eee6;
  border-radius: 1rem;
  padding: 2.2cqi 2.5cqi;
  border: 1px solid #c4d9ce;
}}
.mint-card h3 {{
  margin: 0 0 1rem;
  font-size: clamp(1.1rem, 2cqi, 1.5rem);
  color: #08684e;
  font-weight: 800;
}}
.clean-bullets {{
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: .8rem;
}}
.clean-bullets li {{
  display: flex;
  align-items: center;
  gap: .75rem;
  font-size: clamp(.88rem, 1.4cqi, 1.15rem);
  font-weight: 700;
  color: #0f172a;
}}
.clean-bullets li::before {{
  content: "•";
  color: #08684e;
  font-size: 1.4em;
  line-height: 0;
}}

/* Modules list slide (Dark) */
.modules-slide {{
  display: grid;
  grid-template-columns: minmax(0, 0.75fr) minmax(0, 1.25fr);
  gap: 4cqi;
  align-items: center;
  margin-top: 1.5cqi;
}}
.dark-anchor-card {{
  background: var(--navy-card);
  border-radius: 1rem;
  padding: 2.5cqi;
  border: 1px solid #35425a;
  display: flex;
  flex-direction: column;
  justify-content: center;
}}
.dark-anchor-card strong {{
  font-size: clamp(1.5rem, 3.2cqi, 2.4rem);
  font-weight: 800;
  line-height: 1.1;
  color: #fff;
}}
.dark-anchor-card .sub-label {{
  color: var(--muted);
  font-size: clamp(.9rem, 1.5cqi, 1.2rem);
  margin-top: .8rem;
}}
.dark-anchor-card .sub-title {{
  color: #65e8b8;
  font-size: clamp(1.1rem, 1.9cqi, 1.5rem);
  font-weight: 700;
  margin-top: .3rem;
}}
.module-list {{
  list-style: none;
  padding: 0;
  margin: 0;
}}
.module-item {{
  display: grid;
  grid-template-columns: 2.8ch 1fr;
  gap: 1.2rem;
  align-items: center;
  padding: .75rem 0;
  border-top: 1px solid var(--rule);
  font-size: clamp(.85rem, 1.35cqi, 1.1rem);
  font-weight: 700;
  color: #fff;
}}
.module-item:last-child {{ border-bottom: 1px solid var(--rule); }}
.module-item .mod-num {{
  color: #65e8b8;
  font-size: .85em;
  font-variant-numeric: tabular-nums;
}}

/* Stat slide */
.stat-card {{
  background: #e0eee6;
  border-radius: 1rem;
  padding: 3cqi;
  border: 1px solid #c4d9ce;
  display: flex;
  flex-direction: column;
  justify-content: center;
}}
.stat-card .stat-label {{
  font-size: clamp(.75rem, 1.2cqi, .95rem);
  font-weight: 800;
  letter-spacing: .12em;
  text-transform: uppercase;
  color: #08684e;
  margin-bottom: .8rem;
}}
.stat-card .stat-num {{
  font-size: clamp(3.8rem, 8.5cqi, 6.5rem);
  font-weight: 800;
  color: #08684e;
  line-height: 0.95;
  letter-spacing: -.05em;
}}
.stat-card .stat-desc {{
  font-size: clamp(1rem, 1.8cqi, 1.4rem);
  font-weight: 700;
  color: #0f172a;
  margin-top: .6rem;
}}

/* Step cards */
.step-badge {{
  display: inline-block;
  background: #e0eee6;
  color: #08684e;
  font-size: .68rem;
  font-weight: 800;
  letter-spacing: .12em;
  padding: .25rem .55rem;
  border-radius: .35rem;
  margin-bottom: .8rem;
  text-transform: uppercase;
}}

/* Navigation */
.navigation {{ min-height: 66px; display: grid; grid-template-columns: auto 1fr auto; }}
.position {{ color: var(--muted); font-variant-numeric: tabular-nums; white-space: nowrap; }}
.progress {{ display: flex; gap: .32rem; justify-content: center; }}
.progress button {{
  display: grid;
  place-items: center;
  width: clamp(19px, 4vw, 40px);
  height: 40px;
  background: transparent;
  border: 0;
  padding: 0;
  cursor: pointer;
}}
.progress button::before {{ content: ""; height: 3px; width: 100%; border-radius: 20px; background: #3d4a61; }}
.progress button[aria-current="step"]::before {{ background: var(--emerald); }}
.progress button:hover::before {{ background: #97a9bc; }}
.arrows {{ display: flex; gap: .4rem; }}
.arrows button {{
  width: 43px;
  height: 42px;
  border: 1px solid #42516a;
  border-radius: .58rem;
  color: #fff;
  background: var(--navy);
  cursor: pointer;
}}
.arrows button:hover:not(:disabled) {{ background: #1b2a4a; }}
.arrows button:disabled {{ opacity: .35; cursor: default; }}
.arrows svg {{ width: 19px; height: 19px; vertical-align: middle; }}
button:focus-visible {{ outline: 2px solid #65e8b8; outline-offset: 3px; }}

@media (max-width: 740px) {{
  .deck {{ width: calc(100% - 1.5rem); }}
  .split-grid, .modules-slide, .cover {{ grid-template-columns: 1fr; gap: 1.5rem; }}
  .three-cards {{ grid-template-columns: 1fr; }}
  .cover-art {{ display: none; }}
}}
@media print {{
  @page {{ size: landscape; margin: 0; }}
  body {{ background: white; print-color-adjust: exact; -webkit-print-color-adjust: exact; }}
  .deck {{ width: 100%; display: block; }}
  .masthead, .navigation {{ display: none; }}
  .slide, .slide[hidden] {{
    display: flex !important;
    border: 0;
    border-radius: 0;
    min-height: 100vh;
    break-after: page;
    break-inside: avoid;
  }}
  .slide:last-child {{ break-after: auto; }}
}}
</style>
</head>
<body>
<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0" aria-hidden="true" style="position:absolute">
  <symbol id="brand-mark" viewBox="0 0 180 160" fill="none">
    <path d="M10 114V55Q10 44 20 37L69 4Q78-2 87 4L136 37Q146 44 146 55V88M10 114Q10 130 27 130H63" stroke="#08684e" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>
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
    <div class="context">Everroot Academy demo</div>
  </header>

  <main class="stage" aria-label="Doodlepad presentation">

    <!-- Slide 1: Cover (Dark Navy) -->
    <section class="slide cover" aria-labelledby="title-1">
      <div>
        <p class="label">Doodlepad</p>
        <h1 id="title-1" tabindex="-1">The Composable Operating System<br>for Modern Microschools<br>&amp; Hybrid Studios</h1>
        <p class="lead">Demo for Everroot Academy</p>
      </div>
      <div class="cover-art" aria-hidden="true">
        <svg><use href="#brand-mark"/></svg>
      </div>
    </section>

    <!-- Slide 2: The fragmentation crisis (Light) -->
    <section class="slide light" aria-labelledby="title-2">
      <p class="label">The fragmentation crisis</p>
      <h2 id="title-2" tabindex="-1">One school. <span class="emphasis">5 disconnected tools.</span></h2>
      <div class="split-grid">
        <table class="minimal-table">
          <thead>
            <tr>
              <th>Workflow</th>
              <th>Example tools</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><strong>Parent communication</strong></td>
              <td>Newton by Kaipod</td>
            </tr>
            <tr>
              <td><strong>Tuition &amp; invoicing</strong></td>
              <td>Stripe</td>
            </tr>
            <tr>
              <td><strong>Interactive whiteboard</strong></td>
              <td>whiteboard.chat</td>
            </tr>
            <tr>
              <td><strong>Synchronous classes</strong></td>
              <td>Google Classroom &amp; Meet</td>
            </tr>
            <tr>
              <td><strong>Progress &amp; gradebook</strong></td>
              <td>20-tab spreadsheet</td>
            </tr>
          </tbody>
        </table>
        <div class="sand-card">
          <h3>Administrative drain</h3>
          <p>Copying data across five disconnected tools steals hours from students and curriculum every week.</p>
        </div>
      </div>
    </section>

    <!-- Slide 3: The unified solution (Light) -->
    <section class="slide light" aria-labelledby="title-3">
      <p class="label">The unified solution</p>
      <h2 id="title-3" tabindex="-1">One platform for the way you teach</h2>
      <p class="lead">Built for independent, hybrid, and multi-age learning.</p>
      <div class="three-cards">
        <div class="white-card">
          <h3 style="color: #2f5f9a;">Operators</h3>
          <p>Manage enrollment, tuition, and guardian communications.</p>
        </div>
        <div class="white-card">
          <h3 style="color: #0b654f;">Guides</h3>
          <p>Lead multi-age inquiry, run whiteboards, and track mastery.</p>
        </div>
        <div class="white-card">
          <h3 style="color: #885821;">Families</h3>
          <p>View living portfolios, pay clear invoices, and get school updates.</p>
        </div>
      </div>
      <div class="banner-mint">
        All three work from the same student record.
      </div>
    </section>

    <!-- Slide 4: Advantage 1 / Architectural customization (Light) -->
    <section class="slide light" aria-labelledby="title-4">
      <p class="label">Advantage 1 &nbsp;/&nbsp; Architectural customization</p>
      <h2 id="title-4" tabindex="-1">Configure the school you actually run</h2>
      <div class="split-grid">
        <div class="stack-cards">
          <div class="stack-card">
            <strong>Multi-age groups</strong>
            <span>Group learners across Grades 3–5 and 6–8.</span>
          </div>
          <div class="stack-card">
            <strong>Decoupled tutoring</strong>
            <span>Target foundational skills without separating age peers.</span>
          </div>
          <div class="stack-card">
            <strong>Transparent fees</strong>
            <span>Clear tuition math with military and sibling discounts.</span>
          </div>
        </div>
        <div class="mint-card">
          <h3>Studio structure</h3>
          <ul class="clean-bullets">
            <li>Multi-age inquiry</li>
            <li>Skill-level tutoring</li>
            <li>Friday community field quests</li>
          </ul>
        </div>
      </div>
    </section>

    <!-- Slide 5: Advantage 2 / Tool consolidation (Dark Navy) -->
    <section class="slide" aria-labelledby="title-5">
      <p class="label">Advantage 2 &nbsp;/&nbsp; Tool consolidation</p>
      <h2 id="title-5" tabindex="-1">Composable modules. <span class="emphasis">One dashboard.</span></h2>
      <div class="modules-slide">
        <div class="dark-anchor-card">
          <strong>One platform</strong>
          <div class="sub-label">for</div>
          <div class="sub-title">Core studio operations</div>
        </div>
        <ul class="module-list">
          <li class="module-item"><span class="mod-num">01</span><span>Mastery gradebook &amp; skill rubrics</span></li>
          <li class="module-item"><span class="mod-num">02</span><span>Interactive whiteboard with student grid</span></li>
          <li class="module-item"><span class="mod-num">03</span><span>Weekly inquiry quests &amp; curriculum</span></li>
          <li class="module-item"><span class="mod-num">04</span><span>Living student portfolios &amp; artifacts</span></li>
          <li class="module-item"><span class="mod-num">05</span><span>Tuition, proration &amp; invoice sorting</span></li>
          <li class="module-item"><span class="mod-num">06</span><span>Family portal, feed &amp; newsletters</span></li>
          <li class="module-item"><span class="mod-num">07</span><span>Digital enrollment &amp; custom forms</span></li>
          <li class="module-item"><span class="mod-num">08</span><span>Multi-age scheduling &amp; attendance</span></li>
        </ul>
      </div>
    </section>

    <!-- Slide 6: Advantage 3 / Mastery & time back (Light) -->
    <section class="slide light" aria-labelledby="title-6">
      <p class="label">Advantage 3 &nbsp;/&nbsp; Mastery &amp; time back</p>
      <h2 id="title-6" tabindex="-1">Replace the 20-tab spreadsheet</h2>
      <div class="split-grid">
        <div class="white-card" style="padding: 2.2cqi 2.5cqi;">
          <h3 style="color: #0f172a; font-size: clamp(1.1rem, 2cqi, 1.5rem); margin-bottom: 1.2rem;">Mastery-based progress</h3>
          <ul style="margin: 0; padding-left: 1.2rem; color: #43546a; font-size: clamp(.85rem, 1.35cqi, 1.1rem); line-height: 1.7;">
            <li>0–4 skill proficiency ratings</li>
            <li>Work screenshots &amp; multi-attempt history</li>
            <li>Instant parent-ready progress summaries</li>
          </ul>
          <p style="margin-top: 1.4rem; color: #08684e; font-weight: 700; font-size: clamp(.82rem, 1.25cqi, 1rem);">Parents see growth trajectories instead of letter grades.</p>
        </div>
        <div class="stat-card">
          <span class="stat-label">Founder time back</span>
          <span class="stat-num">10+</span>
          <span class="stat-desc">hours back per week</span>
        </div>
      </div>
    </section>

    <!-- Slide 7: Live experience / Everroot Academy pilot (Mint/Light) -->
    <section class="slide mint-bg" aria-labelledby="title-7">
      <p class="label">Live experience &nbsp;/&nbsp; Everroot Academy pilot</p>
      <h2 id="title-7" tabindex="-1">Set up an Everroot studio live</h2>
      <div class="three-cards" style="margin-top: 2.2cqi;">
        <div class="white-card">
          <span class="step-badge">STEP 1</span>
          <h3 style="color: #0f172a;">Studio setup</h3>
          <p>Configure multi-age cohorts and inquiry themes on demand.</p>
        </div>
        <div class="white-card">
          <span class="step-badge">STEP 2</span>
          <h3 style="color: #0f172a;">Interactive studio</h3>
          <p>Experience the live whiteboard grid and mastery rubrics.</p>
        </div>
        <div class="white-card">
          <span class="step-badge">STEP 3</span>
          <h3 style="color: #0f172a;">Family invitations</h3>
          <p>Show how parents see portfolios and tuition invoices.</p>
        </div>
      </div>
      <p style="text-align: center; margin-top: 2cqi; color: #08684e; font-weight: 700; font-size: clamp(.88rem, 1.4cqi, 1.15rem);">
        The demo follows Everroot from studio setup through family onboarding.
      </p>
    </section>

    <!-- Slide 8: Next steps / Pilot with one studio (Dark Navy) -->
    <section class="slide close" aria-labelledby="title-8">
      <p class="label">Next steps</p>
      <h2 id="title-8" tabindex="-1">Pilot with Everroot Academy</h2>
      <div class="modules-slide" style="margin-top: 2cqi;">
        <div class="dark-anchor-card">
          <strong>One-studio kickoff</strong>
          <div class="sub-label">Direct onboarding</div>
          <div class="sub-title">Zero risk pilot</div>
        </div>
        <div class="stack-cards">
          <div class="stack-card" style="background: var(--navy-card); border-color: #35425a;">
            <strong style="color: #65e8b8;">Choose core modules to test</strong>
            <span style="color: var(--muted);">Start with gradebook, whiteboard, or billing.</span>
          </div>
          <div class="stack-card" style="background: var(--navy-card); border-color: #35425a;">
            <strong style="color: #65e8b8;">Agree on workflows and success measures</strong>
            <span style="color: var(--muted);">Track time saved and parent feedback.</span>
          </div>
          <div class="stack-card" style="background: var(--navy-card); border-color: #35425a;">
            <strong style="color: #65e8b8;">Schedule the kickoff</strong>
            <span style="color: var(--muted);">Set a date with Katelynn and the teaching team.</span>
          </div>
        </div>
      </div>
    </section>

  </main>

  <nav class="navigation" aria-label="Slide navigation" hidden>
    <span class="position" aria-live="polite"></span>
    <div class="progress" aria-label="Jump to slide"></div>
    <div class="arrows">
      <button type="button" data-previous aria-label="Previous slide" aria-keyshortcuts="ArrowLeft"><svg aria-hidden="true"><use href="#arrow-left"/></svg></button>
      <button type="button" data-next aria-label="Next slide" aria-keyshortcuts="ArrowRight"><svg aria-hidden="true"><use href="#arrow-right"/></svg></button>
    </div>
  </nav>
</div>

<script>
const slides = Array.from(document.querySelectorAll(".slide"));
const navigation = document.querySelector(".navigation");
const progress = navigation.querySelector(".progress");
const position = navigation.querySelector(".position");
const previous = navigation.querySelector("[data-previous]");
const next = navigation.querySelector("[data-next]");
let current = -1;

const pageButtons = slides.map((slide, index) => {{
  const button = document.createElement("button");
  button.type = "button";
  const title = slide.querySelector("h1, h2").textContent.trim();
  button.setAttribute("aria-label", `Slide ${{index + 1}}: ${{title}}`);
  button.addEventListener("click", () => showSlide(index, true));
  progress.append(button);
  return button;
}});

function showSlide(index, moveFocus = false) {{
  const destination = Math.max(0, Math.min(index, slides.length - 1));
  if (destination === current) return;

  current = destination;
  slides.forEach((slide, slideIndex) => {{
    slide.hidden = slideIndex !== current;
    pageButtons[slideIndex].setAttribute("aria-current", slideIndex === current ? "step" : "false");
  }});
  position.textContent = `${{String(current + 1).padStart(2, "0")}} / ${{String(slides.length).padStart(2, "0")}}`;
  previous.disabled = current === 0;
  next.disabled = current === slides.length - 1;
  if (moveFocus) {{
    slides[current].querySelector("h1, h2").focus({{ preventScroll: true }});
    window.scrollTo(0, 0);
  }}
}}

previous.addEventListener("click", () => showSlide(current - 1, true));
next.addEventListener("click", () => showSlide(current + 1, true));
document.addEventListener("keydown", (event) => {{
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  const destinations = {{ ArrowLeft: current - 1, ArrowRight: current + 1, Home: 0, End: slides.length - 1 }};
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

    print(f"Generated {output_html_path} ({len(html_content)} bytes)")

if __name__ == "__main__":
    build_html()
