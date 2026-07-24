# PBL Studio — Project-Based Learning for University Courses

A **Project-Based Learning (PBL)** web app for university classrooms: course enrollment, team formation, staged collaboration, instructor monitoring & interventions, a peer showcase gallery, AI tutoring / analysis, and basic analytics.

**Quick start:** clone → `npm install` → migrate → `npm run prisma:seed:demo` → `npm run dev` → open [http://localhost:3000](http://localhost:3000).

- Implemented features: [`FEATURES.md`](./FEATURES.md)
- Product walkthrough video (GitHub Release asset): [PBL Studio demo Intro Video](https://github.com/lianahou1230/PBL-Studio/releases/download/demo-video-v1/PBL%20Studio%20demo%20Intro%20Video.mp4)

## Stack

| Area      | Tech                                                                            |
| --------- | ------------------------------------------------------------------------------- |
| Framework | [Next.js](https://nextjs.org/) 16 (App Router)                                  |
| Language  | TypeScript                                                                      |
| UI        | React 19, Tailwind CSS 4, Radix UI, shadcn-style components                     |
| Data      | [Prisma](https://www.prisma.io/) ORM, **SQLite** by default in development      |
| Forms     | React Hook Form, Zod                                                            |
| AI        | DeepSeek (`DEEPSEEK_*`) — Tutor, @AI, group summary, thinking analysis, Compare |
| Other     | bcryptjs (passwords), Vercel Analytics, mammoth / pdf-parse (lecture text)      |

## Requirements

- **Node.js** 18.18+ (20 LTS recommended)
- **npm** (recommended; matches `package-lock.json` — avoid mixing with pnpm unless you know you need it)
- Optional: **DeepSeek API key** for AI features (app runs without it; AI calls fail until set)

## Getting started

### 1. Clone the repository

```bash
git clone https://github.com/lianahou1230/PBL-Studio.git
cd PBL-Studio
```

The repo does **not** include `node_modules`, `.next`, `prisma/dev.db`, or `public/uploads/`. The demo intro video is **not** in the Git tree; download it from the [Release](https://github.com/lianahou1230/PBL-Studio/releases/tag/demo-video-v1) if you want the walkthrough offline.

### 2. Environment variables

**Windows (PowerShell / CMD):**

```powershell
copy .env.example .env
```

**macOS / Linux:**

```bash
cp .env.example .env
```

| Variable            | Description                                                                  |
| ------------------- | ---------------------------------------------------------------------------- |
| `DATABASE_URL`      | Database URL; default `file:./dev.db` (SQLite under `prisma/`)               |
| `MAX_UPLOAD_MB`     | Max upload size in MB (default `10`)                                         |
| `DEEPSEEK_API_KEY`  | DeepSeek API key for AI Tutor / summaries / analysis — do not commit secrets |
| `DEEPSEEK_API_BASE` | Optional; default `https://api.deepseek.com`                                 |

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

Minimal PBL data:

```bash
npm run prisma:seed
```

**Demo seed** (recommended for the full PBL + AI walkthrough: Tutor, lecture KB, @AI, thinking analysis, group summary, AI Compare, Showcase peer review, interventions, applications, multi-team health):

```bash
npm run prisma:seed:demo
```

Narrative adapted from ME102 Product Design Project materials (course / discussion / thinking content lives in `scripts/seed-demo-content.ts`). Demo seed also recreates lecture files under `Lecture Files/` as needed.

| Role       | Email                 | Password     |
| ---------- | --------------------- | ------------ |
| Instructor | `teacher@example.com` | `teacher123` |
| Student    | `student@example.com` | `student123` |

Extra demo students (password `student123`):
`avery@`, `sam@`, `riley@`, `casey@`, `jade@`, `owen@`, `mei@`, `hao@`, `lin@`, `yuki@`, `theo@`, `iris@`, `noah@`, `quinn@`, `eva@example.com`.

Empty instructor dashboard: `empty.teacher@example.com` / `teacher123`.

| Invite       | Course                          | Role in demo video                                |
| ------------ | ------------------------------- | ------------------------------------------------- |
| `COURSE2026` | ME102 Product Design            | Main PBL + AI story                               |
| `WARMUP26`   | CAD Sketching Warm-up           | Multi-course + Leave Course + NOT_STARTED project |
| `SANDBOX26`  | Engineering Expression Elective | Teacher empty “create project”                    |

These invite codes map to scenes in the [demo intro video](https://github.com/lianahou1230/PBL-Studio/releases/download/demo-video-v1/PBL%20Studio%20demo%20Intro%20Video.mp4).

### 6. Start the dev server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Unauthenticated users are redirected to `/login`.

### 7. Production (optional)

```bash
npm run build
npm run start
```

## Troubleshooting

**Port 3000 in use**

```powershell
$env:PORT=3001; npm run dev
```

**Database / missing tables**

```bash
npm run prisma:generate
npm run prisma:migrate
```

**Reset local data**

Delete `prisma/dev.db`, migrate again, then optionally:

```bash
npm run prisma:seed:demo
```

**AI features not responding**

Set `DEEPSEEK_API_KEY` in `.env` and restart the dev server.

**Uploads**

General files land in `public/uploads/` (created on first upload). Course lectures go under `Lecture Files/` with text extraction for the knowledge base. Both are **runtime-generated** — do not commit them; `prisma:seed:demo` recreates the demo lecture set.

## npm scripts

| Command                    | Purpose                                    |
| -------------------------- | ------------------------------------------ |
| `npm run dev`              | Local development                          |
| `npm run build`            | Production build                           |
| `npm run start`            | Run production server                      |
| `npm run lint`             | ESLint                                     |
| `npm run prisma:generate`  | Generate Prisma Client                     |
| `npm run prisma:migrate`   | Apply migrations (`migrate dev`)           |
| `npm run prisma:seed`      | Minimal seed (`prisma/seed.ts`)            |
| `npm run prisma:seed:demo` | Full demo dataset (`scripts/seed-demo.ts`) |
| `npm run test:e2e`         | Playwright end-to-end tests                |

## Layout (summary)

```
app/                 # App Router pages + API route handlers
  api/               # REST APIs (auth, courses, projects, discussion, teacher, AI)
  login/             # Sign-in / register
  page.tsx           # Main SPA shell (student dashboard / instructor workspace)
components/          # UI (dashboard, course, project, showcase, teacher, shared)
lib/                 # Auth, API client, DeepSeek, health, lecture extract, etc.
prisma/
  schema.prisma
  migrations/
  seed.ts            # Minimal seed
scripts/
  seed-demo.ts       # Full demo seed
  seed-demo-content.ts
tests/               # Playwright specs
public/              # Static assets; uploads under public/uploads/ (gitignored)
Lecture Files/       # Runtime lecture uploads (gitignored / recreated by demo seed)
FEATURES.md          # Implemented feature inventory
```

## Docs

- Implemented features: [`FEATURES.md`](./FEATURES.md)
- Demo intro video: [Release `demo-video-v1`](https://github.com/lianahou1230/PBL-Studio/releases/tag/demo-video-v1) ([direct download](https://github.com/lianahou1230/PBL-Studio/releases/download/demo-video-v1/PBL%20Studio%20demo%20Intro%20Video.mp4))

## Do not commit

Keep these out of Git (already covered by `.gitignore` where applicable):

- `node_modules/`, `.next/`
- `prisma/dev.db` (and other `*.db` files)
- `.env` (ship [`.env.example`](./.env.example) only)
- `public/uploads/`
- Runtime copies under `Lecture Files/*/`
- The large demo `.mp4` — attach it to a [GitHub Release](https://github.com/lianahou1230/PBL-Studio/releases) instead of the Git tree
