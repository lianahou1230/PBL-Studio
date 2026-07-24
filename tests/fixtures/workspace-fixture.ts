import { randomUUID } from "node:crypto"
import bcrypt from "bcryptjs"
import { ProjectStatus, UserRole } from "@prisma/client"
import {
  expect,
  test as base,
  type Page,
} from "@playwright/test"
import { prisma } from "../../lib/db"

export const WORKSPACE_FIXTURE_PASSWORD = "student123"

export type WorkspaceFixture = {
  courseId: string
  courseName: string
  projectId: string
  projectName: string
  groupId: string
  groupName: string
  initialActivityAt: Date
  student: { id: string; email: string }
  teacher: { id: string; email: string }
  stages: Array<{ id: string; name: string; order: number }>
}

async function createWorkspaceFixture(workerIndex: number): Promise<WorkspaceFixture> {
  const uniqueId = `${workerIndex}-${randomUUID()}`
  const shortId = uniqueId.slice(0, 14)
  const prefix = `Workspace E2E ${shortId}`
  const initialActivityAt = new Date("2026-07-01T04:00:00.000Z")
  const passwordHash = await bcrypt.hash(WORKSPACE_FIXTURE_PASSWORD, 10)

  return prisma.$transaction(async (tx) => {
    const teacher = await tx.user.create({
      data: {
        email: `workspace-${uniqueId}-teacher@example.test`,
        name: `${prefix} Teacher`,
        passwordHash,
        role: UserRole.TEACHER,
      },
      select: { id: true, email: true },
    })
    const student = await tx.user.create({
      data: {
        email: `workspace-${uniqueId}-student@example.test`,
        name: `${prefix} Student`,
        passwordHash,
        role: UserRole.STUDENT,
      },
      select: { id: true, email: true },
    })
    const courseName = `${prefix} Course`
    const course = await tx.course.create({
      data: {
        name: courseName,
        description: `${prefix} isolated course`,
        inviteCode: `WORKSPACE-${uniqueId}`,
        teacherId: teacher.id,
        startDate: new Date("2026-01-01T00:00:00.000Z"),
        endDate: new Date("2027-01-01T00:00:00.000Z"),
      },
      select: { id: true },
    })
    await tx.courseMember.create({
      data: { courseId: course.id, userId: student.id },
    })

    const projectName = `${prefix} Project`
    const project = await tx.project.create({
      data: {
        name: projectName,
        description: `${prefix} isolated project`,
        courseId: course.id,
        maxGroupSize: 5,
        status: ProjectStatus.IN_PROGRESS,
      },
      select: { id: true },
    })
    const stages = await Promise.all(
      ["Primary draft stage", "Secondary stage"].map((name, index) =>
        tx.projectStage.create({
          data: {
            projectId: project.id,
            name: `${name} ${shortId}`,
            description: `${name} description`,
            order: index + 1,
          },
          select: { id: true, name: true, order: true },
        }),
      ),
    )
    const groupName = `${prefix} Team`
    const group = await tx.group.create({
      data: {
        name: groupName,
        projectId: project.id,
        maxMembers: 5,
        lastActivityAt: initialActivityAt,
      },
      select: { id: true },
    })
    await tx.groupMembership.create({
      data: {
        projectId: project.id,
        groupId: group.id,
        userId: student.id,
        isLeader: true,
      },
    })

    return {
      courseId: course.id,
      courseName,
      projectId: project.id,
      projectName,
      groupId: group.id,
      groupName,
      initialActivityAt,
      student,
      teacher,
      stages,
    }
  })
}

async function cleanupWorkspaceFixture(fixture: WorkspaceFixture) {
  const course = await prisma.course.findUnique({
    where: { id: fixture.courseId },
    select: { id: true, name: true },
  })
  if (course?.name === fixture.courseName) {
    await prisma.course.delete({ where: { id: course.id } })
  }

  for (const createdUser of [fixture.student, fixture.teacher]) {
    const user = await prisma.user.findUnique({
      where: { id: createdUser.id },
      select: { id: true, email: true },
    })
    if (user?.email === createdUser.email) {
      await prisma.user.delete({ where: { id: user.id } })
    }
  }
}

export const test = base.extend<{ workspaceFixture: WorkspaceFixture }>({
  workspaceFixture: async ({}, use, testInfo) => {
    const fixture = await createWorkspaceFixture(testInfo.workerIndex)
    try {
      await use(fixture)
    } finally {
      await cleanupWorkspaceFixture(fixture)
    }
  },
})

export { expect }

export async function signInAsWorkspaceStudent(
  page: Page,
  fixture: WorkspaceFixture,
) {
  await page.goto("/login")
  await page.getByRole("button", { name: "Student", exact: true }).click()
  const signInPanel = page.getByRole("tabpanel", { name: "Sign in" })
  await signInPanel.getByPlaceholder("Email address").fill(fixture.student.email)
  await signInPanel.getByPlaceholder("Password").fill(WORKSPACE_FIXTURE_PASSWORD)
  const [response] = await Promise.all([
    page.waitForResponse(
      (candidate) =>
        candidate.request().method() === "POST" &&
        new URL(candidate.url()).pathname === "/api/auth/login",
    ),
    signInPanel.getByRole("button", { name: "Sign in", exact: true }).click(),
  ])
  expect(response.status()).toBe(200)
  await page.waitForURL((url) => url.pathname === "/")
}

export async function openWorkspace(page: Page, fixture: WorkspaceFixture) {
  await expect(
    page.getByRole("heading", { name: "My projects", level: 2 }),
  ).toBeVisible()
  await page.getByText(fixture.projectName, { exact: true }).click()
  await expect(
    page.getByRole("heading", { name: fixture.groupName, level: 3 }),
  ).toBeVisible()
}

export async function openStage(page: Page, stageName: string) {
  const escapedName = stageName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
  await page
    .getByRole("button", { name: new RegExp(`^${escapedName}\\b`) })
    .click()
  await expect(
    page.getByRole("heading", { name: stageName, level: 1 }),
  ).toBeVisible()
}

export async function readWorkspaceMarkers(fixture: WorkspaceFixture) {
  const [stageWorkCount, snapshotCount, group] = await Promise.all([
    prisma.stageWork.count({
      where: { projectId: fixture.projectId, groupId: fixture.groupId },
    }),
    prisma.stageWorkSnapshot.count({
      where: {
        stageWork: {
          projectId: fixture.projectId,
          groupId: fixture.groupId,
        },
      },
    }),
    prisma.group.findUnique({
      where: { id: fixture.groupId },
      select: { lastActivityAt: true },
    }),
  ])
  return {
    stageWorkCount,
    snapshotCount,
    groupLastActivityAt: group?.lastActivityAt?.toISOString() ?? null,
  }
}
