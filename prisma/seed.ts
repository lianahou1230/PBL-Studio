/**
 * Multi-group evaluation seed for teacher-side testing & thesis Ch6 fixtures.
 *
 * Recommended size: **8 teams** — enough to cover:
 *   normal / warning / danger / no-update recency tiers,
 *   entry vs completion denominators, publish/unpublish mix,
 *   discussion + snapshots, group & individual interventions,
 *   inactive-member equity signals — without an unmaintainable mega-seed.
 *
 * Accounts (password `student123` / `teacher123`):
 *   teacher@example.com
 *   student@example.com  (= s01, Team Alpha leader — backward compatible)
 *   s02@example.com … s16@example.com
 *
 * Course invite (case-sensitive): COURSE2026
 */
import {
  GroupApplicationStatus,
  NotificationType,
  PrismaClient,
  ProjectStatus,
  StageWorkStatus,
  UserRole,
} from "@prisma/client"
import bcrypt from "bcryptjs"
import { DEFAULT_PROJECT_STAGES_DATA } from "../lib/default-project-stages"
import { NOTIFICATION_TITLE } from "../lib/ui-labels"

const prisma = new PrismaClient()

const MS_DAY = 86_400_000

function daysAgo(days: number) {
  return new Date(Date.now() - days * MS_DAY)
}

function hoursAgo(hours: number) {
  return new Date(Date.now() - hours * 3_600_000)
}

async function wipe() {
  await prisma.stageWorkCommentLike.deleteMany()
  await prisma.stageWorkLike.deleteMany()
  await prisma.stageWorkComment.deleteMany()
  await prisma.stageWorkSnapshot.deleteMany()
  await prisma.discussionReplyLike.deleteMany()
  await prisma.discussionPostLike.deleteMany()
  await prisma.discussionReply.deleteMany()
  await prisma.discussionPost.deleteMany()
  await prisma.notification.deleteMany()
  await prisma.teacherIntervention.deleteMany()
  await prisma.stageWork.deleteMany()
  await prisma.groupApplication.deleteMany()
  await prisma.groupMembership.deleteMany()
  await prisma.group.deleteMany()
  await prisma.projectStage.deleteMany()
  await prisma.project.deleteMany()
  await prisma.announcementRead.deleteMany()
  await prisma.announcement.deleteMany()
  await prisma.courseMember.deleteMany()
  await prisma.course.deleteMany()
  await prisma.session.deleteMany()
  await prisma.upload.deleteMany()
  await prisma.user.deleteMany()
}

type StudentSpec = { key: string; name: string; email: string }

async function main() {
  await wipe()

  const teacherPassword = await bcrypt.hash("teacher123", 10)
  const studentPassword = await bcrypt.hash("student123", 10)

  const teacher = await prisma.user.create({
    data: {
      name: "Dr. Alice Chen",
      email: "teacher@example.com",
      passwordHash: teacherPassword,
      role: UserRole.TEACHER,
      lastActiveAt: hoursAgo(1),
    },
  })

  const studentSpecs: StudentSpec[] = [
    { key: "s01", name: "Jordan Lee", email: "student@example.com" },
    { key: "s02", name: "Sam Okonkwo", email: "s02@example.com" },
    { key: "s03", name: "Priya Nair", email: "s03@example.com" },
    { key: "s04", name: "Chris Evans", email: "s04@example.com" },
    { key: "s05", name: "Mei Chen", email: "s05@example.com" },
    { key: "s06", name: "Alex Rivera", email: "s06@example.com" },
    { key: "s07", name: "Nina Petrova", email: "s07@example.com" },
    { key: "s08", name: "Omar Haddad", email: "s08@example.com" },
    { key: "s09", name: "Taylor Brooks", email: "s09@example.com" },
    { key: "s10", name: "Yuki Tanaka", email: "s10@example.com" },
    { key: "s11", name: "Luis Romero", email: "s11@example.com" },
    { key: "s12", name: "Aisha Khan", email: "s12@example.com" },
    { key: "s13", name: "Ben Carter", email: "s13@example.com" },
    { key: "s14", name: "Sofia Rossi", email: "s14@example.com" },
    { key: "s15", name: "Ethan Park", email: "s15@example.com" },
    { key: "s16", name: "Grace Kim", email: "s16@example.com" },
  ]

  const students: Record<string, { id: string; name: string; email: string }> = {}
  for (const spec of studentSpecs) {
    const user = await prisma.user.create({
      data: {
        name: spec.name,
        email: spec.email,
        passwordHash: studentPassword,
        role: UserRole.STUDENT,
        lastActiveAt: hoursAgo(2),
      },
    })
    students[spec.key] = { id: user.id, name: user.name, email: user.email }
  }

  const course = await prisma.course.create({
    data: {
      name: "Engineering Design & Project-Based Learning",
      description:
        "Hands-on project work in teams — from problem framing through prototyping, showcase, and peer review. Seeded for multi-team teacher supervision evaluation.",
      inviteCode: "COURSE2026",
      teacherId: teacher.id,
      startDate: new Date("2026-03-01"),
      endDate: new Date("2026-06-30"),
    },
  })

  await prisma.courseMember.createMany({
    data: Object.values(students).map((s) => ({
      userId: s.id,
      courseId: course.id,
    })),
  })

  const project = await prisma.project.create({
    data: {
      name: "Campus Wayfinding App",
      description: "Design a mobile wayfinding tool for new students and campus visitors.",
      courseId: course.id,
      status: ProjectStatus.IN_PROGRESS,
      maxGroupSize: 4,
      startDate: new Date("2026-03-15"),
      endDate: new Date("2026-06-15"),
    },
  })

  await prisma.projectStage.createMany({
    data: DEFAULT_PROJECT_STAGES_DATA.map((stage) => ({
      projectId: project.id,
      name: stage.name,
      description: stage.description,
      order: stage.order,
      guideText: stage.guideText,
      aiTutorEnabled: stage.aiTutorEnabled,
      selfCheckItems:
        stage.order === 1
          ? [
              { id: "sc-users", label: "Named primary users and context" },
              { id: "sc-problem", label: "Stated a clear problem (not a solution)" },
            ]
          : undefined,
    })),
  })

  const stages = await prisma.projectStage.findMany({
    where: { projectId: project.id },
    orderBy: { order: "asc" },
  })
  const stage = (order: number) => {
    const found = stages.find((s) => s.order === order)
    if (!found) throw new Error(`Missing stage order ${order}`)
    return found
  }

  type MemberRef = { key: string; leader?: boolean; lastActiveDaysAgo?: number | null }

  async function createTeam(opts: {
    name: string
    researchDirection: string
    lastActivityAt: Date | null
    members: MemberRef[]
  }) {
    const group = await prisma.group.create({
      data: {
        name: opts.name,
        researchDirection: opts.researchDirection,
        projectId: project.id,
        maxMembers: 4,
        lastActivityAt: opts.lastActivityAt ?? undefined,
      },
    })

    for (const member of opts.members) {
      const user = students[member.key]
      if (member.lastActiveDaysAgo === null) {
        await prisma.user.update({ where: { id: user.id }, data: { lastActiveAt: null } })
      } else if (typeof member.lastActiveDaysAgo === "number") {
        await prisma.user.update({
          where: { id: user.id },
          data: { lastActiveAt: daysAgo(member.lastActiveDaysAgo) },
        })
      }
      await prisma.groupMembership.create({
        data: {
          groupId: group.id,
          projectId: project.id,
          userId: user.id,
          isLeader: Boolean(member.leader),
        },
      })
    }

    return group
  }

  async function upsertStageWork(opts: {
    groupId: string
    stageOrder: number
    status: StageWorkStatus
    draft: string
    publish?: boolean
    updatedDaysAgo?: number
    completedDaysAgo?: number
    snapshotBy?: string
  }) {
    const st = stage(opts.stageOrder)
    const updatedAt = daysAgo(opts.updatedDaysAgo ?? 0)
    const work = await prisma.stageWork.create({
      data: {
        projectId: project.id,
        groupId: opts.groupId,
        stageId: st.id,
        status: opts.status,
        draftContent: opts.draft,
        publicContent: opts.publish ? opts.draft : null,
        isPublished: Boolean(opts.publish),
        publishedAt: opts.publish ? updatedAt : null,
        completedAt: opts.status === StageWorkStatus.COMPLETED ? daysAgo(opts.completedDaysAgo ?? opts.updatedDaysAgo ?? 0) : null,
        lastDraftSavedAt: updatedAt,
        createdAt: updatedAt,
        updatedAt,
      },
    })

    if (opts.snapshotBy) {
      await prisma.stageWorkSnapshot.create({
        data: {
          stageWorkId: work.id,
          content: opts.draft,
          createdById: students[opts.snapshotBy].id,
          createdAt: updatedAt,
        },
      })
    }

    return work
  }

  // ---------------------------------------------------------------------------
  // 8 evaluation teams
  // ---------------------------------------------------------------------------

  // 1) Alpha — On track (normal), strong process evidence
  const alpha = await createTeam({
    name: "Team Alpha — On track",
    researchDirection: "Indoor navigation for first-year students",
    lastActivityAt: hoursAgo(6),
    members: [
      { key: "s01", leader: true, lastActiveDaysAgo: 0 },
      { key: "s02", lastActiveDaysAgo: 0 },
    ],
  })
  await upsertStageWork({
    groupId: alpha.id,
    stageOrder: 1,
    status: StageWorkStatus.COMPLETED,
    draft: "Users: first-year students and visitors. Problem: finding lecture halls under time pressure.",
    publish: true,
    updatedDaysAgo: 5,
    snapshotBy: "s01",
  })
  await upsertStageWork({
    groupId: alpha.id,
    stageOrder: 2,
    status: StageWorkStatus.COMPLETED,
    draft: "Concepts: AR arrows, campus map kiosk, and lightweight mobile wayfinding.",
    publish: true,
    updatedDaysAgo: 2,
    snapshotBy: "s02",
  })
  await upsertStageWork({
    groupId: alpha.id,
    stageOrder: 3,
    status: StageWorkStatus.IN_PROGRESS,
    draft: "Feasibility draft: mobile map preferred for schedule and accessibility.",
    publish: false,
    updatedDaysAgo: 0,
    snapshotBy: "s01",
  })
  const alphaPost = await prisma.discussionPost.create({
    data: {
      projectId: project.id,
      groupId: alpha.id,
      stageId: stage(3).id,
      authorId: students.s01.id,
      content: "Can we lock criteria for feasibility scoring this week?",
      createdAt: hoursAgo(5),
      updatedAt: hoursAgo(5),
    },
  })
  await prisma.discussionReply.create({
    data: {
      postId: alphaPost.id,
      authorId: students.s02.id,
      content: "Yes — tech risk, build time, and user value as the three criteria.",
      createdAt: hoursAgo(4),
    },
  })

  // 2) Beta — Quiet (warning, 2–3 days)
  const beta = await createTeam({
    name: "Team Beta — Quiet",
    researchDirection: "Accessibility-focused outdoor routes",
    lastActivityAt: daysAgo(2),
    members: [
      { key: "s03", leader: true, lastActiveDaysAgo: 2 },
      { key: "s04", lastActiveDaysAgo: 2 },
    ],
  })
  await upsertStageWork({
    groupId: beta.id,
    stageOrder: 1,
    status: StageWorkStatus.COMPLETED,
    draft: "Problem framing focused on step-free routes between residential halls and labs.",
    publish: true,
    updatedDaysAgo: 6,
    snapshotBy: "s03",
  })
  await upsertStageWork({
    groupId: beta.id,
    stageOrder: 2,
    status: StageWorkStatus.IN_PROGRESS,
    draft: "Comparing slope-aware routing vs building-entrance directory.",
    publish: false,
    updatedDaysAgo: 2,
    snapshotBy: "s04",
  })
  await prisma.discussionPost.create({
    data: {
      projectId: project.id,
      groupId: beta.id,
      stageId: stage(2).id,
      authorId: students.s03.id,
      content: "Paused until we get campus accessibility GIS data.",
      createdAt: daysAgo(2),
      updatedAt: daysAgo(2),
    },
  })

  // 3) Gamma — Needs attention (danger, >3 days), stalled + prior intervention
  const gamma = await createTeam({
    name: "Team Gamma — Needs attention",
    researchDirection: "Visitor wayfinding at open days",
    lastActivityAt: daysAgo(6),
    members: [
      { key: "s05", leader: true, lastActiveDaysAgo: 6 },
      { key: "s06", lastActiveDaysAgo: 8 },
    ],
  })
  await upsertStageWork({
    groupId: gamma.id,
    stageOrder: 1,
    status: StageWorkStatus.IN_PROGRESS,
    draft: "Rough notes only — still unclear who the primary visitor persona is.",
    publish: false,
    updatedDaysAgo: 6,
    snapshotBy: "s05",
  })
  const gammaIntervention = await prisma.teacherIntervention.create({
    data: {
      projectId: project.id,
      groupId: gamma.id,
      stageId: stage(1).id,
      teacherId: teacher.id,
      content:
        "Please narrow to one visitor persona and post a problem statement draft by Friday. Link a short checklist if helpful.",
      linkUrl: "https://example.com/pbl-problem-checklist",
      createdAt: daysAgo(4),
    },
  })
  for (const key of ["s05", "s06"] as const) {
    await prisma.notification.create({
      data: {
        userId: students[key].id,
        type: NotificationType.TEACHER_INTERVENTION,
        title: NOTIFICATION_TITLE.instructorFeedback,
        message: gammaIntervention.content,
        projectId: project.id,
        groupId: gamma.id,
        stageId: stage(1).id,
        interventionId: gammaIntervention.id,
        createdAt: daysAgo(4),
      },
    })
  }

  // 4) Delta — No updates yet (danger / null activity); no stage works (entry % / no-update tests)
  await createTeam({
    name: "Team Delta — No updates yet",
    researchDirection: "Library stack navigation",
    lastActivityAt: null,
    members: [
      { key: "s07", leader: true, lastActiveDaysAgo: null },
      { key: "s08", lastActiveDaysAgo: null },
    ],
  })
  // 5) Epsilon — High progress / strong collaboration (recent, published+completed)
  const epsilon = await createTeam({
    name: "Team Epsilon — High progress",
    researchDirection: "Multi-building transfer routes",
    lastActivityAt: hoursAgo(3),
    members: [
      { key: "s09", leader: true, lastActiveDaysAgo: 0 },
      { key: "s10", lastActiveDaysAgo: 0 },
    ],
  })
  for (const order of [1, 2, 3, 4] as const) {
    await upsertStageWork({
      groupId: epsilon.id,
      stageOrder: order,
      status: StageWorkStatus.COMPLETED,
      draft: `Completed deliverable for stage ${order}: transferable route sketch and decision notes.`,
      publish: true,
      updatedDaysAgo: 5 - order,
      snapshotBy: order % 2 === 0 ? "s10" : "s09",
    })
  }
  await upsertStageWork({
    groupId: epsilon.id,
    stageOrder: 5,
    status: StageWorkStatus.IN_PROGRESS,
    draft: "Pilot test plan with five visitors; collecting timing and wrong-turn counts.",
    publish: false,
    updatedDaysAgo: 0,
    snapshotBy: "s09",
  })
  const epsPost = await prisma.discussionPost.create({
    data: {
      projectId: project.id,
      groupId: epsilon.id,
      stageId: stage(5).id,
      authorId: students.s09.id,
      content: "Test protocol v2 uploaded — please review the timing sheet.",
      createdAt: hoursAgo(8),
      updatedAt: hoursAgo(8),
    },
  })
  await prisma.discussionReply.create({
    data: {
      postId: epsPost.id,
      authorId: students.s10.id,
      content: "Looks good. I can recruit two visitors tomorrow.",
      createdAt: hoursAgo(7),
    },
  })
  await prisma.discussionReply.create({
    data: {
      postId: epsPost.id,
      authorId: students.s09.id,
      content: "Thanks — also flag any confusing signage photos.",
      createdAt: hoursAgo(6),
    },
  })

  // 6) Zeta — Entered but incomplete; published vs private mix (completion % tests)
  const zeta = await createTeam({
    name: "Team Zeta — Entered incomplete",
    researchDirection: "Evening campus safety routes",
    lastActivityAt: daysAgo(1),
    members: [
      { key: "s11", leader: true, lastActiveDaysAgo: 1 },
      { key: "s12", lastActiveDaysAgo: 1 },
    ],
  })
  await upsertStageWork({
    groupId: zeta.id,
    stageOrder: 1,
    status: StageWorkStatus.COMPLETED,
    draft: "Problem: poorly lit paths between labs and bus stops after 8 PM.",
    publish: true,
    updatedDaysAgo: 4,
    snapshotBy: "s11",
  })
  await upsertStageWork({
    groupId: zeta.id,
    stageOrder: 2,
    status: StageWorkStatus.IN_PROGRESS,
    draft: "Private draft concepts — not ready for co-creation yet.",
    publish: false,
    updatedDaysAgo: 1,
    snapshotBy: "s12",
  })

  // 7) Eta — Recent interventions + mixed activity (scaffolding-need penalty)
  const eta = await createTeam({
    name: "Team Eta — Scaffolded",
    researchDirection: "Temporary event wayfinding",
    lastActivityAt: hoursAgo(20),
    members: [
      { key: "s13", leader: true, lastActiveDaysAgo: 0 },
      { key: "s14", lastActiveDaysAgo: 1 },
    ],
  })
  await upsertStageWork({
    groupId: eta.id,
    stageOrder: 1,
    status: StageWorkStatus.COMPLETED,
    draft: "Open-day visitors need temporary signage that does not conflict with permanent maps.",
    publish: true,
    updatedDaysAgo: 3,
    snapshotBy: "s13",
  })
  await upsertStageWork({
    groupId: eta.id,
    stageOrder: 2,
    status: StageWorkStatus.IN_PROGRESS,
    draft: "Exploring printable wayfinding kits vs volunteer guides.",
    publish: false,
    updatedDaysAgo: 0,
    snapshotBy: "s13",
  })
  const etaGroupIntervention = await prisma.teacherIntervention.create({
    data: {
      projectId: project.id,
      groupId: eta.id,
      stageId: stage(2).id,
      teacherId: teacher.id,
      content: "Group feedback: compare at least two concepts against setup time and volunteer load.",
      createdAt: daysAgo(2),
    },
  })
  const etaIndividual = await prisma.teacherIntervention.create({
    data: {
      projectId: project.id,
      groupId: eta.id,
      stageId: stage(2).id,
      teacherId: teacher.id,
      content: "Sofia — please own the volunteer-load estimate and post numbers in discussion.",
      createdAt: daysAgo(1),
    },
  })
  for (const key of ["s13", "s14"] as const) {
    await prisma.notification.create({
      data: {
        userId: students[key].id,
        type: NotificationType.TEACHER_INTERVENTION,
        title: NOTIFICATION_TITLE.instructorFeedback,
        message: etaGroupIntervention.content,
        projectId: project.id,
        groupId: eta.id,
        stageId: stage(2).id,
        interventionId: etaGroupIntervention.id,
        createdAt: daysAgo(2),
      },
    })
  }
  await prisma.notification.create({
    data: {
      userId: students.s14.id,
      type: NotificationType.TEACHER_INTERVENTION,
      title: NOTIFICATION_TITLE.instructorFeedback,
      message: etaIndividual.content,
      projectId: project.id,
      groupId: eta.id,
      stageId: stage(2).id,
      interventionId: etaIndividual.id,
      createdAt: daysAgo(1),
    },
  })

  // 8) Theta — Uneven participation (inactive member >3 days) for equity penalty
  const theta = await createTeam({
    name: "Team Theta — Uneven participation",
    researchDirection: "Parking-to-building first mile",
    lastActivityAt: hoursAgo(10),
    members: [
      { key: "s15", leader: true, lastActiveDaysAgo: 0 },
      { key: "s16", lastActiveDaysAgo: 9 },
    ],
  })
  await upsertStageWork({
    groupId: theta.id,
    stageOrder: 1,
    status: StageWorkStatus.COMPLETED,
    draft: "Problem framing drafted mainly by Ethan; Grace has not contributed recently.",
    publish: true,
    updatedDaysAgo: 1,
    snapshotBy: "s15",
  })
  await upsertStageWork({
    groupId: theta.id,
    stageOrder: 2,
    status: StageWorkStatus.IN_PROGRESS,
    draft: "Concept notes in progress — need Grace to review parking lot constraints.",
    publish: false,
    updatedDaysAgo: 0,
    snapshotBy: "s15",
  })
  await prisma.discussionPost.create({
    data: {
      projectId: project.id,
      groupId: theta.id,
      stageId: stage(2).id,
      authorId: students.s15.id,
      content: "@Grace can you confirm the north-lot entrance constraints this week?",
      createdAt: hoursAgo(12),
      updatedAt: hoursAgo(12),
    },
  })

  // Cross-group co-creation comment (Alpha comments on Epsilon published stage 1)
  const epsilonStage1 = await prisma.stageWork.findFirst({
    where: { groupId: epsilon.id, stageId: stage(1).id, isPublished: true },
  })
  if (epsilonStage1) {
    await prisma.stageWorkComment.create({
      data: {
        stageWorkId: epsilonStage1.id,
        authorId: students.s01.id,
        groupId: alpha.id,
        content: "Clear persona split — we might reuse your transfer criteria in Alpha.",
        createdAt: hoursAgo(2),
        updatedAt: hoursAgo(2),
      },
    })
    await prisma.stageWorkLike.create({
      data: {
        stageWorkId: epsilonStage1.id,
        userId: students.s03.id,
        createdAt: hoursAgo(3),
      },
    })
    await prisma.notification.create({
      data: {
        userId: students.s09.id,
        type: NotificationType.CROSS_GROUP_COMMENT,
        title: NOTIFICATION_TITLE.crossGroupInteraction,
        message: "Jordan Lee commented on your published stage work.",
        projectId: project.id,
        groupId: epsilon.id,
        stageId: stage(1).id,
        createdAt: hoursAgo(2),
      },
    })
  }

  // Pending join application (for team-approval tests) — floater not yet on a team
  const pendingUser = await prisma.user.create({
    data: {
      name: "Pending Applicant",
      email: "pending@example.com",
      passwordHash: studentPassword,
      role: UserRole.STUDENT,
      lastActiveAt: hoursAgo(1),
    },
  })
  await prisma.courseMember.create({
    data: { userId: pendingUser.id, courseId: course.id },
  })
  await prisma.groupApplication.create({
    data: {
      groupId: beta.id,
      projectId: project.id,
      userId: pendingUser.id,
      status: GroupApplicationStatus.PENDING,
    },
  })

  await prisma.announcement.createMany({
    data: [
      {
        courseId: course.id,
        authorId: teacher.id,
        title: "Stage 1 deliverable due Friday",
        content: "Submit your problem statement and initial requirements by Friday 5 PM.",
        isPinned: true,
      },
      {
        courseId: course.id,
        authorId: teacher.id,
        title: "Evaluation fixture note",
        content:
          "This course is seeded with eight project teams spanning on-track, quiet, at-risk, and no-update patterns for supervision testing.",
      },
    ],
  })

  console.log("Seeded evaluation dataset:")
  console.log("  Course invite: COURSE2026")
  console.log("  Teacher: teacher@example.com / teacher123")
  console.log("  Students: student@example.com, s02–s16@example.com, pending@example.com / student123")
  console.log("  Teams: 8 (Alpha…Theta) + 1 pending applicant on Beta")
}

main()
  .catch((error) => {
    console.error(error)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
