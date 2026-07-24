import { mkdir, writeFile } from "node:fs/promises"
import path from "node:path"
import bcrypt from "bcryptjs"
import {
  GroupApplicationStatus,
  ProjectStatus,
  StageWorkStatus,
  UserRole,
} from "@prisma/client"
import { prisma } from "../../lib/db"

const TEST_PASSWORD = "student123"
const TEST_EMAILS = [
  "teacher@example.com",
  "student@example.com",
  "student001@example.com",
  "student002@example.com",
  "student003@example.com",
  "student004@example.com",
  "student005@example.com",
] as const

const STAGES = [
  "Problem framing",
  "Concept generation",
  "Feasibility review",
  "Prototyping",
  "Test & reflect",
] as const

const FEEDBACK_ATTACHMENT = {
  storageKey: "e2e-function-feedback.txt",
  originalName: "e2e-instructor-feedback-attachment.txt",
  content: "SchoolAI instructor feedback attachment test",
} as const

const DISCUSSION_ATTACHMENT = {
  storageKey: "e2e-function-discussion.txt",
  originalName: "e2e-team-discussion-attachment.txt",
  content: "SchoolAI automated team discussion attachment test",
} as const

async function writeFixtureAttachments() {
  const uploadDirectory = path.join(process.cwd(), "public", "uploads")
  await mkdir(uploadDirectory, { recursive: true })
  await Promise.all(
    [FEEDBACK_ATTACHMENT, DISCUSSION_ATTACHMENT].map((attachment) =>
      writeFile(
        path.join(uploadDirectory, attachment.storageKey),
        attachment.content,
        "utf8",
      ),
    ),
  )
}

export async function resetFunctionTestData() {
  const passwordHash = await bcrypt.hash(TEST_PASSWORD, 10)

  await prisma.$transaction(async (tx) => {
    await tx.course.deleteMany({
      where: {
        OR: [
          { inviteCode: "COURSEDXEw7T" },
          { name: "Student Function Test Course" },
        ],
      },
    })
    await tx.user.deleteMany({
      where: { email: { in: [...TEST_EMAILS] } },
    })

    const teacher = await tx.user.create({
      data: {
        id: "e2e-function-teacher",
        email: TEST_EMAILS[0],
        name: "Function Test Teacher",
        passwordHash: await bcrypt.hash("teacher123", 10),
        role: UserRole.TEACHER,
      },
    })
    const students = await Promise.all(
      TEST_EMAILS.slice(1).map((email, index) =>
        tx.user.create({
          data: {
            id: `e2e-function-student-${index}`,
            email,
            name:
              index === 0
                ? "Test Student"
                : `Test Student ${String(index).padStart(3, "0")}`,
            passwordHash,
            role: UserRole.STUDENT,
          },
        }),
      ),
    )

    const course = await tx.course.create({
      data: {
        id: "e2e-function-course",
        name: "Student Function Test Course",
        description: "[E2E_FUNCTION_TEST] deterministic student regression data",
        inviteCode: "COURSEDXEw7T",
        teacherId: teacher.id,
        startDate: new Date("2026-01-01T00:00:00.000Z"),
        endDate: new Date("2027-01-01T00:00:00.000Z"),
      },
    })
    await tx.courseMember.createMany({
      data: students.map((student) => ({
        courseId: course.id,
        userId: student.id,
        joinedAt: new Date("2026-01-02T00:00:00.000Z"),
      })),
    })

    const project = await tx.project.create({
      data: {
        id: "e2e-function-project",
        name: "Student Function Test Project",
        description: "[E2E_FUNCTION_TEST] student workspace regression project",
        courseId: course.id,
        startDate: new Date("2026-01-05T00:00:00.000Z"),
        endDate: new Date("2026-12-15T00:00:00.000Z"),
        maxGroupSize: 5,
        status: ProjectStatus.IN_PROGRESS,
      },
    })
    const stages = await Promise.all(
      STAGES.map((name, index) =>
        tx.projectStage.create({
          data: {
            id: `e2e-function-stage-${index + 1}`,
            projectId: project.id,
            name,
            description: `${name} test stage`,
            guideText: `${name} guide`,
            order: index + 1,
          },
        }),
      ),
    )

    const teamOne = await tx.group.create({
      data: {
        id: "e2e-function-team-01",
        name: "Student Test Team 01",
        researchDirection: "Deterministic Team One",
        projectId: project.id,
        maxMembers: 5,
        lastActivityAt: new Date("2026-07-01T04:00:00.000Z"),
      },
    })
    const teamTwo = await tx.group.create({
      data: {
        id: "e2e-function-team-02",
        name: "Student Test Team 02",
        researchDirection: "Deterministic Team Two",
        projectId: project.id,
        maxMembers: 5,
        lastActivityAt: new Date("2026-07-01T05:00:00.000Z"),
      },
    })
    await tx.groupMembership.createMany({
      data: [
        {
          id: "e2e-function-membership-team1-lead",
          projectId: project.id,
          groupId: teamOne.id,
          userId: students[0].id,
          isLeader: true,
        },
        {
          id: "e2e-function-membership-team1-member",
          projectId: project.id,
          groupId: teamOne.id,
          userId: students[1].id,
          isLeader: false,
        },
        {
          id: "e2e-function-membership-team2-lead",
          projectId: project.id,
          groupId: teamTwo.id,
          userId: students[2].id,
          isLeader: true,
        },
      ],
    })
    await tx.groupApplication.create({
      data: {
        id: "e2e-function-team1-application",
        projectId: project.id,
        groupId: teamOne.id,
        userId: students[3].id,
        status: GroupApplicationStatus.PENDING,
        createdAt: new Date("2026-07-03T00:00:00.000Z"),
      },
    })

    const teamOnePublishedWork = await tx.stageWork.create({
      data: {
        id: "e2e-function-team1-problem-work",
        projectId: project.id,
        groupId: teamOne.id,
        stageId: stages[0].id,
        status: StageWorkStatus.COMPLETED,
        draftContent: "E2E Draft Persistence Test",
        publicContent: "E2E Draft Persistence Test",
        isPublished: true,
        publishedAt: new Date("2026-07-04T00:00:00.000Z"),
        completedAt: new Date("2026-07-04T00:00:00.000Z"),
        lastDraftSavedAt: new Date("2026-07-04T00:00:00.000Z"),
      },
    })
    await tx.stageWorkLike.create({
      data: {
        id: "e2e-function-team2-like",
        stageWorkId: teamOnePublishedWork.id,
        userId: students[2].id,
      },
    })
    const peerComment = await tx.stageWorkComment.create({
      data: {
        id: "e2e-function-peer-comment",
        stageWorkId: teamOnePublishedWork.id,
        authorId: students[2].id,
        groupId: teamTwo.id,
        content: "E2E Cross-group Comment Test",
        createdAt: new Date("2026-07-05T00:00:00.000Z"),
      },
    })
    await tx.stageWorkComment.create({
      data: {
        id: "e2e-function-peer-reply",
        stageWorkId: teamOnePublishedWork.id,
        authorId: students[0].id,
        groupId: teamOne.id,
        parentId: peerComment.id,
        content: "E2E Team 01 Reply Test",
        createdAt: new Date("2026-07-05T01:00:00.000Z"),
      },
    })

    await tx.teacherIntervention.createMany({
      data: [
        {
          id: "e2e-function-stage-feedback",
          projectId: project.id,
          groupId: teamOne.id,
          stageId: stages[0].id,
          teacherId: teacher.id,
          content: "E2E Problem Framing Stage Feedback Test",
          createdAt: new Date("2026-07-06T00:00:00.000Z"),
        },
        {
          id: "e2e-function-stage-feedback-attachment",
          projectId: project.id,
          groupId: teamTwo.id,
          stageId: stages[4].id,
          teacherId: teacher.id,
          content: "E2E Instructor Feedback Attachment Test",
          attachmentUrl: `/uploads/${FEEDBACK_ATTACHMENT.storageKey}`,
          attachmentName: FEEDBACK_ATTACHMENT.originalName,
          createdAt: new Date("2026-07-06T01:00:00.000Z"),
        },
      ],
    })
    await tx.discussionPost.createMany({
      data: [
        {
          id: "e2e-function-team1-member-discussion",
          projectId: project.id,
          groupId: teamOne.id,
          stageId: stages[0].id,
          authorId: students[1].id,
          content: "E2E Regular Member Collaboration Test",
          createdAt: new Date("2026-07-06T22:00:00.000Z"),
          updatedAt: new Date("2026-07-06T22:00:00.000Z"),
        },
        {
          id: "e2e-function-team1-existing-discussion",
          projectId: project.id,
          groupId: teamOne.id,
          stageId: stages[0].id,
          authorId: students[0].id,
          content: "E2E Team Discussion Persistence Test",
          createdAt: new Date("2026-07-06T23:00:00.000Z"),
          updatedAt: new Date("2026-07-06T23:00:00.000Z"),
        },
        {
          id: "e2e-function-team2-discussion-attachment",
          projectId: project.id,
          groupId: teamTwo.id,
          stageId: stages[3].id,
          authorId: students[2].id,
          content: "E2E Team Discussion Attachment Test",
          attachmentUrl: `/uploads/${DISCUSSION_ATTACHMENT.storageKey}`,
          attachmentName: DISCUSSION_ATTACHMENT.originalName,
          createdAt: new Date("2026-07-07T00:00:00.000Z"),
          updatedAt: new Date("2026-07-07T00:00:00.000Z"),
        },
        {
          id: "e2e-function-team2-near-limit",
          projectId: project.id,
          groupId: teamTwo.id,
          stageId: stages[3].id,
          authorId: students[2].id,
          content: "E2E Near-Limit Attachment Test",
          createdAt: new Date("2026-07-07T01:00:00.000Z"),
          updatedAt: new Date("2026-07-07T01:00:00.000Z"),
        },
      ],
    })

    const completedProject = await tx.project.create({
      data: {
        id: "e2e-completion-project",
        name: "Project Completion Test Project",
        description: "[E2E_FUNCTION_TEST] completed project regression data",
        courseId: course.id,
        startDate: new Date("2026-01-05T00:00:00.000Z"),
        endDate: new Date("2026-06-30T00:00:00.000Z"),
        maxGroupSize: 5,
        status: ProjectStatus.COMPLETED,
      },
    })
    const completedStages = await Promise.all(
      STAGES.map((name, index) =>
        tx.projectStage.create({
          data: {
            id: `e2e-completion-stage-${index + 1}`,
            projectId: completedProject.id,
            name,
            description: `${name} completed test stage`,
            order: index + 1,
          },
        }),
      ),
    )
    const completedGroup = await tx.group.create({
      data: {
        id: "e2e-completion-team",
        name: "Project Completion Test Team",
        projectId: completedProject.id,
        maxMembers: 5,
        lastActivityAt: new Date("2026-07-08T00:00:00.000Z"),
        projectCompletedAt: new Date("2026-07-08T00:00:00.000Z"),
      },
    })
    await tx.groupMembership.create({
      data: {
        id: "e2e-completion-membership",
        projectId: completedProject.id,
        groupId: completedGroup.id,
        userId: students[5].id,
        isLeader: true,
      },
    })
    const completionDeliverables = [
      "E2E Project Completion Test - Problem framing",
      "E2E Project Completion Test - Concept generation",
      "E2E Project Completion Test - Feasibility review",
      "E2E Project Completion Test - Prototyping",
      "E2E Project Completion Test - Test and reflect",
    ]
    await tx.stageWork.createMany({
      data: completedStages.map((stage, index) => ({
        id: `e2e-completion-work-${index + 1}`,
        projectId: completedProject.id,
        groupId: completedGroup.id,
        stageId: stage.id,
        status: StageWorkStatus.COMPLETED,
        draftContent: completionDeliverables[index],
        completedAt: new Date("2026-07-08T00:00:00.000Z"),
        lastDraftSavedAt: new Date("2026-07-08T00:00:00.000Z"),
      })),
    })
  })

  await writeFixtureAttachments()
}
