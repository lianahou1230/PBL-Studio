w'x

# PBL Studio — Project-Based Learning for University Courses

A **Project-Based Learning (PBL)** web app for university classrooms: course enrollment, team formation, staged collaboration, instructor monitoring & interventions, a peer showcase gallery, and basic analytics. Product requirements: [`prd.md`](./prd.md).

## Stack

| Area      | Tech                                                                            |
| --------- | ------------------------------------------------------------------------------- |
| Framework | [Next.js](https://nextjs.org/) 16 (App Router)                                   |
| Language  | TypeScript                                                                      |
| UI        | React 19, Tailwind CSS 4, Radix UI, shadcn-style components                     |
| Data      | [Prisma](https://www.prisma.io/) ORM, **SQLite** by default in development |
| Forms     | React Hook Form, Zod                                                            |
| Other     | bcryptjs (passwords), Vercel Analytics                                          |

## Requirements

- **Node.js** 18.18+ (20 LTS recommended)
- **npm** (or a compatible package manager)

## Getting started

The source package does **not** include `node_modules`, `.next`, the local database `prisma/dev.db`, or uploads under `public/uploads/`.

### 1. Enter the project directory

```powershell
cd SchoolAI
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

| Variable          | Description                                                       |
| ----------------- | ----------------------------------------------------------------- |
| `DATABASE_URL`  | Database URL; default`file:./dev.db` (SQLite under `prisma/`) |
| `MAX_UPLOAD_MB` | Max upload size in MB                                             |
| `COZE_*`        | Optional Coze / AI workflow keys — do not commit secrets         |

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

| Role       | Email                   | Password       |
| ---------- | ----------------------- | -------------- |
| Instructor | `teacher@example.com` | `teacher123` |
| Student    | `student@example.com` | `student123` |

Demo enrollment code (**case-sensitive**): `COURSE2026`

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

Delete `prisma/dev.db`, migrate again, then optionally `npm run prisma:seed`.

**Uploads**

Files are stored in `public/uploads/` (created on first upload).

## npm scripts

| Command                     | Purpose                            |
| --------------------------- | ---------------------------------- |
| `npm run dev`             | Local development                  |
| `npm run build`           | Production build                   |
| `npm run start`           | Run production server              |
| `npm run lint`            | ESLint                             |
| `npm run prisma:generate` | Generate Prisma Client             |
| `npm run prisma:migrate`  | Apply migrations (`migrate dev`) |
| `npm run prisma:seed`     | Run`prisma/seed.ts`              |

## Layout (summary)

```
app/                 # App Router pages + API route handlers
  api/               # REST-style APIs (auth, courses, projects, discussion, instructor)
  login/             # Sign-in page
  page.tsx           # Main shell (student dashboard / instructor workspace)
components/          # UI (dashboard, course, project workspace, instructor)
lib/                 # Helpers + API client
prisma/
  schema.prisma
  migrations/
  seed.ts
public/              # Static assets; uploads under public/uploads/
```

## Docs

- Requirements: [`prd.md`](./prd.md)

## Packaging

When distributing source, exclude:

- `node_modules/`
- `.next/`
- `prisma/dev.db`
- User uploads in `public/uploads/`
- `.env` (ship `.env.example` only)
