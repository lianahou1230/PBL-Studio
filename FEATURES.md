# PBL Studio — Implemented Features

> Inventory based on the current codebase (pages, APIs, Prisma, UI components).  
> **Shipped capabilities only** — no roadmap items. The UI is an SPA: routes are `/` and `/login`; other views are switched via the main shell `ViewState`.

---

## 1. Auth & session

| Capability | Role | Notes |
|------------|------|-------|
| Sign in / sign up | Student / instructor | Email + password; role selected at registration |
| Current user / sign out | Both | Cookie session; unauthenticated users redirect to `/login` |
| Forgot password | — | UI entry exists; API returns a stub success response — **no email is sent** |

---

## 2. Student: dashboard & courses

- **Todos**: instructor interventions, replies, cross-group comments, team application outcomes, announcements; mark as read and navigate
- **Join by invite code** / **leave course**
- **My courses / projects** (with project status)
- **Course home**: details, project entry points, announcement list / pin / read

---

## 3. Instructor: dashboard & course / project management

- **Instructor dashboard**: course and project overview, at-risk groups, Showcase preview, @mention and student-reply reminders
- **Create course**: name, description, dates, invite code
- **Course detail**: student roster, invite code, project list, announcement CRUD / pin, stage config (guidelines, sample resources, self-check items, AI Tutor toggle), lecture files, thinking analysis entry, AI interaction log
- **Create project**: attach to course, stage scaffold (default 5 stages), team size cap, per-stage AI Tutor toggle
- **Update stage config**: guideline copy, sample resources, self-check checklist, AI Tutor toggle

---

## 4. Student: projects, teams & stage work

- **Project intro / teaming**: background and timeline; create team (optional research focus), apply, leader approve / reject, cancel application, leave team
- **Workspace**: multi-stage switching; draft save (with snapshots), publish / update publish / unpublish to Showcase, mark stage complete; attachments
- **Self-check checklist**: instructor-defined items + student checks / notes
- **Complete project**: group-level completion after stages are done
- **Instructor interventions**: visible in the workspace by stage
- **Group process timeline**: drafts, publishes, completions, discussion, interventions, comments, etc.
- **Group health**: HEALTHY / WATCH / AT_RISK from activity; collaboration health score for instructor monitoring

Default stage scaffold: Problem framing → Concept generation → Feasibility review → Prototyping → Test & reflect (AI Tutor on for some stages by default).

---

## 5. In-group discussion

- Posts (optional stage / group link), replies, post likes; attachments
- **@instructor**: mention token → instructor dashboard reminder
- **@AI**: pick PM / PjM / Tech → AI Tutor reply with role badge

---

## 6. Showcase (peer co-creation gallery)

- **Student hub**: published stage work; filter / search / sort
- **Work detail**: content, attachments, likes, nested comments / replies, comment likes; @instructor supported
- **In workspace**: likes and activity on the group’s published work
- **Cross-group comment notifications** → student todos

---

## 7. Instructor: monitor, intervene, analytics & export

- **Project monitor**: per-group update status, collaboration health score / labels, filters, single or bulk reminders
- **Interventions**: stage-level / team-level; body, links, attachments; templates stored in browser `localStorage`
- **Group detail**: stage work, discussion, intervention history; send intervention; **AI group summary** (load / regenerate)
- **CSV export**: project monitoring data
- **Showcase analytics**: by course / project / stage; publish / like / comment counts, active students; content and student rankings

---

## 8. AI (DeepSeek)

Requires `DEEPSEEK_API_KEY`. Lecture KB text comes from course lecture extraction (`LectureFile.extractedText`).

| Feature | Role | Notes |
|---------|------|-------|
| **AI Tutor** | Student (when enabled for the stage) | PM / PjM / Tech; chat history; stage context + lecture KB |
| **@AI discussion reply** | Student | Auto Tutor reply after a post, with role tag |
| **Lecture knowledge base** | Instructor upload | txt / md / docx / pdf text extraction for Tutor / summaries |
| **AI group summary** | Instructor | Summarize group activity; persisted for reuse |
| **Thinking analysis** | Instructor | One rubric per course; generate per student + stage; exportable |
| **AI interaction log** | Instructor | Tutor (and related) messages + CSV export |
| **AI Compare** | Student | In Showcase, compare another group’s public draft with your group’s same-stage work |

---

## 9. Notifications

Types: instructor intervention, instructor mentioned, instructor reply, system alert, student message reply, cross-group comment, team application approved / rejected.  
Student todos also fold in course announcements; instructors get mention / reply reminder streams.

---

## 10. Uploads

- General uploads → `public/uploads/` (discussion, stage work, intervention, comment attachments)
- Lecture uploads → `Lecture Files/` + text extraction (~20MB cap)
- Size limits via `MAX_UPLOAD_MB` and related config

---

## 11. Demo / seed

| Command | Contents |
|---------|----------|
| `npm run prisma:seed` | Minimal demo data |
| `npm run prisma:seed:demo` | Full-path demo (Tutor, lectures, @AI, thinking analysis, summary, Compare, Showcase, interventions, applications, multi-group health, etc.) |

Accounts and invite codes: [README.md](./README.md). Product walkthrough: [demo intro video (Release)](https://github.com/lianahou1230/PBL-Studio/releases/download/demo-video-v1/PBL%20Studio%20demo%20Intro%20Video.mp4).

---

## Appendix: main API domains

| Domain | Summary |
|--------|---------|
| Auth | login / register / me / logout / forgot-password (stub) |
| Me | courses / projects / todos (+ read) |
| Invites / Courses | join, course detail, leave, announcements (+ read) |
| Projects (student) | detail, workspace, complete, discussion, full teaming flow, stage work, timeline, Showcase, AI Tutor |
| Stage works | detail, like, comments, AI Compare |
| Uploads | general file upload |
| Teacher | dashboard, courses / announcements / lectures / rubric / thinking analysis / AI interactions, project create & stage config, monitor / export, group detail / interventions / AI summary, Showcase analytics, reminder read |
