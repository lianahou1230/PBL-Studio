import { resetFunctionTestData } from "./fixtures/function-test-data"
import { randomUUID } from "crypto"
import bcrypt from "bcryptjs"
import { UserRole } from "@prisma/client"
import {
  expect,
  test,
  type APIResponse,
  type BrowserContext,
  type Locator,
  type Page,
} from "@playwright/test"
import { prisma } from "../lib/db"

test.beforeEach(async () => {
  await resetFunctionTestData()
})

const STUDENT_PASSWORD = "student123"
const REGULAR_MEMBER_EMAIL = "student001@example.com"
const COURSE_NAME = "Student Function Test Course"
const PROJECT_NAME = "Student Function Test Project"
const TEAM_ONE_NAME = "Student Test Team 01"
const TEAM_TWO_NAME = "Student Test Team 02"

type TeamsPayload = {
  success: true
  data: {
    teams: Array<{
      id: string
      name: string
      memberCount: number
      userStatus: "none" | "joined" | "pending" | "rejected"
    }>
    joinedTeamId: string | null
    joinedAsLeader: boolean
  }
}

type ExistingTeamState = {
  userId: string
  projectId: string
  teamOneId: string
  teamTwoId: string
  memberships: Array<{
    id: string
    groupId: string
    projectId: string
    userId: string
    isLeader: boolean
    joinedAt: Date
  }>
  teamTwoMemberships: Array<{ id: string }>
  teamTwoApplications: Array<{ id: string; status: string }>
}

type IsolatedFixture = {
  prefix: string
  courseId: string
  courseName: string
  projectId: string
  teamId: string
  teamName: string
  leader: { id: string; email: string }
  applicant: { id: string; email: string }
  createdUsers: Array<{ id: string; email: string }>
}

async function signInAsStudent(page: Page, email: string) {
  await page.goto("/login")

  const studentRoleButton = page.getByRole("button", {
    name: "Student",
    exact: true,
  })
  await expect(studentRoleButton).toBeVisible()
  await studentRoleButton.click()

  const signInPanel = page.getByRole("tabpanel", { name: "Sign in" })
  await signInPanel.getByPlaceholder("Email address").fill(email)
  await signInPanel.getByPlaceholder("Password").fill(STUDENT_PASSWORD)

  const [loginResponse] = await Promise.all([
    page.waitForResponse(
      (response) =>
        response.request().method() === "POST" &&
        new URL(response.url()).pathname === "/api/auth/login",
    ),
    signInPanel
      .getByRole("button", { name: "Sign in", exact: true })
      .click(),
  ])

  expect(loginResponse.status()).toBe(200)
  await page.waitForURL((url) => url.pathname === "/")
  await expect(
    page.getByRole("heading", { name: "My projects", level: 2 }),
  ).toBeVisible()
}

function monitorServerFailures(page: Page) {
  const failures: string[] = []
  page.on("response", (response) => {
    if (response.status() >= 500) {
      failures.push(`${response.status()} ${response.url()}`)
    }
  })
  return failures
}

async function openTeamSelection(
  page: Page,
  courseName: string,
  projectName: string,
) {
  const courseLink = page.getByText(courseName, { exact: true })
  await expect(courseLink).toBeVisible()
  await courseLink.click()
  await expect(
    page.getByRole("heading", { name: courseName, level: 1 }),
  ).toBeVisible()

  const projectLink = page.getByText(projectName, { exact: true })
  await expect(projectLink).toBeVisible()
  const [teamsResponse] = await Promise.all([
    page.waitForResponse(
      (response) =>
        response.request().method() === "GET" &&
        /^\/api\/projects\/[^/]+\/teams$/.test(
          new URL(response.url()).pathname,
        ),
    ),
    projectLink.click(),
  ])

  expect(teamsResponse.status()).toBe(200)
  const payload = (await teamsResponse.json()) as TeamsPayload
  expect(payload.success).toBe(true)
  await expect(
    page.getByRole("heading", { name: projectName, level: 1 }),
  ).toBeVisible()
  return payload
}

function getTeamCard(page: Page, teamName: string): Locator {
  const teamList = page.locator('[data-slot="card"]').filter({
    has: page.getByText("Join an existing team", { exact: true }),
  })
  return teamList.locator("div.rounded-lg.border.p-4").filter({
    has: page.getByRole("heading", { name: teamName, level: 4 }),
  })
}

function getTeamFromPayload(payload: TeamsPayload, teamName: string) {
  const team = payload.data.teams.find((item) => item.name === teamName)
  expect(team).toBeTruthy()
  return team as TeamsPayload["data"]["teams"][number]
}

async function readExistingTeamState(): Promise<ExistingTeamState> {
  const user = await prisma.user.findUnique({
    where: { email: REGULAR_MEMBER_EMAIL },
    select: { id: true },
  })
  const project = await prisma.project.findFirst({
    where: { name: PROJECT_NAME, course: { name: COURSE_NAME } },
    select: { id: true },
  })
  expect(user).toBeTruthy()
  expect(project).toBeTruthy()

  const teams = await prisma.group.findMany({
    where: {
      projectId: project?.id,
      name: { in: [TEAM_ONE_NAME, TEAM_TWO_NAME] },
    },
    select: { id: true, name: true },
  })
  const teamOne = teams.find((team) => team.name === TEAM_ONE_NAME)
  const teamTwo = teams.find((team) => team.name === TEAM_TWO_NAME)
  expect(teamOne).toBeTruthy()
  expect(teamTwo).toBeTruthy()

  const projectId = project?.id as string
  const userId = user?.id as string
  const teamOneId = teamOne?.id as string
  const teamTwoId = teamTwo?.id as string
  const memberships = await prisma.groupMembership.findMany({
    where: { projectId, userId },
    select: {
      id: true,
      groupId: true,
      projectId: true,
      userId: true,
      isLeader: true,
      joinedAt: true,
    },
    orderBy: { id: "asc" },
  })
  const teamTwoMemberships = await prisma.groupMembership.findMany({
    where: { projectId, groupId: teamTwoId, userId },
    select: { id: true },
  })
  const teamTwoApplications = await prisma.groupApplication.findMany({
    where: { projectId, groupId: teamTwoId, userId },
    select: { id: true, status: true },
    orderBy: { id: "asc" },
  })

  return {
    userId,
    projectId,
    teamOneId,
    teamTwoId,
    memberships,
    teamTwoMemberships,
    teamTwoApplications,
  }
}

async function createIsolatedFullTeamFixture(): Promise<IsolatedFixture> {
  const token = `${Date.now()}-${randomUUID().slice(0, 8)}`
  const prefix = `E2E Team Capacity ${token}`
  const emailPrefix = `e2e-team-capacity-${token}`
  const passwordHash = await bcrypt.hash(STUDENT_PASSWORD, 10)

  return prisma.$transaction(async (tx) => {
    const teacher = await tx.user.create({
      data: {
        email: `${emailPrefix}-teacher@example.test`,
        name: `${prefix} Teacher`,
        passwordHash,
        role: UserRole.TEACHER,
      },
      select: { id: true, email: true },
    })

    const students: Array<{ id: string; email: string }> = []
    for (let index = 0; index < 6; index += 1) {
      students.push(
        await tx.user.create({
          data: {
            email: `${emailPrefix}-student-${index + 1}@example.test`,
            name: `${prefix} Student ${index + 1}`,
            passwordHash,
            role: UserRole.STUDENT,
          },
          select: { id: true, email: true },
        }),
      )
    }

    const courseName = `${prefix} Course`
    const course = await tx.course.create({
      data: {
        name: courseName,
        description: `${prefix} isolated course`,
        inviteCode: `CAPACITY-${token}`,
        teacherId: teacher.id,
        startDate: new Date("2026-01-01T00:00:00.000Z"),
        endDate: new Date("2027-01-01T00:00:00.000Z"),
      },
      select: { id: true },
    })
    const project = await tx.project.create({
      data: {
        name: `${prefix} Project`,
        description: `${prefix} isolated project`,
        courseId: course.id,
        maxGroupSize: 5,
      },
      select: { id: true, name: true },
    })
    const teamName = `${prefix} Team`
    const team = await tx.group.create({
      data: {
        name: teamName,
        projectId: project.id,
        maxMembers: 5,
      },
      select: { id: true },
    })

    for (const student of students) {
      await tx.courseMember.create({
        data: { courseId: course.id, userId: student.id },
      })
    }
    for (let index = 0; index < 5; index += 1) {
      await tx.groupMembership.create({
        data: {
          projectId: project.id,
          groupId: team.id,
          userId: students[index].id,
          isLeader: index === 0,
        },
      })
    }

    return {
      prefix,
      courseId: course.id,
      courseName,
      projectId: project.id,
      teamId: team.id,
      teamName,
      leader: students[0],
      applicant: students[5],
      createdUsers: [teacher, ...students],
    }
  })
}

async function cleanupIsolatedFixture(fixture: IsolatedFixture) {
  const cleanupErrors: unknown[] = []

  try {
    const course = await prisma.course.findUnique({
      where: { id: fixture.courseId },
      select: { id: true, name: true },
    })
    if (course?.name === fixture.courseName) {
      await prisma.course.delete({ where: { id: course.id } })
    }
  } catch (error) {
    cleanupErrors.push(error)
  }

  for (const createdUser of fixture.createdUsers) {
    try {
      const user = await prisma.user.findUnique({
        where: { id: createdUser.id },
        select: { id: true, email: true },
      })
      if (user?.email === createdUser.email) {
        await prisma.user.delete({ where: { id: user.id } })
      }
    } catch (error) {
      cleanupErrors.push(error)
    }
  }

  if (cleanupErrors.length > 0) {
    throw new AggregateError(cleanupErrors, `Failed to clean ${fixture.prefix}`)
  }
}

async function expectFullTeamRejection(response: APIResponse) {
  expect(response.status()).toBe(409)
  expect(response.status()).toBeLessThan(500)
  const body = await response.text()
  expect(body).toMatch(/full/i)
  expect(body).not.toMatch(/"success"\s*:\s*true/i)
}

test("student already in Team 01 cannot apply to Team 02", async ({
  browser,
}) => {
  const baseURL = test.info().project.use.baseURL ?? "http://localhost:3000"
  const context = await browser.newContext({ baseURL })

  try {
    const before = await readExistingTeamState()
    expect(before.memberships).toHaveLength(1)
    expect(before.memberships[0].groupId).toBe(before.teamOneId)
    expect(before.teamTwoMemberships).toHaveLength(0)
    expect(before.teamTwoApplications).toHaveLength(0)

    const page = await context.newPage()
    const serverFailures = monitorServerFailures(page)
    await signInAsStudent(page, REGULAR_MEMBER_EMAIL)
    const teamsPayload = await openTeamSelection(
      page,
      COURSE_NAME,
      PROJECT_NAME,
    )
    expect(teamsPayload.data.joinedTeamId).toBe(before.teamOneId)
    expect(getTeamFromPayload(teamsPayload, TEAM_ONE_NAME).userStatus).toBe(
      "joined",
    )
    expect(getTeamFromPayload(teamsPayload, TEAM_TWO_NAME).userStatus).toBe(
      "none",
    )

    const teamTwoCard = getTeamCard(page, TEAM_TWO_NAME)
    await expect(teamTwoCard).toHaveCount(1)
    await expect(
      teamTwoCard.getByRole("button", { name: "Apply to join", exact: true }),
    ).toHaveCount(0)
    await expect(
      teamTwoCard.getByRole("button", { name: "Reapply", exact: true }),
    ).toHaveCount(0)

    const after = await readExistingTeamState()
    expect(after.memberships).toEqual(before.memberships)
    expect(after.teamTwoMemberships).toHaveLength(0)
    expect(after.teamTwoApplications).toHaveLength(0)
    expect(serverFailures).toEqual([])
  } finally {
    try {
      await context.close()
    } finally {
      await prisma.$disconnect()
    }
  }
})

test("full five-member team rejects a sixth applicant", async ({ browser }) => {
  test.setTimeout(120_000)
  const baseURL = test.info().project.use.baseURL ?? "http://localhost:3000"
  let fixture: IsolatedFixture | null = null
  let applicantContext: BrowserContext | null = null
  let leaderContext: BrowserContext | null = null

  try {
    fixture = await createIsolatedFullTeamFixture()
    applicantContext = await browser.newContext({ baseURL })
    leaderContext = await browser.newContext({ baseURL })

    const applicantPage = await applicantContext.newPage()
    const applicantServerFailures = monitorServerFailures(applicantPage)
    await signInAsStudent(applicantPage, fixture.applicant.email)
    const applicantTeams = await openTeamSelection(
      applicantPage,
      fixture.courseName,
      `${fixture.prefix} Project`,
    )
    const fullTeam = getTeamFromPayload(applicantTeams, fixture.teamName)
    expect(fullTeam.id).toBe(fixture.teamId)
    expect(fullTeam.memberCount).toBe(5)

    const fullTeamCard = getTeamCard(applicantPage, fixture.teamName)
    await expect(fullTeamCard).toHaveCount(1)
    await expect(
      fullTeamCard.getByRole("button", { name: "Full", exact: true }),
    ).toBeVisible()
    await expect(
      fullTeamCard.getByRole("button", { name: "Full", exact: true }),
    ).toBeDisabled()
    await expect(
      fullTeamCard.getByRole("button", {
        name: "Apply to join",
        exact: true,
      }),
    ).toHaveCount(0)

    const applyPath =
      `/api/projects/${fixture.projectId}/teams/${fixture.teamId}/apply`
    const applyResponse = await applicantContext.request.post(applyPath)
    expect(new URL(applyResponse.url()).pathname).toBe(applyPath)
    await expectFullTeamRejection(applyResponse)

    const leaderPage = await leaderContext.newPage()
    const leaderServerFailures = monitorServerFailures(leaderPage)
    await signInAsStudent(leaderPage, fixture.leader.email)
    const approvePath =
      `/api/projects/${fixture.projectId}/teams/${fixture.teamId}` +
      `/applications/${fixture.applicant.id}/approve`
    const approveResponse = await leaderContext.request.post(approvePath)
    expect(new URL(approveResponse.url()).pathname).toBe(approvePath)
    await expectFullTeamRejection(approveResponse)

    const memberships = await prisma.groupMembership.findMany({
      where: { projectId: fixture.projectId, groupId: fixture.teamId },
      select: { id: true, userId: true },
      orderBy: { id: "asc" },
    })
    const applicantMemberships = memberships.filter(
      (membership) => membership.userId === fixture?.applicant.id,
    )
    const applications = await prisma.groupApplication.findMany({
      where: {
        projectId: fixture.projectId,
        groupId: fixture.teamId,
        userId: fixture.applicant.id,
      },
      select: { id: true, status: true },
    })

    expect(memberships).toHaveLength(5)
    expect(new Set(memberships.map((membership) => membership.userId)).size).toBe(5)
    expect(applicantMemberships).toHaveLength(0)
    expect(applications).toHaveLength(0)
    expect(applicantServerFailures).toEqual([])
    expect(leaderServerFailures).toEqual([])
  } finally {
    try {
      await Promise.all([
        applicantContext?.close(),
        leaderContext?.close(),
      ])
    } finally {
      try {
        if (fixture) await cleanupIsolatedFixture(fixture)
      } finally {
        await prisma.$disconnect()
      }
    }
  }
})
