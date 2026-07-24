/**
 * Realistic course / discussion content for demo seed.
 * Adapted from docs/: Project Instruction, discussion guides (1–3), student thinking analysis.
 */

export const COURSE = {
  name: "CAD and Engineering Drawing — Product Design Project",
  description:
    "Southern University of Science and Technology style team project: select a problem, define vision and feasibility, develop a CAD concept, and express engineering design through modeling, assembly, and graphic communication. Phases: Problem Definition (15%), Proposed Concept (15%), Final Solution (40%), Presentation & overall performance (30%).",
  inviteCode: "COURSE2026",
  startDate: new Date("2025-09-01"),
  endDate: new Date("2026-01-15"),
} as const

/** Second course — multi-course dashboard + safe “leave course” demo (Jordan enrolled, no critical team). */
export const WARMUP_COURSE = {
  name: "CAD Sketching Warm-up (Pull Toy)",
  description:
    "Short warm-up before the main Product Design Project: individual sketching confidence builder (pull toy). Safe to leave without affecting ME102 teams.",
  inviteCode: "WARMUP26",
  startDate: new Date("2025-09-01"),
  endDate: new Date("2025-10-15"),
} as const

export const WARMUP_PROJECT = {
  name: "Pull Toy Sketching Studio",
  description:
    "Practice annotated sketching and idea boards. Not started for demo — open to show NOT_STARTED project status and empty team list.",
  startDate: new Date("2025-09-08"),
  endDate: new Date("2025-10-10"),
  maxGroupSize: 3,
} as const

/** Third course — teacher “No projects yet” empty state. */
export const SHELL_COURSE = {
  name: "Engineering Expression Elective (sandbox)",
  description: "Sandbox course with invite code only — use to demo creating the first project from an empty course.",
  inviteCode: "SANDBOX26",
  startDate: new Date("2026-02-01"),
  endDate: new Date("2026-06-30"),
} as const

export const PROJECT = {
  name: "Product Design Project (ME102)",
  description:
    "Design an assembly of components and utilize SolidWorks (or equivalent CAD) for the design. Each member owns at least one part of moderate-or-above complexity; the team delivers an overall assembly plus graphic communication of the engineering story (vision scenes, not modeling-only).",
  startDate: new Date("2025-10-06"),
  endDate: new Date("2026-01-10"),
  maxGroupSize: 4,
} as const

export const STAGE_DEFS = [
  {
    order: 1,
    name: "Problem Definition",
    description:
      "Individual brainstorming → three-idea posters → team topic decision → problem definition report (vision + feasibility + references).",
    aiTutorEnabled: true,
    guideText: `Phase 1 goals (from course Project Instruction):
- Individual: ≥20 ideas, pick top 5 with annotated A4 sketches (name, situation/observation, vision).
- Team: 2–4 idea posters (passion, vision, technical feasibility, references).
- Team report: final topic name, overview sketch, refined vision paragraph, design specification / tech issues to overcome, reference list.
Instructor 1:1 (Week 9): do NOT decide for the team — help convert shared interest into measurable scenes, then weigh feasibility (modeling difficulty, drawings/BOM availability, animation limits). Prefer topics where vision goes beyond “just build a 3D model”.`,
    selfCheckItems: [
      { id: "p1-brainstorm", label: "Individual top-5 ideas shared with the team" },
      { id: "p1-posters", label: "Three-idea posters drafted (passion / vision / feasibility)" },
      { id: "p1-vision", label: "Vision broken into 2–3 measurable scenes (not modeling-only)" },
      { id: "p1-feasibility", label: "Feasibility risks listed (geometry, drawings, BOM, animation)" },
      { id: "p1-refs", label: "References collected (video, drawings, patents, past projects)" },
    ],
  },
  {
    order: 2,
    name: "Concept Design",
    description:
      "Individual concepts → team merge → single concept, BOM, part ownership, concept sketch; refine after instructor consulting.",
    aiTutorEnabled: true,
    guideText: `Phase 2 goals:
- Each member proposes 3 concepts toward the agreed vision (talk to users; look at similar products).
- Team chooses ONE concept (vote/merge). Deliverables: title page, how-it-works paragraph + sketch, tentative BOM with materials, who models each custom part, references.
- After instructor consulting: submit refined concept report.
Reminder from discussion guide 2: CAD is a carrier — reverse from final expression (what story/scenes?) to check whether function breakdown and task split are complete. Suggest modeling+assembly by week 12–14; animation/rendering by week 15.`,
    selfCheckItems: [
      { id: "p2-concepts", label: "Each member contributed concept ideas" },
      { id: "p2-choice", label: "Single team concept selected with rationale" },
      { id: "p2-bom", label: "Tentative BOM with materials listed" },
      { id: "p2-owners", label: "Custom part ownership assigned (≥1 part per member)" },
      { id: "p2-refine", label: "Refined after instructor feedback" },
    ],
  },
  {
    order: 3,
    name: "Detailed Design & Expression",
    description:
      "Part detailing in CAD, assembly, animation/rendering, and graphic communication of the engineering vision.",
    aiTutorEnabled: false,
    guideText: `Phase 3 / Final solution focus (discussion guide 3):
- Check progress: all parts modeled? assembly done? stuck?
- Revisit vision: has tech difficulty caused vision to shrink — or confidence grown to enrich scenes?
- Keep expression goals (mechanism demo, exterior storytelling, history/tech narrative) aligned with earlier vision.
AI Tutor is OFF here so teams practice independent CAD execution and peer review.`,
    selfCheckItems: [
      { id: "p3-parts", label: "Each member’s custom part(s) modeled" },
      { id: "p3-assembly", label: "Overall assembly constrained" },
      { id: "p3-motion", label: "Key motion / animation plan defined" },
      { id: "p3-story", label: "Final poster/video scenes mapped to vision" },
    ],
  },
] as const

export const LECTURES: Array<{
  fileName: string
  originalName: string
  mimeType: string
  body: string
}> = [
  {
    fileName: "01-project-instruction.md",
    originalName: "Project Instruction for CAD and Engineering Drawing.md",
    mimeType: "text/markdown",
    body: `# Product Design Project — Instruction (excerpt)

Southern University of Science and Technology · CAD and Engineering Drawing

## Overview
Team project: design a solution to a problem of your choice using design methods and engineering expression (freehand sketching, CAD). Apply CAD skills, learn the product design process, and hone presentation / graphic communication.

Form teams by end of week 6, or be randomly assigned (check Blackboard in week 7).

## Grade weighting
1. **Problem Definition — 15%** (individual brainstorming 5%, 3-idea poster 5%, problem definition report 5%)
2. **Proposed Concept — 15%** (first concept report 10%, refined concept report 5%)
3. **Final Solution — 40%**
4. **Comprehensive Presentation & Overall Performance — 30%**

## Scoring criteria (each deliverable)
Content · Formatting · Apparent Effort · Professionalism (punctuality, participation, respect).

5% bonus for remarkable team effort. Peer assessment after the project modifies individual scores.

## Hard requirements
1. At least one part (moderate or above complexity) per team member.
2. Overall assembly containing parts designed by each member.

## Phase 1 highlights
- Individual: ≥20 ideas → top 5 annotated A4 sketches (name, situation, vision).
- Team posters: passion, vision, technical feasibility, references.
- Problem definition report: sketch + vision paragraph + design specification + references.

## Phase 2 highlights
Individual concepts → team discussion/merge → single concept + BOM + part owners + sketch → instructor consulting → refined report.

## Past project gallery
https://space.bilibili.com/507409196 · http://me102.mee.sustech.edu.cn/#/gallery/project
`,
  },
  {
    fileName: "02-topic-selection-discussion-guide.md",
    originalName: "（第一次）选题讨论简要指南.md",
    mimeType: "text/markdown",
    body: `# Week 9 · Topic Selection Discussion Guide (1st 1:1)

1. Pre-meeting questionnaire: has the team already reached consensus on a final topic? Answer shapes the meeting format.
2. Discuss **project vision** in depth. Principle: **do not decide for students** — present factors objectively so they decide.
3. When using CAD, what will you emphasize? Example (car topic): exterior? powertrain only? steering? historical popular science? combustion simulation? aero-informed structure?
4. Original product vs imitation of existing product → different research directions; originals need stronger feasibility/stability thinking.
5. Would teammates actually want to consume / use the product they design?
6. For teams underselling themselves: expand scope, add functions, merge needs.
7. End with 1–2 preferred options (ideally 1). If 2 remain, team reconvenes after the meeting.
8. Deliverable: A4 topic report — title, overview image, refined vision paragraph, feasibility paragraph, reference links from every member.
`,
  },
  {
    fileName: "03-concept-discussion-guide.md",
    originalName: "（第二次）概念设计讨论简要指南.md",
    mimeType: "text/markdown",
    body: `# Concept Design Discussion Guide (2nd consulting)

1. Questionnaire: current progress before the meeting.
2. Can the team start modeling immediately?
3. Revisit vision: does task breakdown still match vision? Fix drift or missing splits.
4. After the CAD model, how will you **comprehensively express** the story? CAD is a carrier — reverse from final expression to check concept completeness.
5. Horizontal comparison / competitive analysis: why interesting? how is novelty concrete?
6. End of meeting: detailed task decomposition for modeling ownership. Timeline hint: modeling+assembly weeks 12–14; animation/rendering week 15.
`,
  },
  {
    fileName: "04-tech-implementation-discussion-guide.md",
    originalName: "（第三次）概念设计讨论简要指南.md",
    mimeType: "text/markdown",
    body: `# Technical Implementation Discussion Guide (3rd check-in)

- Progress: all parts modeled? assembly done? not started?
- Blockers: can the team self-solve with references, or need instructor scaffolding?
- Revisit vision: CAD model is a tool — what complete story / scenes are you expressing?
- Has vision changed because tech was too hard (simplified) or confidence grew (enriched)?
- Schedule reminder: finish modeling/assembly by week 14; animation/rendering by week 15.
`,
  },
  {
    fileName: "05-instructor-notes-thinking-patterns.md",
    originalName: "student thinking analysis (instructor notes).md",
    mimeType: "text/markdown",
    body: `# Instructor notes — observed student thinking patterns

## Team formation
Familiar classmates · post topics in group chat · offer to join · wait for assignment.

## Brainstorming styles
- Innovative product from personal experience
- Existing object → CAD rebuild
- Fantasy / anime object → CAD rebuild
- No brainstorm; wait for teammates (missing HW)
Many sketches lack observation + vision text.

## Topic decision behaviors
Long discussion + Bilibili / past gallery research · interest + perceived modeling difficulty · chat-only voting · no meeting / no submit.

## Feasibility heuristics students use
Physical object to measure · found 3D model · 2D drawings · anime-only references · part count & SoftWorks limits (e.g. flexible assemblies).

## Coaching goal
Convert shared passion into **measurable scenes**, then stress-test geometry, drawings, BOM, animation, and expression — encourage exploration beyond “model exists”.
`,
  },
]

export const RUBRIC = {
  name: "ME102 PBL Thinking Rubric",
  criteria: `1. Problem framing — users/situation/observation stated; vision beyond “build a 3D model”; scenes are measurable
2. Evidence & research — references (drawings, videos, past projects, patents) actually used in decisions
3. Feasibility reasoning — geometry difficulty, data availability, BOM, animation/expression limits discussed honestly
4. Concept trade-offs — alternatives compared; originality vs imitation implications considered
5. Collaboration & process — task ownership, meeting quality, response to instructor consulting`,
}

/** Stage 1 drafts — realistic problem definition reports */
export const WORKS = {
  stitchS1: `## Problem Definition Report — Team Stitch Pro

**Topic:** Stitch Pro — interactive desk companion that reacts to study focus / break cues

### Vision (scenes)
1. Student starts a focus session → companion shifts to “study mode” pose and soft light.
2. Timer ends → stretch reminder animation (ears/arms) without phone distraction.
3. Desk clutter moment → companion “looks” toward the unfinished mug / notebook (story beat for final video).

### Design specification / issues to overcome
- Soft exterior vs internal skeleton: how to show both form language and a simple linkage without over-counting parts.
- Emotion expression with limited DOF (2–3 actuated joints) suitable for SolidWorks mates + basic animation.
- Each member owns ≥1 custom part (shell halves, linkage, base dock).

### Feasibility
Modeling difficulty moderate (course skills + light self-study). Reference: character proportion studies, desk-lamp linkages, past ME102 soft-product teams. Risk: over-scoping full electronics; keep electronics as visual props unless needed for the story.

### References
- Past ME102 gallery projects (character companions)
- Bilibili mechanism demos for short-throw linkages
- Desk ergonomics notes from orientation interviews (n=5 classmates)
`,

  stitchS2: `## Concept Design — Team Stitch Pro (working)

**Chosen concept:** Dock + soft shell + 2-DOF neck/ear linkage; “focus / break / clutter glance” as three animation states.

### BOM (tentative)
- Outer shell L/R (ABS visual) — Avery
- Internal neck linkage + pins — Jordan
- Weighted base / dock — Sam
- Hardware: M3 screws, bushing (purchased)

### How it works
Base dock holds posture; neck linkage nods between focus and break poses; ear flaps sell emotion in the stretch scene.

### Open items after instructor meeting
Quantify “clutter glance” as a camera-facing 15° yaw — avoid claiming AI vision in the storyboard.
`,

  stitchS3: `## Detailed Design notes — Team Stitch Pro
Shell fillets in progress. Assembly mates for neck linkage drafted. Animation storyboard still missing clutter-glance camera cut.`,

  walleS1: `## Problem Definition — Team Wall-E Rebuild

**Topic:** Wall-E style cleanup rover (CAD rebuild + short function demo)

### Vision
Show tank tread locomotion + folding solar panels + cube trash compaction as three beats. Emotional “lonely cleanup” scene for presentation.

### Feasibility
Many online drawings/models exist; part count risk high (treads). Instructor pushed us to cap custom parts and treat some tread segments as patterned features. Vision still slightly modeling-heavy — need clearer measurable scenes.

### References
Pixar model studies (non-commercial academic use), tracked vehicle mate tutorials, past ME102 robot teams.
`,

  walleS2: `## Concept — Team Wall-E
Single concept: simplified chassis + 8 tread instances + solar fold mate. BOM owners assigned. Still refining compaction arm stroke length.`,

  radialS1: `## Problem Definition — Team Radial Seven

**Topic:** Seven-cylinder radial engine — mechanism storytelling

### Vision scenes
1. Exploded view of master rod / link rods relationship.
2. Cutaway showing firing order intuition (simplified).
3. Slow-motion rotation with one piston highlighted.

### Feasibility
Geometry moderate–high; 2D references available; animation of radial arrangement is the teaching payoff. Part count managed by shared cylinder instance. Feasibility analysis covers mates and flexible vs rigid approximations.

### References
Historical radial engine cutaways, textbooks, ME102 engine gallery examples.
`,

  radialS2: `## Concept — Team Radial Seven
BOM: crankcase, master rod, link rod (pattern), piston+pin, valve cover (visual). Owners set. Refined after consulting: drop full valvetrain; keep visual covers.
`,

  radialS3: `## Detailed Design — Team Radial Seven
Crankcase + rods assembled. Piston pattern OK. Animation: one revolution draft. Poster scenes mapped to the three vision beats.`,

  clockS1: `## Problem Definition (incomplete) — Team Clockwork
Topic leaning toward mechanical cuckoo / antique clock. We listed interest but did not split vision into measurable scenes. Feasibility section mostly “find drawings online”. Need restart after instructor nudge.`,

  walleS3: `## Detailed Design — Team Wall-E
Chassis + patterned treads + solar fold mate assembled. Compaction arm stroke locked. Animation: locomotion → fold → compact. Ready to mark project complete after peer pass.`,

  radialS3Public: `## Detailed Design & Expression — Team Radial Seven (published)

### Delivered
- Crankcase, master/link rods, piston pattern assembled
- One-revolution animation draft
- Poster mapped to explode / cutaway / highlight-piston scenes

### Notes
Valvetrain descoped (visual covers only). Team marked stages complete — project completion recorded for archive demo.
`,
}

export const GROUP_SUMMARY_WALLE = `## AI group summary — Team Wall-E

### Progress
Problem Definition published; concept BOM underway; tread simplification decided. Activity slower than Stitch/Radial (WATCH).

### Risks
Emotional beat still thin; part-count discipline must hold through Detailed Design.

### Suggested moves
Ask for a one-line emotional scene before final video storyboard.
`

export const GROUP_SUMMARY_CLOCK = `## AI group summary — Team Clockwork

### Progress
Stalled after thin Problem Definition draft. Last activity >2 weeks (AT_RISK).

### Suggested moves
Restart with Guide 1 questionnaire + measurable scenes, or topic change meeting this week.
`

export const THINKING_ANALYSIS_AVERY = `## Thinking analysis — Avery Kim (Problem Definition)

### Framing
Early sketch-only habit improved after PM tutor nudge to add observation + vision sentences on A4 sheets.

### Collaboration
Supported Stitch Pro decision; drafted vision paragraph after PM thread on measurable scenes.

### Coaching
Keep horizontal comparison notes for Phase 2 novelty claims.
`

export const THINKING_ANALYSIS_MEI = `## Thinking analysis — Mei Wang (Problem Definition)

### Framing — Strong
Radial engine vision locked to three mechanism scenes early — avoided modeling-only trap.

### Feasibility — Strong
Honest about valvetrain scope; descoped with instructor alignment.

### Coaching
Carry scene labels into Final Solution poster captions verbatim.
`

export const DISCUSSIONS = {
  stitchTopicThread: {
    title: "Week 8 — sharing top ideas before we freeze the topic",
    content: `Per the assignment: share passion / vision / realization capability.

I (Jordan) still like Stitch Pro from my individual brainstorm — observation: people flip phones during focus blocks; vision: a desk companion that sells “break” without opening TikTok.

Avery brought a music-box Tom & Jerry idea; Sam floated a foldable phone stand. Let's not do chat-only voting — can we do 45 min tonight with the poster template?`,
  },
  stitchFeasibility: {
    title: "After 1st instructor meeting — scenes vs modeling",
    content: `Instructor reminder from the guide: don't ask them to pick for us; convert interest into measurable scenes.

We had three candidates. Wall-E rebuild felt safer (drawings everywhere) but vision collapsed to “make the model”. Stitch Pro had weaker drawings but clearer scenes (focus / stretch / clutter glance).

@PM — which candidate wins if we score by measurable scenes, not drawing availability?`,
  },
  stitchDof: {
    title: "Tech check — 2-DOF neck linkage refs",
    content: `Following up after we leaned Stitch Pro: soft character + linkage DOF still worries me.

@Tech — anyone / AI: is a simple 2-DOF neck realistic in SolidWorks for this course? Looking for a Bilibili-style short-throw linkage reference pattern.`,
  },
  walleScope: {
    title: "Part count panic — treads",
    content: `If we model every tread shoe we'll blow past ~20–50 parts and SoftWorks will hate us. Instructor said patterned features / simplified tracks are OK if the story still shows locomotion. Vote: simplify tracks, keep solar fold + compaction arm as the “wow” mates?`,
  },
  radialVision: {
    title: "Is radial engine “modeling-only”?",
    content: `Thinking-pattern trap from lecture notes: teams say vision = complete model. We should lock the three scenes (explode / cutaway / highlight piston) so the final video isn't just a turntable render.`,
  },
}

export const AI_REPLIES = {
  pmOnScenes: `PM take: freeze the user situation first — “desk worker protecting a focus block” — then list only scenes that a viewer can verify in ≤15s each. If a candidate topic cannot name two measurable scenes without saying “we’ll model it”, park it. Stitch Pro currently wins on scene clarity; Wall-E rebuild needs an emotional + mechanism beat written explicitly.`,
  pjOnPlan: `PjM take: tonight’s 45 min agenda — (1) 10 min each poster pitch, (2) score interest×feasibility on a 1–5 grid, (3) pick top 1–2, (4) assign who drafts vision vs feasibility paragraphs. Submit the A4 topic report before the Blackboard deadline; don’t leave it to chat emoji votes.`,
  techOnDof: `Tech mentor: for a character companion, budget 2 actuated DOF + appearance parts. Prefer pin joints you can mate and animate in SolidWorks over flexible bodies. Keep “sensors/AI” as storyboard props unless a member owns that CAD volume. Soft outer shell can be two shells with a gap; don’t simulate silicone.`,
}

export const TUTOR_SCRIPT: Array<{
  stageOrder: 1 | 2
  roleKey: "pm" | "pj" | "tech"
  turns: Array<{ msgRole: "user" | "assistant"; content: string; hoursAgo: number }>
}> = [
  {
    stageOrder: 1,
    roleKey: "pm",
    turns: [
      {
        msgRole: "user",
        content:
          "Our team keeps saying the vision is 'build a cute Stitch model'. How do we rewrite that using the instructor guide?",
        hoursAgo: 90,
      },
      {
        msgRole: "assistant",
        content:
          "Use the guide’s structure: situation → shared need → 2–3 measurable scenes. Example: (1) focus-mode pose when a session starts, (2) stretch reminder without unlocking a phone, (3) glance toward desk clutter. CAD becomes the carrier for those scenes, not the goal.",
        hoursAgo: 89.9,
      },
      {
        msgRole: "user",
        content: "Would an instructor accept a Wall-E rebuild if we only care about learning mates?",
        hoursAgo: 88,
      },
      {
        msgRole: "assistant",
        content:
          "They may allow it, but Week 9 coaching pushes vision beyond modeling. If you choose Wall-E, write mechanism scenes (tread motion, solar fold, compaction) and an emotional beat; otherwise it reads as imitation-for-CAD-practice.",
        hoursAgo: 87.9,
      },
    ],
  },
  {
    stageOrder: 1,
    roleKey: "pj",
    turns: [
      {
        msgRole: "user",
        content: "We are between Stitch Pro and a music-box idea. How should we run the decision meeting?",
        hoursAgo: 86,
      },
      {
        msgRole: "assistant",
        content:
          "Follow discussion guide 1: questionnaire first (consensus or not?), then vision factors, originality vs imitation, ‘would we use it?’, end with 1–2 options. Assign a timebox and a scribe for the A4 report sections.",
        hoursAgo: 85.9,
      },
      {
        msgRole: "user",
        content: "Who should own feasibility vs vision paragraphs?",
        hoursAgo: 84,
      },
      {
        msgRole: "assistant",
        content:
          "Split: one member drafts vision scenes from interviews; another lists geometry/drawing/BOM/animation risks; leader integrates references from everyone. Review together once — avoid three parallel unfinished docs.",
        hoursAgo: 83.9,
      },
    ],
  },
  {
    stageOrder: 1,
    roleKey: "tech",
    turns: [
      {
        msgRole: "user",
        content: "Is a soft character with linkages realistic for SolidWorks in this course?",
        hoursAgo: 82,
      },
      {
        msgRole: "assistant",
        content:
          "Yes if you constrain DOF and part count. Two shells + neck linkage + base is enough for ‘moderate complexity’ per member. Avoid full facial blendshapes; sell emotion with ear/arm rotation and lighting in the storyboard.",
        hoursAgo: 81.9,
      },
      {
        msgRole: "user",
        content: "What references should we collect before the consulting meeting?",
        hoursAgo: 80,
      },
      {
        msgRole: "assistant",
        content:
          "Per the report checklist: proportion/gesture refs, a similar linkage video, any measurable desk dimensions, and links each teammate actually opened. Empty reference lists are a common Week 10 failure mode in the instructor notes.",
        hoursAgo: 79.9,
      },
    ],
  },
  {
    stageOrder: 2,
    roleKey: "pm",
    turns: [
      {
        msgRole: "user",
        content: "How do we make novelty concrete for Stitch Pro vs a generic phone stand?",
        hoursAgo: 40,
      },
      {
        msgRole: "assistant",
        content:
          "Discussion guide 2 asks: why interesting? Make novelty testable — e.g., ‘break reminder without app UI’ and ‘clutter glance as a narrative beat’. A phone stand that only props the device fails that bar.",
        hoursAgo: 39.9,
      },
    ],
  },
  {
    stageOrder: 2,
    roleKey: "pj",
    turns: [
      {
        msgRole: "user",
        content: "Can we start modeling before the BOM is stable?",
        hoursAgo: 38,
      },
      {
        msgRole: "assistant",
        content:
          "Guide 2: if you cannot start modeling, the concept split is incomplete. Freeze custom parts and owners first; purchased hardware can stay approximate. Modeling without owners causes duplicate work and empty Phase 2 reports.",
        hoursAgo: 37.9,
      },
    ],
  },
]

export const THINKING_ANALYSIS_JORDAN = `## Thinking analysis — Jordan Lee (Problem Definition)

### 1. Problem framing — Strong
Moved from “build Stitch” to three measurable scenes after PM tutor + instructor guide language. Situation (phone distraction during focus) is explicit.

### 2. Evidence & research — Good
References started thin; later thread asks for Bilibili linkage refs and classmate interviews (n=5). Still lighter than engine teams with drawing packs.

### 3. Feasibility reasoning — Good
Tech tutor exchange correctly caps DOF and treats electronics as props. Soft-body risk acknowledged.

### 4. Concept trade-offs — Good
Compared Wall-E rebuild (safer drawings, weaker vision) vs Stitch Pro (clearer scenes, harder form). Documented choice rationale in team discussion.

### 5. Collaboration & process — Strong
Pushed for timed meeting instead of chat voting; agenda matches discussion guide 1.

### Coaching
- Add one competitor / horizontal comparison paragraph before Phase 2 freeze.
- Keep “AI vision” out of the storyboard unless CAD-owned.
`

export const THINKING_ANALYSIS_RILEY = `## Thinking analysis — Riley Chen (Problem Definition)

### 1. Problem framing — Developing
Topic clear (Wall-E rover) but early drafts read modeling-first. Peer/instructor pressure to name locomotion / solar / compaction scenes is helping.

### 2. Evidence — Strong
Abundant external models/drawings; risk is over-reliance without scene writing.

### 3. Feasibility — Mixed
Part-count panic on treads shows healthy instinct; simplification plan is appropriate.

### Coaching
- Write the emotional beat explicitly so Final Solution ≠ turntable only.
`

export const GROUP_SUMMARY_STITCH = `## AI group summary — Team Stitch Pro

### Progress
Problem Definition published with scene-based vision; Concept Design BOM/owners drafted; Detailed Design started (shell + linkage). Heavy AI Tutor use (PM/PjM/Tech) and @AI discussion replies aligned with course guides.

### Strengths
- Escaped modeling-only vision trap common in instructor notes.
- Process discipline (timed decision meeting, split drafting).

### Risks
- Soft exterior detailing may slip schedule before week 14 assembly target.
- Clutter-glance scene still under-specified for camera/animation.

### Suggested instructor moves
1. Confirm DOF budget in next consulting.
2. Ask for horizontal comparison paragraph.
3. Check Phase 3 animation storyboard against the three scenes.
`

export const GROUP_SUMMARY_RADIAL = `## AI group summary — Team Radial Seven

### Progress
Strong mechanism storytelling; Stage 1–2 solid; Stage 3 assembly advanced. Lower AI Tutor volume than Stitch Pro but clear scene discipline.

### Watch
Valvetrain correctly descoped — ensure poster does not still promise it.
`

export const INTERVENTIONS = {
  stitchScenes: `Good progress escaping “model = vision”. Before you freeze Phase 2, add one horizontal comparison (why not a plain phone stand?) and quantify the clutter-glance yaw so animation has a number to hit.`,
  stitchLink: `Discussion guide 1 deliverable reminder: A4 report needs references from EVERY member — not only the leader’s Bilibili links.`,
  walleParts: `Tread part-count risk is real. Patterned/simplified tracks are acceptable if locomotion remains readable in the video. Write the three mechanism beats into the problem report so this does not stay a pure rebuild.`,
  clockRisk: `Team Clockwork: activity has gone quiet and the problem report still lacks measurable scenes. Please reconvene using Guide 1 structure this week, or request a topic restart meeting.`,
}
