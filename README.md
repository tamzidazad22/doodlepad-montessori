# Doodlepad — Operating System for Microschools

Platform for microschool operators: lesson planning, student management, parent communication, and scheduling in one place.

## Tech Stack

- **Next.js 16** (App Router, TypeScript)
- **Tailwind CSS**
- **Supabase** — Postgres DB, Auth, Row Level Security
- **Anthropic Claude API** — AI lesson plan generation

---

## Setup

### 1. Supabase Project

1. Go to [supabase.com](https://supabase.com) and create a new project
2. In the SQL Editor, run the full schema from `apps/web/src/lib/supabase/schema.sql`
3. Copy your project URL and anon key from **Settings → API**

### 2. Environment Variables

Edit `apps/web/.env.local`:

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key
ANTHROPIC_API_KEY=sk-ant-...
```

Get your Anthropic API key at [console.anthropic.com](https://console.anthropic.com).

### 3. Run Locally

```bash
pnpm install
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

---

## Features

| Module | Description |
|--------|-------------|
| **AI Lesson Planning** | Describe a class → get a complete lesson plan with multi-age differentiation, objectives, materials, activities. Auto-saved. |
| **Student Management** | Add/edit students, parent contacts, grade levels. |
| **Attendance Tracking** | Mark Present / Absent / Late / Excused per student per day. |
| **Scheduling** | Weekly calendar. Add color-coded class blocks by day and time. |
| **Parent Portal** | Send pinnable announcements. Parent directory with email links. |

---

## Database

See [`apps/web/src/lib/supabase/schema.sql`](apps/web/src/lib/supabase/schema.sql) — tables for schools, students, attendance, lesson_plans, schedules, announcements, and grades with Row Level Security.

## Deploy to Vercel

```bash
pnpm dlx vercel
```

Add all four env vars in Vercel **Settings → Environment Variables**.
