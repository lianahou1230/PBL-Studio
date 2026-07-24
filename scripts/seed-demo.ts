/**
 * Full-featured demo seed (Option B).
 * Course narrative adapted from docs/ (ME102 Product Design Project).
 *
 *   npm run prisma:seed:demo
 *
 * Primary accounts:
 *   teacher@example.com / teacher123
 *   student@example.com / student123  (Jordan Lee — Team Stitch Pro leader)
 * Invite: COURSE2026
 */
import { createHash, randomUUID } from "crypto"
import { mkdir, writeFile, rm } from "fs/promises"
import path from "path"
import {
  PrismaClient,
  UserRole,
  ProjectStatus,
  StageWorkStatus,
  GroupHealthStatus,
  GroupApplicationStatus,
  NotificationType,
} from "@prisma/client"
import bcrypt from "bcryptjs"
import {
  COURSE,
  WARMUP_COURSE,
  WARMUP_PROJECT,
  SHELL_COURSE,
  PROJECT,
  STAGE_DEFS,
  LECTURES,
  RUBRIC,
  WORKS,
  DISCUSSIONS,
  AI_REPLIES,
  TUTOR_SCRIPT,
  THINKING_ANALYSIS_JORDAN,
  THINKING_ANALYSIS_RILEY,
  THINKING_ANALYSIS_AVERY,
  THINKING_ANALYSIS_MEI,
  GROUP_SUMMARY_STITCH,
  GROUP_SUMMARY_RADIAL,
  GROUP_SUMMARY_WALLE,
  GROUP_SUMMARY_CLOCK,
  INTERVENTIONS,
} from "./seed-demo-content"

const prisma = new PrismaClient()
const LECTURE_ROOT = path.join(process.cwd(), "Lecture Files")
const UPLOAD_ROOT = path.join(process.cwd(), "public", "uploads")
const BCRYPT_ROUNDS = 10

const USAGE = {
  promptTokens: 1400,
  completionTokens: 720,
  totalTokens: 2120,
}

function hoursAgo(hours: number) {
  return new Date(Date.now() - hours * 60 * 60 * 1000)
}

function daysAgo(days: number) {
  return hoursAgo(days * 24)
}

function avatar(seed: string) {
  return `https://api.dicebear.com/7.x/thumbs/svg?seed=${encodeURIComponent(seed)}`
}

async function wipeAll() {
  await prisma.studentThinkingAnalysis.deleteMany()
  await prisma.thinkingRubric.deleteMany()
  await prisma.aIGroupSummary.deleteMany()
  await prisma.aITutorMessage.deleteMany()
  await prisma.lectureFile.deleteMany()

  await prisma.notification.deleteMany()
  await prisma.teacherIntervention.deleteMany()
  await prisma.discussionReplyLike.deleteMany()
  await prisma.discussionPostLike.deleteMany()
  await prisma.discussionReply.deleteMany()
  await prisma.discussionPost.deleteMany()
  await prisma.stageWorkCommentLike.deleteMany()
  await prisma.stageWorkComment.deleteMany()
  await prisma.stageWorkLike.deleteMany()
  await prisma.stageWorkSnapshot.deleteMany()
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
  await prisma.upload.deleteMany()
  await prisma.session.deleteMany()
  await prisma.user.deleteMany()

  await rm(LECTURE_ROOT, { recursive: true, force: true })
}

async function writeLecture(
  courseId: string,
  fileName: string,
  content: string,
  mimeType: string,
) {
  const relativePath = `${courseId}/${fileName}`
  await mkdir(path.join(LECTURE_ROOT, courseId), { recursive: true })
  await writeFile(path.join(LECTURE_ROOT, relativePath), content, "utf8")
  return {
    relativePath,
    size: Buffer.byteLength(content, "utf8"),
    mimeType,
    extractedText: content,
  }
}

async function createTextUpload(userId: string, originalName: string, body: string) {
  await mkdir(UPLOAD_ROOT, { recursive: true })
  const storageKey = `${randomUUID()}.txt`
  const diskPath = path.join(UPLOAD_ROOT, storageKey)
  await writeFile(diskPath, body, "utf8")
  const url = `/uploads/${storageKey}`
  const size = Buffer.byteLength(body, "utf8")
  const upload = await prisma.upload.create({
    data: {
      userId,
      storageKey,
      originalName,
      mimeType: "text/plain",
      size,
      url,
    },
  })
  return { upload, url, originalName }
}

async function main() {
  console.log("Seeding FULL product-intro video demo (ME102 + warm-up + sandbox)…")
  await wipeAll()

  const teacherPassword = await bcrypt.hash("teacher123", BCRYPT_ROUNDS)
  const studentPassword = await bcrypt.hash("student123", BCRYPT_ROUNDS)

  const teacher = await prisma.user.create({
    data: {
      name: "Dr. Alice Chen",
      email: "teacher@example.com",
      passwordHash: teacherPassword,
      role: UserRole.TEACHER,
      avatarUrl: avatar("alice-chen"),
      lastActiveAt: hoursAgo(1),
    },
  })

  // Empty instructor dashboard (create-course empty path) — live UI only for register
  await prisma.user.create({
    data: {
      name: "Dr. Blake Ortega",
      email: "empty.teacher@example.com",
      passwordHash: teacherPassword,
      role: UserRole.TEACHER,
      avatarUrl: avatar("blake-ortega"),
      lastActiveAt: daysAgo(2),
    },
  })

  const students = {
    jordan: await prisma.user.create({
      data: {
        name: "Jordan Lee",
        email: "student@example.com",
        passwordHash: studentPassword,
        role: UserRole.STUDENT,
        avatarUrl: avatar("jordan-lee"),
        lastActiveAt: hoursAgo(0.5),
      },
    }),
    avery: await prisma.user.create({
      data: {
        name: "Avery Kim",
        email: "avery@example.com",
        passwordHash: studentPassword,
        role: UserRole.STUDENT,
        avatarUrl: avatar("avery-kim"),
        lastActiveAt: hoursAgo(2),
      },
    }),
    sam: await prisma.user.create({
      data: {
        name: "Sam Rivera",
        email: "sam@example.com",
        passwordHash: studentPassword,
        role: UserRole.STUDENT,
        avatarUrl: avatar("sam-rivera"),
        lastActiveAt: hoursAgo(3),
      },
    }),
    riley: await prisma.user.create({
      data: {
        name: "Riley Chen",
        email: "riley@example.com",
        passwordHash: studentPassword,
        role: UserRole.STUDENT,
        avatarUrl: avatar("riley-chen"),
        lastActiveAt: hoursAgo(10),
      },
    }),
    casey: await prisma.user.create({
      data: {
        name: "Casey Brooks",
        email: "casey@example.com",
        passwordHash: studentPassword,
        role: UserRole.STUDENT,
        lastActiveAt: hoursAgo(12),
      },
    }),
    jade: await prisma.user.create({
      data: {
        name: "Jade Okonkwo",
        email: "jade@example.com",
        passwordHash: studentPassword,
        role: UserRole.STUDENT,
        lastActiveAt: hoursAgo(14),
      },
    }),
    owen: await prisma.user.create({
      data: {
        name: "Owen Fischer",
        email: "owen@example.com",
        passwordHash: studentPassword,
        role: UserRole.STUDENT,
        lastActiveAt: hoursAgo(15),
      },
    }),
    mei: await prisma.user.create({
      data: {
        name: "Mei Wang",
        email: "mei@example.com",
        passwordHash: studentPassword,
        role: UserRole.STUDENT,
        avatarUrl: avatar("mei-wang"),
        lastActiveAt: hoursAgo(4),
      },
    }),
    hao: await prisma.user.create({
      data: {
        name: "Hao Chen",
        email: "hao@example.com",
        passwordHash: studentPassword,
        role: UserRole.STUDENT,
        lastActiveAt: hoursAgo(5),
      },
    }),
    lin: await prisma.user.create({
      data: {
        name: "Lin Zhao",
        email: "lin@example.com",
        passwordHash: studentPassword,
        role: UserRole.STUDENT,
        lastActiveAt: hoursAgo(6),
      },
    }),
    yuki: await prisma.user.create({
      data: {
        name: "Yuki Tanaka",
        email: "yuki@example.com",
        passwordHash: studentPassword,
        role: UserRole.STUDENT,
        lastActiveAt: hoursAgo(7),
      },
    }),
    theo: await prisma.user.create({
      data: {
        name: "Theo Park",
        email: "theo@example.com",
        passwordHash: studentPassword,
        role: UserRole.STUDENT,
        lastActiveAt: daysAgo(18),
      },
    }),
    iris: await prisma.user.create({
      data: {
        name: "Iris Nguyen",
        email: "iris@example.com",
        passwordHash: studentPassword,
        role: UserRole.STUDENT,
        lastActiveAt: daysAgo(17),
      },
    }),
    noah: await prisma.user.create({
      data: {
        name: "Noah Patel",
        email: "noah@example.com",
        passwordHash: studentPassword,
        role: UserRole.STUDENT,
        lastActiveAt: hoursAgo(8),
      },
    }),
    quinn: await prisma.user.create({
      data: {
        name: "Quinn Lopez",
        email: "quinn@example.com",
        passwordHash: studentPassword,
        role: UserRole.STUDENT,
        lastActiveAt: hoursAgo(20),
      },
    }),
    eva: await prisma.user.create({
      data: {
        name: "Eva Martins",
        email: "eva@example.com",
        passwordHash: studentPassword,
        role: UserRole.STUDENT,
        lastActiveAt: daysAgo(10),
      },
    }),
  }

  const allStudents = Object.values(students)

  const course = await prisma.course.create({
    data: {
      name: COURSE.name,
      description: COURSE.description,
      inviteCode: COURSE.inviteCode,
      teacherId: teacher.id,
      startDate: COURSE.startDate,
      endDate: COURSE.endDate,
    },
  })

  await prisma.courseMember.createMany({
    data: allStudents.map((u) => ({ userId: u.id, courseId: course.id })),
  })

  const project = await prisma.project.create({
    data: {
      name: PROJECT.name,
      description: PROJECT.description,
      courseId: course.id,
      status: ProjectStatus.IN_PROGRESS,
      maxGroupSize: PROJECT.maxGroupSize,
      startDate: PROJECT.startDate,
      endDate: PROJECT.endDate,
    },
  })

  const stages = []
  for (const def of STAGE_DEFS) {
    const stage = await prisma.projectStage.create({
      data: {
        projectId: project.id,
        name: def.name,
        description: def.description,
        order: def.order,
        aiTutorEnabled: def.aiTutorEnabled,
        guideText: def.guideText,
        selfCheckItems: [...def.selfCheckItems],
        exampleAssetUrl:
          def.order === 1
            ? "https://me102.mee.sustech.edu.cn/#/gallery/project"
            : def.order === 2
              ? "https://space.bilibili.com/507409196"
              : "https://me102.mee.sustech.edu.cn/#/gallery/project",
      },
    })
    stages.push(stage)
  }
  const [stage1, stage2, stage3] = stages

  // ── Teams ──────────────────────────────────────────────────────────
  const stitch = await prisma.group.create({
    data: {
      name: "Team Stitch Pro",
      researchDirection: "Desk companion — focus/break scenes with 2-DOF linkage",
      projectId: project.id,
      maxMembers: 4,
      healthStatus: GroupHealthStatus.HEALTHY,
      lastActivityAt: hoursAgo(1),
    },
  })

  const walle = await prisma.group.create({
    data: {
      name: "Team Wall-E",
      researchDirection: "Cleanup rover rebuild — locomotion + solar fold scenes",
      projectId: project.id,
      maxMembers: 4,
      healthStatus: GroupHealthStatus.WATCH,
      // ~5d quiet → WATCH on monitor; stages already COMPLETED so Riley can still Complete Project
      lastActivityAt: daysAgo(5),
    },
  })

  const radial = await prisma.group.create({
    data: {
      name: "Team Radial Seven",
      researchDirection: "Seven-cylinder radial engine — mechanism storytelling",
      projectId: project.id,
      maxMembers: 4,
      healthStatus: GroupHealthStatus.HEALTHY,
      lastActivityAt: hoursAgo(5),
      projectCompletedAt: daysAgo(1),
    },
  })

  const clockwork = await prisma.group.create({
    data: {
      name: "Team Clockwork",
      researchDirection: "Antique / cuckoo clock (stalled — scenes undefined)",
      projectId: project.id,
      maxMembers: 4,
      healthStatus: GroupHealthStatus.AT_RISK,
      lastActivityAt: daysAgo(18),
    },
  })

  await prisma.groupMembership.createMany({
    data: [
      { groupId: stitch.id, projectId: project.id, userId: students.jordan.id, isLeader: true },
      { groupId: stitch.id, projectId: project.id, userId: students.avery.id, isLeader: false },
      { groupId: stitch.id, projectId: project.id, userId: students.sam.id, isLeader: false },
      // Wall-E full 4/4 (Stitch stays 3/4 + Noah PENDING for approve UI)
      { groupId: walle.id, projectId: project.id, userId: students.riley.id, isLeader: true },
      { groupId: walle.id, projectId: project.id, userId: students.casey.id, isLeader: false },
      { groupId: walle.id, projectId: project.id, userId: students.jade.id, isLeader: false },
      { groupId: walle.id, projectId: project.id, userId: students.owen.id, isLeader: false },
      // Radial full 4/4 + already completed project
      { groupId: radial.id, projectId: project.id, userId: students.mei.id, isLeader: true },
      { groupId: radial.id, projectId: project.id, userId: students.hao.id, isLeader: false },
      { groupId: radial.id, projectId: project.id, userId: students.lin.id, isLeader: false },
      { groupId: radial.id, projectId: project.id, userId: students.yuki.id, isLeader: false },
      { groupId: clockwork.id, projectId: project.id, userId: students.theo.id, isLeader: true },
      { groupId: clockwork.id, projectId: project.id, userId: students.iris.id, isLeader: false },
    ],
  })

  // Noah pending → Stitch; Quinn rejected from Wall-E
  await prisma.groupApplication.create({
    data: {
      groupId: stitch.id,
      projectId: project.id,
      userId: students.noah.id,
      status: GroupApplicationStatus.PENDING,
      createdAt: hoursAgo(6),
    },
  })
  await prisma.groupApplication.create({
    data: {
      groupId: walle.id,
      projectId: project.id,
      userId: students.quinn.id,
      status: GroupApplicationStatus.REJECTED,
      createdAt: daysAgo(3),
    },
  })

  // ── Announcements ──────────────────────────────────────────────────
  const [annPinned, annGuide, annPeer] = await Promise.all([
    prisma.announcement.create({
      data: {
        courseId: course.id,
        authorId: teacher.id,
        title: "Week 7–8: teams locked — start Problem Definition",
        content:
          "Check Blackboard for team lists if you did not self-form. Individual brainstorming due before the three-idea posters. AI Tutor is ON for Problem Definition and Concept Design stages.",
        isPinned: true,
        createdAt: daysAgo(21),
      },
    }),
    prisma.announcement.create({
      data: {
        courseId: course.id,
        authorId: teacher.id,
        title: "Week 9 1:1 meetings — bring questionnaire + candidates",
        content:
          "Read the Topic Selection Discussion Guide in Lecture Files. Principle: I will not pick your topic; we convert interest into measurable scenes and stress-test feasibility.",
        isPinned: false,
        createdAt: daysAgo(14),
      },
    }),
    prisma.announcement.create({
      data: {
        courseId: course.id,
        authorId: teacher.id,
        title: "Showcase peer review open for Phase 1 publishes",
        content:
          "Publish Problem Definition reports for cross-team comments (clarity, novelty, feasibility). Use AI Compare when viewing another team’s Stage 1.",
        isPinned: false,
        createdAt: daysAgo(4),
      },
    }),
  ])

  // Partial reads: Jordan read pinned; Avery read all; others unread contrast
  await prisma.announcementRead.createMany({
    data: [
      { userId: students.jordan.id, announcementId: annPinned.id },
      { userId: students.avery.id, announcementId: annPinned.id },
      { userId: students.avery.id, announcementId: annGuide.id },
      { userId: students.avery.id, announcementId: annPeer.id },
      { userId: students.mei.id, announcementId: annPinned.id },
    ],
  })

  // ── Lectures ───────────────────────────────────────────────────────
  for (const lec of LECTURES) {
    const meta = await writeLecture(course.id, lec.fileName, lec.body, lec.mimeType)
    await prisma.lectureFile.create({
      data: {
        courseId: course.id,
        fileName: lec.fileName,
        originalName: lec.originalName,
        filePath: meta.relativePath,
        mimeType: meta.mimeType,
        size: meta.size,
        extractedText: meta.extractedText,
        uploadedById: teacher.id,
        createdAt: daysAgo(20),
      },
    })
  }

  // ── Uploads (attachments) ──────────────────────────────────────────
  const stitchRefUpload = await createTextUpload(
    students.jordan.id,
    "stitch-references.txt",
    "Refs:\n- Bilibili short-throw linkage demo\n- Desk height 750mm interview notes\n- ME102 gallery character companion 2022\n",
  )
  const interventionUpload = await createTextUpload(
    teacher.id,
    "clockwork-restart-checklist.txt",
    "Restart checklist:\n1) Questionnaire\n2) Vision scenes\n3) Feasibility risks\n4) References per member\n",
  )

  // ── Stage works ────────────────────────────────────────────────────
  const stitchWork1 = await prisma.stageWork.create({
    data: {
      projectId: project.id,
      groupId: stitch.id,
      stageId: stage1.id,
      status: StageWorkStatus.COMPLETED,
      draftContent: WORKS.stitchS1,
      publicContent: WORKS.stitchS1,
      isPublished: true,
      publishedAt: daysAgo(5),
      completedAt: daysAgo(5),
      lastDraftSavedAt: daysAgo(5),
      attachmentUrl: stitchRefUpload.url,
      attachmentName: stitchRefUpload.originalName,
      selfCheckJson: {
        checkedIds: ["p1-brainstorm", "p1-posters", "p1-vision", "p1-feasibility", "p1-refs"],
        note: "Published after Week 9 meeting.",
      },
      updatedAt: daysAgo(5),
      createdAt: daysAgo(16),
    },
  })

  const stitchWork2 = await prisma.stageWork.create({
    data: {
      projectId: project.id,
      groupId: stitch.id,
      stageId: stage2.id,
      status: StageWorkStatus.IN_PROGRESS,
      draftContent: WORKS.stitchS2,
      lastDraftSavedAt: hoursAgo(8),
      selfCheckJson: {
        checkedIds: ["p2-concepts", "p2-choice", "p2-bom", "p2-owners"],
        note: "Need refine-after-consult checkbox.",
      },
      updatedAt: hoursAgo(8),
    },
  })

  await prisma.stageWork.create({
    data: {
      projectId: project.id,
      groupId: stitch.id,
      stageId: stage3.id,
      status: StageWorkStatus.IN_PROGRESS,
      draftContent: WORKS.stitchS3,
      lastDraftSavedAt: hoursAgo(3),
      selfCheckJson: { checkedIds: ["p3-parts"], note: "Assembly mates next." },
      updatedAt: hoursAgo(3),
    },
  })

  const walleWork1 = await prisma.stageWork.create({
    data: {
      projectId: project.id,
      groupId: walle.id,
      stageId: stage1.id,
      status: StageWorkStatus.COMPLETED,
      draftContent: WORKS.walleS1,
      publicContent: WORKS.walleS1,
      isPublished: true,
      publishedAt: daysAgo(6),
      completedAt: daysAgo(6),
      lastDraftSavedAt: daysAgo(6),
      selfCheckJson: {
        checkedIds: ["p1-brainstorm", "p1-posters", "p1-feasibility", "p1-refs"],
        note: "Vision scenes still thin — instructor flagged.",
      },
      updatedAt: daysAgo(6),
    },
  })

  await prisma.stageWork.create({
    data: {
      projectId: project.id,
      groupId: walle.id,
      stageId: stage2.id,
      status: StageWorkStatus.COMPLETED,
      draftContent: WORKS.walleS2,
      publicContent: WORKS.walleS2,
      isPublished: true,
      publishedAt: daysAgo(6),
      completedAt: daysAgo(6),
      lastDraftSavedAt: daysAgo(6),
      selfCheckJson: {
        checkedIds: ["p2-concepts", "p2-choice", "p2-bom", "p2-owners", "p2-refine"],
      },
      updatedAt: daysAgo(6),
    },
  })

  await prisma.stageWork.create({
    data: {
      projectId: project.id,
      groupId: walle.id,
      stageId: stage3.id,
      status: StageWorkStatus.COMPLETED,
      draftContent: WORKS.walleS3,
      publicContent: WORKS.walleS3,
      isPublished: true,
      publishedAt: daysAgo(5),
      completedAt: daysAgo(5),
      lastDraftSavedAt: daysAgo(5),
      selfCheckJson: {
        checkedIds: ["p3-parts", "p3-assembly", "p3-motion", "p3-story"],
        note: "All stages done — Complete Project button enabled for Riley (projectCompletedAt still null). Activity ~5d → WATCH.",
      },
      updatedAt: daysAgo(5),
    },
  })

  const radialWork1 = await prisma.stageWork.create({
    data: {
      projectId: project.id,
      groupId: radial.id,
      stageId: stage1.id,
      status: StageWorkStatus.COMPLETED,
      draftContent: WORKS.radialS1,
      publicContent: WORKS.radialS1,
      isPublished: true,
      publishedAt: daysAgo(7),
      completedAt: daysAgo(7),
      lastDraftSavedAt: daysAgo(7),
      selfCheckJson: {
        checkedIds: ["p1-brainstorm", "p1-posters", "p1-vision", "p1-feasibility", "p1-refs"],
      },
      updatedAt: daysAgo(7),
    },
  })

  await prisma.stageWork.create({
    data: {
      projectId: project.id,
      groupId: radial.id,
      stageId: stage2.id,
      status: StageWorkStatus.COMPLETED,
      draftContent: WORKS.radialS2,
      publicContent: WORKS.radialS2,
      isPublished: true,
      publishedAt: daysAgo(2),
      completedAt: daysAgo(2),
      lastDraftSavedAt: daysAgo(2),
      selfCheckJson: {
        checkedIds: ["p2-concepts", "p2-choice", "p2-bom", "p2-owners", "p2-refine"],
      },
      updatedAt: daysAgo(2),
    },
  })

  await prisma.stageWork.create({
    data: {
      projectId: project.id,
      groupId: radial.id,
      stageId: stage3.id,
      status: StageWorkStatus.COMPLETED,
      draftContent: WORKS.radialS3Public,
      publicContent: WORKS.radialS3Public,
      isPublished: true,
      publishedAt: daysAgo(1.2),
      completedAt: daysAgo(1.2),
      lastDraftSavedAt: daysAgo(1.2),
      selfCheckJson: {
        checkedIds: ["p3-parts", "p3-assembly", "p3-motion", "p3-story"],
        note: "Archive demo — group.projectCompletedAt already set.",
      },
      updatedAt: daysAgo(1),
    },
  })

  await prisma.stageWork.create({
    data: {
      projectId: project.id,
      groupId: clockwork.id,
      stageId: stage1.id,
      status: StageWorkStatus.IN_PROGRESS,
      draftContent: WORKS.clockS1,
      lastDraftSavedAt: daysAgo(18),
      selfCheckJson: { checkedIds: ["p1-brainstorm"], note: "Stalled." },
      updatedAt: daysAgo(18),
    },
  })

  // Snapshots
  await prisma.stageWorkSnapshot.createMany({
    data: [
      {
        stageWorkId: stitchWork1.id,
        content: WORKS.stitchS1.slice(0, 400) + "\n\n[earlier draft — vision still modeling-only]",
        createdById: students.jordan.id,
        createdAt: daysAgo(12),
      },
      {
        stageWorkId: stitchWork1.id,
        content: WORKS.stitchS1,
        createdById: students.avery.id,
        createdAt: daysAgo(5.5),
      },
      {
        stageWorkId: stitchWork2.id,
        content: WORKS.stitchS2,
        createdById: students.sam.id,
        createdAt: hoursAgo(9),
      },
      {
        stageWorkId: walleWork1.id,
        content: WORKS.walleS1,
        createdById: students.riley.id,
        createdAt: daysAgo(7),
      },
    ],
  })

  // Showcase likes
  await prisma.stageWorkLike.createMany({
    data: [
      { stageWorkId: stitchWork1.id, userId: students.riley.id },
      { stageWorkId: stitchWork1.id, userId: students.mei.id },
      { stageWorkId: stitchWork1.id, userId: students.hao.id },
      { stageWorkId: walleWork1.id, userId: students.jordan.id },
      { stageWorkId: walleWork1.id, userId: students.avery.id },
      { stageWorkId: radialWork1.id, userId: students.jordan.id },
      { stageWorkId: radialWork1.id, userId: students.casey.id },
      { stageWorkId: radialWork1.id, userId: students.sam.id },
    ],
  })

  // Peer comments on showcase
  const peerComment = await prisma.stageWorkComment.create({
    data: {
      stageWorkId: stitchWork1.id,
      authorId: students.riley.id,
      groupId: walle.id,
      content:
        "Clarity: scenes are concrete — nice. Novelty: desk companion vs phone stand is clear. Feasibility: can you show a quick sketch of the 2-DOF neck? We struggled similarly on Wall-E DOF.",
      createdAt: daysAgo(4),
    },
  })
  const peerReply = await prisma.stageWorkComment.create({
    data: {
      stageWorkId: stitchWork1.id,
      authorId: students.jordan.id,
      groupId: stitch.id,
      parentId: peerComment.id,
      content:
        "Thanks — linkage sketch is in our references attach. We capped electronics as props after Tech mentor advice.",
      createdAt: daysAgo(3.8),
    },
  })
  await prisma.stageWorkComment.create({
    data: {
      stageWorkId: walleWork1.id,
      authorId: students.mei.id,
      groupId: radial.id,
      content:
        "Feasibility note from an engine team: patterned treads are fine. Please write the emotional beat so your final video isn’t only a turntable — same trap we almost hit.",
      createdAt: daysAgo(3),
    },
  })
  await prisma.stageWorkComment.create({
    data: {
      stageWorkId: radialWork1.id,
      authorId: students.avery.id,
      groupId: stitch.id,
      content:
        "Strong measurable scenes (explode / cutaway / highlight). Clarity high. We’ll steal your habit of naming animation beats early.",
      createdAt: daysAgo(2.5),
    },
  })

  await prisma.stageWorkCommentLike.createMany({
    data: [
      { commentId: peerComment.id, userId: students.jordan.id },
      { commentId: peerComment.id, userId: students.avery.id },
      { commentId: peerReply.id, userId: students.riley.id },
    ],
  })

  // Teacher peer-review comments (showcase + group peer tab)
  await prisma.stageWorkComment.create({
    data: {
      stageWorkId: stitchWork1.id,
      authorId: teacher.id,
      content:
        "Instructor note: strong measurable scenes. Before Phase 2 freeze, add one horizontal comparison (why not a plain phone stand?) so novelty is concrete for grading.",
      createdAt: daysAgo(3.5),
    },
  })
  await prisma.stageWorkComment.create({
    data: {
      stageWorkId: radialWork1.id,
      authorId: teacher.id,
      content:
        "Excellent scene discipline for a mechanism topic. Keep valvetrain descoped on the poster so Final Solution matches the consulting agreement.",
      createdAt: daysAgo(2),
    },
  })

  // ── Discussions ────────────────────────────────────────────────────
  const post1 = await prisma.discussionPost.create({
    data: {
      projectId: project.id,
      groupId: stitch.id,
      stageId: stage1.id,
      authorId: students.jordan.id,
      title: DISCUSSIONS.stitchTopicThread.title,
      content: DISCUSSIONS.stitchTopicThread.content,
      createdAt: daysAgo(15),
    },
  })
  const post2 = await prisma.discussionPost.create({
    data: {
      projectId: project.id,
      groupId: stitch.id,
      stageId: stage1.id,
      authorId: students.avery.id,
      title: DISCUSSIONS.stitchFeasibility.title,
      content: DISCUSSIONS.stitchFeasibility.content,
      createdAt: daysAgo(10),
    },
  })
  // Separate post: product only invokes one AI role per new discussion submit
  const postDof = await prisma.discussionPost.create({
    data: {
      projectId: project.id,
      groupId: stitch.id,
      stageId: stage1.id,
      authorId: students.jordan.id,
      title: DISCUSSIONS.stitchDof.title,
      content: DISCUSSIONS.stitchDof.content,
      createdAt: daysAgo(9.4),
    },
  })
  const post3 = await prisma.discussionPost.create({
    data: {
      projectId: project.id,
      groupId: walle.id,
      stageId: stage1.id,
      authorId: students.casey.id,
      title: DISCUSSIONS.walleScope.title,
      content: DISCUSSIONS.walleScope.content,
      createdAt: daysAgo(8),
    },
  })
  const post4 = await prisma.discussionPost.create({
    data: {
      projectId: project.id,
      groupId: radial.id,
      stageId: stage1.id,
      authorId: students.hao.id,
      title: DISCUSSIONS.radialVision.title,
      content: DISCUSSIONS.radialVision.content,
      createdAt: daysAgo(9),
    },
  })
  // Cross-group / class-visible style post with teacher mention pattern
  const postMention = await prisma.discussionPost.create({
    data: {
      projectId: project.id,
      groupId: stitch.id,
      stageId: stage2.id,
      authorId: students.sam.id,
      title: "Quick question for @Instructor — BOM purchased parts",
      content:
        "@Instructor For Phase 2 BOM, is listing approximate M3 hardware OK if custom parts are fully owned? Guide says purchased screws are not enough as a member’s only part — we already each have a custom part.",
      createdAt: hoursAgo(30),
    },
  })

  // One AI reply per post (matches UI: Ask PM|PjM|Tech on new post only, single role)
  const replyAiPj = await prisma.discussionReply.create({
    data: {
      postId: post1.id,
      authorId: students.jordan.id,
      aiRole: "pj",
      content: AI_REPLIES.pjOnPlan,
      createdAt: daysAgo(14.95),
    },
  })
  const replyAiPm = await prisma.discussionReply.create({
    data: {
      postId: post2.id,
      authorId: students.avery.id,
      aiRole: "pm",
      content: AI_REPLIES.pmOnScenes,
      createdAt: daysAgo(9.95),
    },
  })
  const replyAiTech = await prisma.discussionReply.create({
    data: {
      postId: postDof.id,
      authorId: students.jordan.id,
      aiRole: "tech",
      content: AI_REPLIES.techOnDof,
      createdAt: daysAgo(9.35),
    },
  })

  await prisma.discussionReply.createMany({
    data: [
      {
        postId: post1.id,
        authorId: students.avery.id,
        content:
          "Music-box idea is fun but my vision collapsed to ‘make gears spin’. I’ll vote Stitch if we keep the three scenes.",
        createdAt: daysAgo(14.9),
      },
      {
        postId: post1.id,
        authorId: students.sam.id,
        content: "Phone stand is too weak on novelty per Guide 2. I’m in for Stitch Pro.",
        createdAt: daysAgo(14.8),
      },
      {
        postId: post2.id,
        authorId: students.sam.id,
        content: "Agreed with PM — scenes beat drawing availability. I’ll draft the vision paragraph.",
        createdAt: daysAgo(9.7),
      },
      {
        postId: postDof.id,
        authorId: students.sam.id,
        content: "Found a short-throw linkage video — added to references.txt attach on Stage 1.",
        createdAt: daysAgo(9.2),
      },
      {
        postId: post3.id,
        authorId: students.riley.id,
        content: "Yes — simplify tracks. Solar fold + compaction arm are our story.",
        createdAt: daysAgo(7.8),
      },
      {
        postId: post4.id,
        authorId: students.mei.id,
        content: "Locked explode / cutaway / highlight piston. No more ‘complete model’ wording in the report.",
        createdAt: daysAgo(8.7),
      },
      {
        postId: postMention.id,
        authorId: teacher.id,
        content:
          "Yes — purchased hardware can be approximate on the BOM. Custom part ownership is what matters for the grading rule. Thanks for checking before modeling.",
        createdAt: hoursAgo(20),
      },
    ],
  })

  await prisma.discussionPostLike.createMany({
    data: [
      { postId: post1.id, userId: students.avery.id },
      { postId: post1.id, userId: students.sam.id },
      { postId: post2.id, userId: students.sam.id },
      { postId: postDof.id, userId: students.avery.id },
      { postId: post3.id, userId: students.riley.id },
    ],
  })
  await prisma.discussionReplyLike.createMany({
    data: [
      { replyId: replyAiPm.id, userId: students.sam.id },
      { replyId: replyAiPj.id, userId: students.sam.id },
      { replyId: replyAiTech.id, userId: students.avery.id },
    ],
  })

  // ── AI Tutor messages ──────────────────────────────────────────────
  const tutorRows = []
  for (const block of TUTOR_SCRIPT) {
    const stageId = block.stageOrder === 1 ? stage1.id : stage2.id
    for (const turn of block.turns) {
      tutorRows.push({
        userId: students.jordan.id,
        projectId: project.id,
        stageId,
        roleKey: block.roleKey,
        msgRole: turn.msgRole,
        content: turn.content,
        createdAt: hoursAgo(turn.hoursAgo),
      })
    }
  }
  // Avery sample for interactions filter
  tutorRows.push(
    {
      userId: students.avery.id,
      projectId: project.id,
      stageId: stage1.id,
      roleKey: "pm",
      msgRole: "user",
      content: "How do I write observation + vision on each A4 idea sheet? Mine were sketch-only.",
      createdAt: daysAgo(18),
    },
    {
      userId: students.avery.id,
      projectId: project.id,
      stageId: stage1.id,
      roleKey: "pm",
      msgRole: "assistant",
      content:
        "Instructor notes flag sketch-only submissions. Add: situation that motivates the idea + what you expect to achieve by semester end if chosen. Three short sentences beat a perfect doodle with no words.",
      createdAt: daysAgo(17.95),
    },
    {
      userId: students.riley.id,
      projectId: project.id,
      stageId: stage1.id,
      roleKey: "pj",
      msgRole: "user",
      content: "Our team only voted in WeChat. Is that enough before the 1:1?",
      createdAt: daysAgo(13),
    },
    {
      userId: students.riley.id,
      projectId: project.id,
      stageId: stage1.id,
      roleKey: "pj",
      msgRole: "assistant",
      content:
        "Chat voting is a known weak pattern. Run a short synchronous pass: each idea gets passion/vision/feasibility notes, then score. Bring that grid to the instructor meeting.",
      createdAt: daysAgo(12.95),
    },
  )
  await prisma.aITutorMessage.createMany({ data: tutorRows })

  // ── Rubric + thinking analyses ─────────────────────────────────────
  const rubric = await prisma.thinkingRubric.create({
    data: {
      courseId: course.id,
      name: RUBRIC.name,
      criteria: RUBRIC.criteria,
    },
  })

  await prisma.studentThinkingAnalysis.createMany({
    data: [
      {
        userId: students.jordan.id,
        courseId: course.id,
        stageId: stage1.id,
        rubricId: rubric.id,
        content: THINKING_ANALYSIS_JORDAN,
        usage: USAGE,
        createdAt: daysAgo(4),
      },
      {
        userId: students.riley.id,
        courseId: course.id,
        stageId: stage1.id,
        rubricId: rubric.id,
        content: THINKING_ANALYSIS_RILEY,
        usage: { promptTokens: 1100, completionTokens: 500, totalTokens: 1600 },
        createdAt: daysAgo(3),
      },
      {
        userId: students.avery.id,
        courseId: course.id,
        stageId: stage1.id,
        rubricId: rubric.id,
        content: THINKING_ANALYSIS_AVERY,
        usage: { promptTokens: 950, completionTokens: 420, totalTokens: 1370 },
        createdAt: daysAgo(3.5),
      },
      {
        userId: students.mei.id,
        courseId: course.id,
        stageId: stage1.id,
        rubricId: rubric.id,
        content: THINKING_ANALYSIS_MEI,
        usage: { promptTokens: 1000, completionTokens: 480, totalTokens: 1480 },
        createdAt: daysAgo(2.5),
      },
    ],
  })

  // ── Interventions + AI summaries ───────────────────────────────────
  const ivStitch = await prisma.teacherIntervention.create({
    data: {
      projectId: project.id,
      groupId: stitch.id,
      stageId: stage2.id,
      teacherId: teacher.id,
      content: INTERVENTIONS.stitchScenes,
      linkUrl: "https://me102.mee.sustech.edu.cn/#/gallery/project",
      createdAt: daysAgo(3),
    },
  })
  const ivStitchRefs = await prisma.teacherIntervention.create({
    data: {
      projectId: project.id,
      groupId: stitch.id,
      stageId: stage1.id,
      teacherId: teacher.id,
      content: INTERVENTIONS.stitchLink,
      createdAt: daysAgo(11),
    },
  })
  const ivWalle = await prisma.teacherIntervention.create({
    data: {
      projectId: project.id,
      groupId: walle.id,
      stageId: stage1.id,
      teacherId: teacher.id,
      content: INTERVENTIONS.walleParts,
      createdAt: daysAgo(6),
    },
  })
  const ivClock = await prisma.teacherIntervention.create({
    data: {
      projectId: project.id,
      groupId: clockwork.id,
      stageId: stage1.id,
      teacherId: teacher.id,
      content: INTERVENTIONS.clockRisk,
      attachmentUrl: interventionUpload.url,
      attachmentName: interventionUpload.originalName,
      createdAt: daysAgo(2),
    },
  })

  await prisma.aIGroupSummary.createMany({
    data: [
      {
        groupId: stitch.id,
        content: GROUP_SUMMARY_STITCH,
        usage: USAGE,
        createdAt: hoursAgo(6),
      },
      {
        groupId: radial.id,
        content: GROUP_SUMMARY_RADIAL,
        usage: { promptTokens: 900, completionTokens: 400, totalTokens: 1300 },
        createdAt: hoursAgo(12),
      },
      {
        groupId: walle.id,
        content: GROUP_SUMMARY_WALLE,
        usage: { promptTokens: 850, completionTokens: 380, totalTokens: 1230 },
        createdAt: daysAgo(1),
      },
      {
        groupId: clockwork.id,
        content: GROUP_SUMMARY_CLOCK,
        usage: { promptTokens: 700, completionTokens: 280, totalTokens: 980 },
        createdAt: daysAgo(1.5),
      },
    ],
  })

  // ── Notifications ──────────────────────────────────────────────────
  await prisma.notification.createMany({
    data: [
      {
        userId: students.jordan.id,
        type: NotificationType.TEACHER_INTERVENTION,
        title: "Instructor feedback — Team Stitch Pro",
        message: INTERVENTIONS.stitchScenes.slice(0, 180),
        source: "Dr. Alice Chen",
        projectId: project.id,
        groupId: stitch.id,
        stageId: stage2.id,
        interventionId: ivStitch.id,
        createdAt: daysAgo(3),
      },
      {
        userId: students.avery.id,
        type: NotificationType.TEACHER_INTERVENTION,
        title: "Instructor feedback — Team Stitch Pro",
        message: INTERVENTIONS.stitchScenes.slice(0, 180),
        source: "Dr. Alice Chen",
        projectId: project.id,
        groupId: stitch.id,
        stageId: stage2.id,
        interventionId: ivStitch.id,
        readAt: daysAgo(2),
        createdAt: daysAgo(3),
      },
      {
        userId: students.jordan.id,
        type: NotificationType.TEACHER_INTERVENTION,
        title: "Reminder — references from every member",
        message: INTERVENTIONS.stitchLink,
        source: "Dr. Alice Chen",
        projectId: project.id,
        groupId: stitch.id,
        stageId: stage1.id,
        interventionId: ivStitchRefs.id,
        readAt: daysAgo(10),
        createdAt: daysAgo(11),
      },
      {
        userId: students.riley.id,
        type: NotificationType.TEACHER_INTERVENTION,
        title: "Instructor feedback — Team Wall-E",
        message: INTERVENTIONS.walleParts.slice(0, 180),
        source: "Dr. Alice Chen",
        projectId: project.id,
        groupId: walle.id,
        stageId: stage1.id,
        interventionId: ivWalle.id,
        createdAt: daysAgo(6),
      },
      {
        userId: students.theo.id,
        type: NotificationType.TEACHER_INTERVENTION,
        title: "At-risk check-in — Team Clockwork",
        message: INTERVENTIONS.clockRisk.slice(0, 180),
        source: "Dr. Alice Chen",
        projectId: project.id,
        groupId: clockwork.id,
        stageId: stage1.id,
        interventionId: ivClock.id,
        createdAt: daysAgo(2),
      },
      {
        userId: students.jordan.id,
        type: NotificationType.CROSS_GROUP_COMMENT,
        title: "New peer comment on your Stage 1",
        message: "Riley Chen commented on Team Stitch Pro — Problem Definition",
        source: "Riley Chen",
        projectId: project.id,
        groupId: stitch.id,
        stageId: stage1.id,
        createdAt: daysAgo(4),
      },
      {
        userId: students.riley.id,
        type: NotificationType.STUDENT_MESSAGE_REPLY,
        title: "Jordan replied to your peer comment",
        message: "Thanks — linkage sketch is in our references attach…",
        source: "Jordan Lee",
        projectId: project.id,
        groupId: stitch.id,
        stageId: stage1.id,
        createdAt: daysAgo(3.8),
      },
      {
        userId: students.quinn.id,
        type: NotificationType.GROUP_APPLICATION_REJECTED,
        title: "Team application update",
        message: "Your application to Team Wall-E was not approved. You can apply to another team or wait for assignment.",
        source: "Team Wall-E",
        projectId: project.id,
        groupId: walle.id,
        createdAt: daysAgo(3),
      },
      {
        userId: teacher.id,
        type: NotificationType.TEACHER_MENTION,
        title: "Mentioned in discussion",
        message: "Sam Rivera mentioned you about Phase 2 BOM purchased parts.",
        source: "Sam Rivera",
        projectId: project.id,
        groupId: stitch.id,
        stageId: stage2.id,
        createdAt: hoursAgo(30),
      },
      {
        userId: teacher.id,
        type: NotificationType.TEACHER_REPLY,
        title: "You replied in discussion",
        message: "Your reply on BOM purchased parts is visible to Team Stitch Pro.",
        source: "Discussion",
        projectId: project.id,
        groupId: stitch.id,
        stageId: stage2.id,
        readAt: hoursAgo(19),
        createdAt: hoursAgo(20),
      },
      {
        userId: students.noah.id,
        type: NotificationType.SYSTEM_ALERT,
        title: "Application submitted",
        message: "Your request to join Team Stitch Pro is pending leader approval.",
        source: "System",
        projectId: project.id,
        groupId: stitch.id,
        createdAt: hoursAgo(6),
      },
      {
        userId: students.yuki.id,
        type: NotificationType.GROUP_APPLICATION_APPROVED,
        title: "Welcome to Team Radial Seven",
        message: "Your application was approved. You are now a member of Team Radial Seven.",
        source: "Team Radial Seven",
        projectId: project.id,
        groupId: radial.id,
        readAt: daysAgo(8),
        createdAt: daysAgo(9),
      },
      {
        userId: students.riley.id,
        type: NotificationType.SYSTEM_ALERT,
        title: "All stages complete",
        message: "Team Wall-E finished every stage — open the workspace to mark the project complete.",
        source: "System",
        projectId: project.id,
        groupId: walle.id,
        createdAt: hoursAgo(19),
      },
    ],
  })

  // ── Extra courses for full product-intro video ─────────────────────
  const warmup = await prisma.course.create({
    data: {
      name: WARMUP_COURSE.name,
      description: WARMUP_COURSE.description,
      inviteCode: WARMUP_COURSE.inviteCode,
      teacherId: teacher.id,
      startDate: WARMUP_COURSE.startDate,
      endDate: WARMUP_COURSE.endDate,
    },
  })
  await prisma.courseMember.createMany({
    data: [
      { userId: students.jordan.id, courseId: warmup.id },
      { userId: students.avery.id, courseId: warmup.id },
      { userId: students.noah.id, courseId: warmup.id },
      // Eva left — roster contrast / leftAt demo
      { userId: students.eva.id, courseId: warmup.id, leftAt: daysAgo(5) },
    ],
  })
  await prisma.project.create({
    data: {
      name: WARMUP_PROJECT.name,
      description: WARMUP_PROJECT.description,
      courseId: warmup.id,
      status: ProjectStatus.NOT_STARTED,
      maxGroupSize: WARMUP_PROJECT.maxGroupSize,
      startDate: WARMUP_PROJECT.startDate,
      endDate: WARMUP_PROJECT.endDate,
      stages: {
        create: [
          {
            name: "Idea board",
            description: "20+ doodles → top 5 annotated sketches",
            order: 1,
            aiTutorEnabled: false,
            guideText: "Warm-up only — no AI Tutor. Focus on observation + vision text on each sheet.",
            selfCheckItems: [
              { id: "w1-qty", label: "At least 20 raw ideas" },
              { id: "w1-top5", label: "Top 5 annotated" },
            ],
          },
          {
            name: "Peer sketch review",
            description: "Clarity / novelty / feasibility comments",
            order: 2,
            aiTutorEnabled: false,
            guideText: "Swap boards and comment with the given criteria.",
          },
        ],
      },
    },
  })
  await prisma.announcement.create({
    data: {
      courseId: warmup.id,
      authorId: teacher.id,
      title: "Warm-up is optional but recommended",
      content:
        "Finish pull-toy sketching before Week 7 team lock for ME102. You may leave this course anytime — it will not remove your ME102 team.",
      isPinned: true,
      createdAt: daysAgo(25),
    },
  })

  const sandbox = await prisma.course.create({
    data: {
      name: SHELL_COURSE.name,
      description: SHELL_COURSE.description,
      inviteCode: SHELL_COURSE.inviteCode,
      teacherId: teacher.id,
      startDate: SHELL_COURSE.startDate,
      endDate: SHELL_COURSE.endDate,
    },
  })
  // No projects / no members — teacher empty “create first project” path
  void sandbox

  // Extra showcase likes for analytics density (avoid duplicate unique pairs)
  const publishedWorks = await prisma.stageWork.findMany({
    where: { projectId: project.id, isPublished: true },
    select: { id: true },
  })
  const likeExtra: Array<{ stageWorkId: string; userId: string }> = []
  const likers = [students.jade, students.owen, students.yuki, students.quinn]
  for (const work of publishedWorks) {
    for (const u of likers) {
      likeExtra.push({ stageWorkId: work.id, userId: u.id })
    }
  }
  if (likeExtra.length > 0) {
    await prisma.stageWorkLike.createMany({ data: likeExtra })
  }

  // Stable fingerprint so re-seeds are recognizable in logs
  const fingerprint = createHash("sha1")
    .update(`demo|${course.inviteCode}|${project.name}|video-v3`)
    .digest("hex")
    .slice(0, 8)

  console.log("FULL product-intro video seed complete.\n")
  console.log(`Fingerprint: ${fingerprint}`)
  console.log("\n── Cast (password student123 unless noted) ──")
  console.log("  Teacher        teacher@example.com / teacher123")
  console.log("  Empty teacher  empty.teacher@example.com / teacher123  (0 courses)")
  console.log("  Jordan         student@example.com     Stitch Pro leader (PRIMARY)")
  console.log("  Avery/Sam      avery@ / sam@           Stitch Pro (3/4 + Noah PENDING)")
  console.log("  Riley+         riley@ casey@ jade@ owen@  Wall-E FULL 4/4 — Complete Project ENABLED")
  console.log("  Mei+           mei@ hao@ lin@ yuki@    Radial Seven COMPLETED archive")
  console.log("  Theo/Iris      theo@ / iris@           Clockwork AT_RISK")
  console.log("  Noah/Quinn/Eva noah@ quinn@ eva@       pending / rejected / left warm-up")
  console.log("\n── Courses ──")
  console.log("  COURSE2026  ME102 Product Design (main)")
  console.log("  WARMUP26    Sketching warm-up — NOT_STARTED project; Jordan can Leave Course")
  console.log("  SANDBOX26   Empty elective — teacher Create Project empty state")
  console.log("\n── Video beats ──")
  console.log("  Student: multi-course · todos · approve Noah · Tutor/@AI · showcase/Compare")
  console.log("  Student: Riley Complete Project · Mei completed badge · leave warm-up")
  console.log("  Teacher: 3 courses · monitor 4 health states · lectures · thinking · summaries")
  console.log("  Teacher: empty.teacher dashboard · sandbox create-project")
  console.log("  Live-only: register · create course · live LLM Ask/Compare/regenerate")
}

main()
  .catch((error) => {
    console.error(error)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
