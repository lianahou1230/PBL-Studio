# PBL Studio

A **Project-Based Learning (PBL)** web app for university classrooms: invite-code enrollment, team formation, staged collaboration and deliverable publishing, peer co-creation showcase, instructor monitoring and interventions, plus collaboration health scoring and basic analytics.

## Features

### Auth and roles

- Student / teacher registration and sign-in (cookie-based session)
- Unauthenticated visits to `/` redirect to `/login`; protected APIs require a valid session
- “Forgot password” is a demo placeholder (no real email service wired up)

### Student

- **Dashboard**: todo notifications, join a course with an invite code, my courses / projects
- **Course home**: announcements (read tracking), leave course, open projects
- **Team formation**: create a team (optional research direction), apply to join, leader approve / reject, leave team
- **Project workspace**: per-stage drafts, snapshots, self-check lists, attachments, publish stage work, mark project complete
- **Discussion**: posts / replies / likes, with attachments and @instructor mentions
- **Co-creation hub**: browse other teams’ published stage work, like and comment

### Instructor

- **Dashboard**: course / project overview, teams needing attention, pending reminders (including student @mentions)
- **Course management**: create courses (invite code), publish / pin announcements, course details
- **Project management**: create projects (default 5-stage scaffold; configurable guides / self-check items / AI Tutor flags), edit stages
- **Project monitor**: team progress, collaboration health, process timeline, interventions (optional link / attachment; local templates)
- **Co-creation analytics**: cross-team deliverables and engagement; CSV export for project data

## Stack

| Area | Tech |
|------|------|
| Framework | [Next.js](https://nextjs.org/) 16 (App Router) |
| Language | TypeScript |
| UI | React 19, Tailwind CSS 4, Radix UI (shadcn-style components) |
| Data | [Prisma](https://www.prisma.io/) + **SQLite** (default for development) |
| Forms / validation | React Hook Form, Zod |
| Other | bcryptjs (password hashing), local file uploads (`public/uploads/`) |

## Requirements

- **Node.js** 18.18+ (20 LTS recommended)
- **npm** (ships with Node.js) — this repo uses **npm** and commits `package-lock.json` only

## Getting started

The source package does **not** include `node_modules`, `.next`, the local database `prisma/dev.db`, or user files under `public/uploads/`.

Use **npm** for install and scripts so versions match `package-lock.json`.

### 1. Enter the project directory

```powershell
cd "PBL Studio"
```

### 2. Environment variables

**Windows (PowerShell / CMD):**

```powershell
copy .env.example .env
```

**macOS / Linux:**

```bash
cp .env.example .env
```

| Variable | Description |
|----------|-------------|
| `DATABASE_URL` | Database URL; default `file:./dev.db` (SQLite under `prisma/`) |
| `MAX_UPLOAD_MB` | Max upload size in MB; default `10` |
| `COZE_*` | Optional; reserved for future Coze / AI workflows — do not commit secrets |

### 3. Install dependencies

```bash
npm install
```

### 4. Initialize the database

```bash
npm run prisma:generate
npm run prisma:migrate
```

### 5. (Optional) Seed demo data

```bash
npm run prisma:seed
```

| Role | Email | Password |
|------|-------|----------|
| Instructor | `teacher@example.com` | `teacher123` |
| Student | `student@example.com` | `student123` |

Demo course invite code (**case-sensitive**): `COURSE2026`

Seed data includes one sample course, an in-progress project (with stages), the student already on a team, and two course announcements.

### 6. Start the dev server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### 7. Production build (optional)

```bash
npm run build
npm run start
```

## Default project stages

New engineering PBL projects are scaffolded with five stages (editable by instructors):

1. Problem framing
2. Concept generation
3. Feasibility review
4. Prototyping
5. Test & reflect

Some stages enable `aiTutorEnabled` by default. Coze-related env vars are reserved for a future integration; they are configuration placeholders today.

## npm scripts

| Command | Purpose |
|---------|---------|
| `npm run dev` | Local development |
| `npm run build` | Production build |
| `npm run start` | Run production server |
| `npm run prisma:generate` | Generate Prisma Client |
| `npm run prisma:migrate` | Apply migrations (`migrate dev`) |
| `npm run prisma:seed` | Run `prisma/seed.ts` |

## Layout

```
app/                 # App Router pages + API route handlers
  api/               # REST-style APIs
    auth/            # Login / register / logout / me / forgot password
    courses/         # Course detail, announcements, leave course
    invites/         # Join course by invite code
    me/              # My courses / projects / todos
    projects/        # Teams, workspace, discussion, co-creation, complete project
    teacher/         # Instructor courses / projects / monitor / interventions / analytics / export
    stage-works/     # Stage work detail, comments, likes
    uploads/         # File upload
  login/             # Sign-in page
  page.tsx           # Main shell (student dashboard / instructor workspace; client view switching)
components/          # UI (dashboard, course, project, teacher, shared)
lib/                 # Auth, DB, API client, collaboration health, notifications, etc.
prisma/
  schema.prisma
  migrations/
  seed.ts
public/              # Static assets; uploads under public/uploads/
middleware.ts        # Session gate (`/`, `/login`, protected APIs)
```

## Main API groups

| Prefix | Purpose |
|--------|---------|
| `/api/auth/*` | Authentication and sessions |
| `/api/invites/join-course` | Join a course with an invite code |
| `/api/me/*` | Current user’s courses, projects, todos |
| `/api/courses/*` | Courses and announcements (student view) |
| `/api/projects/*` | Teams, workspace, discussion, co-creation, timeline |
| `/api/teacher/*` | Instructor courses / projects / monitor / interventions / analytics / CSV export |
| `/api/stage-works/*`, `/api/discussions/*` | Deliverable and discussion interactions |
| `/api/uploads` | Local file upload |

## Troubleshooting

**Port 3000 in use**

```powershell
$env:PORT=3001; npm run dev
```

**Missing tables or stale Prisma Client**

```bash
npm run prisma:generate
npm run prisma:migrate
```

**Reset local data**

Delete `prisma/dev.db` (and related files such as `-journal` in the same folder), migrate again, then optionally `npm run prisma:seed`.

**Uploads**

Files are stored in `public/uploads/` (created on first upload). Size is limited by `MAX_UPLOAD_MB`.

## Packaging

When distributing source, exclude:

- `node_modules/`
- `.next/`
- `prisma/dev.db` (and other `*.db` files)
- User files under `public/uploads/`
- `.env` (ship `.env.example` only)
- Alternate lockfiles (`pnpm-lock.yaml`, `yarn.lock`) — keep `package-lock.json`
