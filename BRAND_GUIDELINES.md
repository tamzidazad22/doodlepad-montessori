# Doodlepad brand guidelines

Use this as the source of truth for product UI decisions.

## Core

- Wordmark is `Doodlepad`, never `DoodlePad`.
- Use Plus Jakarta Sans everywhere.
- Build hierarchy with type, spacing, and one primary action per screen.
- Do not use `AI-powered`, `AI-native`, or `AI operating system` in product copy.
- Write for the user, not the product team. Avoid internal architecture or changelog copy.

## Tokens

```css
--navy: #0F172A;
--navy-hover: #1B2A4A;
--emerald: #10B981;
--emerald-dark: #0E9E72;
--slate: #64748B;
--slate-light: #94A3B8;
--line: #E2E8F0;
--bg: #F8FAFC;
--bg-soft: #F1F5F9;
--card: #FFFFFF;
--emerald-tint: rgba(16, 185, 129, 0.13);
--role-operator: #3B82F6;
--role-guide: #10B981;
--role-parent: #F59E0B;
--role-student: #8B5CF6;
--role-student-text: #6D28D9;
```

## UI Rules

- Primary buttons are navy with white text.
- Emerald is reserved for active states, selected states, progress, and live/available badges.
- Neutral icon tiles use `--bg-soft` and slate icons.
- Role accents are only wayfinding markers: eyebrow label, active-nav marker, and one contextual panel.
- Cards use white background, `--line` border, 13px radius, and the shared shadow tokens.
- Badges: available/live uses emerald tint; planned/inactive uses slate on `--bg-soft`.

## Role Accents

- Operator: blue
- Teacher / guide: emerald
- Parent: amber
- Student: violet

## Copy

- Sentence case for UI labels.
- Use active, outcome-focused CTAs: `Create lesson plan`, `Mark attendance`, `Send announcement`.
- Errors should say what happened and what to do next, without an `Error:` prefix.
