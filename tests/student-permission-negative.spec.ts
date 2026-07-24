import { resetFunctionTestData } from "./fixtures/function-test-data"
import {
  expect,
  test,
  type BrowserContext,
  type Locator,
  type Page,
} from "@playwright/test"
import { prisma } from "../lib/db"

test.beforeEach(async () => {
  await resetFunctionTestData()
})

const REGULAR_MEMBER_EMAIL = "student001@example.com"
const APPLICANT_EMAIL = "student003@example.com"
const APPLICANT_DISPLAY_NAME = "Test Student 003"
const STUDENT_PASSWORD = "student123"
const COURSE_NAME = "Student Function Test Course"
const PROJECT_NAME = "Student Function Test Project"
const TEAM_NAME = "Student Test Team 01"

type LoginPayload = {
  success: true
  data: { user: { id: string; email: string; name: string } }
}

type TeamsPayload = {
  success: true
  data: {
    teams: Array<{
      id: string
      name: string
      userStatus: "none" | "joined" | "pending" | "rejected"
      pendingApplications: Array<{ userId: string; name: string }>
    }>
    joinedTeamId: string | null
    joinedAsLeader: boolean
  }
}

type JsonResponse = {
  status(): number
  json(): Promise<unknown>
}

async function expectOkJson<T>(response: JsonResponse): Promise<T> {
  expect(response.status()).toBe(200)
  const payload = (await response.json()) as T & { success: boolean }
  expect(payload.success).toBe(true)
  return payload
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

  const loginPayload = await expectOkJson<LoginPayload>(loginResponse)
  await page.waitForURL((url) => url.pathname === "/")
  await expect(
    page.getByRole("heading", { name: "My projects", level: 2 }),
  ).toBeVisible()
  return loginPayload.data.user
}

function getCourseCard(page: Page): Locator {
  return page
    .locator('[data-slot="card"]')
    .filter({ has: page.getByText(COURSE_NAME, { exact: true }) })
    .filter({ has: page.getByText(/^Instructor:\s/) })
}

async function findProjectId(context: BrowserContext) {
  const coursesResponse = await context.request.get("/api/me/courses")
  const coursesPayload = await expectOkJson<{
    success: true
    data: { courses: Array<{ id: string; name: string }> }
  }>(coursesResponse)
  const course = coursesPayload.data.courses.find(
    (item) => item.name === COURSE_NAME,
  )
  expect(course).toBeTruthy()

  const courseResponse = await context.request.get(
    `/api/courses/${course?.id}`,
  )
  const coursePayload = await expectOkJson<{
    success: true
    data: {
      course: { projects: Array<{ id: string; name: string }> }
    }
  }>(courseResponse)
  const project = coursePayload.data.course.projects.find(
    (item) => item.name === PROJECT_NAME,
  )
  expect(project).toBeTruthy()
  return project?.id as string
}

async function readTeams(context: BrowserContext, projectId: string) {
  const response = await context.request.get(
    `/api/projects/${projectId}/teams`,
  )
  return expectOkJson<TeamsPayload>(response)
}

function getTeam(
  payload: TeamsPayload,
  teamName: string,
) {
  const team = payload.data.teams.find((item) => item.name === teamName)
  expect(team).toBeTruthy()
  return team as TeamsPayload["data"]["teams"][number]
}

async function expectApplicantStillPending(
  applicantContext: BrowserContext,
  projectId: string,
) {
  const payload = await readTeams(applicantContext, projectId)
  const team = getTeam(payload, TEAM_NAME)
  expect(team.userStatus).toBe("pending")
  expect(payload.data.joinedTeamId).toBeNull()
}

async function readGroupApplications(
  projectId: string,
  groupId: string,
  userId: string,
) {
  return prisma.groupApplication.findMany({
    where: { projectId, groupId, userId },
    select: {
      id: true,
      projectId: true,
      groupId: true,
      userId: true,
      status: true,
      createdAt: true,
    },
    orderBy: { id: "asc" },
  })
}

async function openTeamDetails(page: Page) {
  const courseCard = getCourseCard(page)
  await expect(courseCard).toHaveCount(1)
  await courseCard.getByText(COURSE_NAME, { exact: true }).click()

  await expect(
    page.getByRole("heading", { name: COURSE_NAME, level: 1 }),
  ).toBeVisible()
  const projectLink = page.getByText(PROJECT_NAME, { exact: true })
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

  const teamsPayload = await expectOkJson<TeamsPayload>(teamsResponse)
  await expect(
    page.getByRole("heading", { name: TEAM_NAME, level: 4 }),
  ).toBeVisible()
  return teamsPayload
}

test("student is denied by the real instructor dashboard route", async ({
  browser,
}) => {
  const baseURL = test.info().project.use.baseURL ?? "http://localhost:3000"
  const context = await browser.newContext({ baseURL })

  try {
    const page = await context.newPage()
    await signInAsStudent(page, REGULAR_MEMBER_EMAIL)

    // The UI has only / and /login pages. This is the concrete route that
    // supplies the instructor dashboard and enforces the teacher role.
    const navigationResponse = await page.goto("/api/teacher/dashboard")
    if (!navigationResponse) {
      throw new Error("Instructor dashboard route returned no navigation response")
    }
    const status = navigationResponse.status()
    expect(status).not.toBe(500)
    expect([401, 403, 404]).toContain(status)

    const responseBody = await navigationResponse.text()
    expect(responseBody).not.toContain("Instructor workspace")
    expect(responseBody).not.toContain("Create course")
    expect(responseBody).not.toContain("Project monitor")
    await expect(
      page.getByText("Instructor workspace", { exact: true }),
    ).toHaveCount(0)
    await expect(
      page.getByText("Create course", { exact: true }),
    ).toHaveCount(0)
  } finally {
    await context.close()
  }
})

test("regular team member cannot see pending application controls", async ({
  browser,
}) => {
  const baseURL = test.info().project.use.baseURL ?? "http://localhost:3000"
  const regularContext = await browser.newContext({ baseURL })
  const applicantContext = await browser.newContext({ baseURL })

  try {
    const regularPage = await regularContext.newPage()
    await signInAsStudent(regularPage, REGULAR_MEMBER_EMAIL)
    const teamsPayload = await openTeamDetails(regularPage)

    const teamFromApi = getTeam(teamsPayload, TEAM_NAME)
    expect(teamsPayload.data.joinedAsLeader).toBe(false)
    expect(teamFromApi.pendingApplications).toEqual([])
    expect(JSON.stringify(teamsPayload)).not.toContain(APPLICANT_EMAIL)
    expect(JSON.stringify(teamsPayload)).not.toContain(APPLICANT_DISPLAY_NAME)

    const teamCard = regularPage
      .locator('[data-slot="card"]')
      .filter({
        has: regularPage.getByRole("heading", {
          name: TEAM_NAME,
          level: 4,
        }),
      })
    await expect(teamCard).toHaveCount(1)
    await expect(
      teamCard.getByText("Pending applications", { exact: true }),
    ).toHaveCount(0)
    await expect(
      teamCard.getByText(APPLICANT_DISPLAY_NAME, { exact: true }),
    ).toHaveCount(0)
    await expect(
      teamCard.getByRole("button", { name: "Approve", exact: true }),
    ).toHaveCount(0)
    await expect(
      teamCard.getByRole("button", { name: "Decline", exact: true }),
    ).toHaveCount(0)

    const enterWorkspaceButton = regularPage.getByRole("button", {
      name: "Enter workspace",
      exact: true,
    })
    await expect(enterWorkspaceButton).toBeEnabled()
    const [workspaceResponse] = await Promise.all([
      regularPage.waitForResponse(
        (response) =>
          response.request().method() === "GET" &&
          /^\/api\/projects\/[^/]+\/workspace$/.test(
            new URL(response.url()).pathname,
          ),
      ),
      enterWorkspaceButton.click(),
    ])
    expect(workspaceResponse.status()).toBe(200)
    expect(workspaceResponse.status()).toBeLessThan(500)
    const workspacePayload = (await workspaceResponse.json()) as {
      success: boolean
      data?: { team?: { name?: string } }
    }
    expect(workspacePayload.success).toBe(true)
    expect(workspacePayload.data?.team?.name).toBe(TEAM_NAME)
    await expect(
      regularPage.getByRole("heading", { name: TEAM_NAME, level: 3 }),
    ).toBeVisible()
    await expect(
      regularPage.getByRole("heading", { name: "Project stages", level: 4 }),
    ).toBeVisible()

    const applicantPage = await applicantContext.newPage()
    await signInAsStudent(applicantPage, APPLICANT_EMAIL)
    const applicantProjectId = await findProjectId(applicantContext)
    await expectApplicantStillPending(applicantContext, applicantProjectId)
  } finally {
    await regularContext.close()
    await applicantContext.close()
  }
})

test("regular team member cannot call the approval endpoint directly", async ({
  browser,
}) => {
  const baseURL = test.info().project.use.baseURL ?? "http://localhost:3000"
  const regularContext = await browser.newContext({ baseURL })
  const applicantContext = await browser.newContext({ baseURL })

  try {
    const regularPage = await regularContext.newPage()
    await signInAsStudent(regularPage, REGULAR_MEMBER_EMAIL)

    const applicantPage = await applicantContext.newPage()
    const applicant = await signInAsStudent(applicantPage, APPLICANT_EMAIL)

    const regularProjectId = await findProjectId(regularContext)
    const applicantProjectId = await findProjectId(applicantContext)
    expect(applicantProjectId).toBe(regularProjectId)

    await expectApplicantStillPending(applicantContext, applicantProjectId)
    const regularTeams = await readTeams(regularContext, regularProjectId)
    const team = getTeam(regularTeams, TEAM_NAME)
    expect(regularTeams.data.joinedAsLeader).toBe(false)

    const applicationsBefore = await readGroupApplications(
      regularProjectId,
      team.id,
      applicant.id,
    )
    expect(applicationsBefore).toHaveLength(1)
    expect(applicationsBefore[0].status).toBe("PENDING")

    // ProjectIntro.handleApproveApplicant calls approveTeamApplication, whose
    // concrete Route Handler is this POST path.
    const approvalPath =
      `/api/projects/${regularProjectId}/teams/${team.id}` +
      `/applications/${applicant.id}/approve`
    const approvalResponse = await regularContext.request.post(approvalPath)
    expect(new URL(approvalResponse.url()).pathname).toBe(approvalPath)
    expect(approvalResponse.status()).not.toBe(500)
    expect([401, 403, 404]).toContain(approvalResponse.status())

    const contentType = approvalResponse.headers()["content-type"] ?? ""
    let denialBody: string
    if (contentType.toLowerCase().includes("json")) {
      const denialPayload = (await approvalResponse.json()) as {
        success: boolean
        error?: { message?: string }
      }
      expect(denialPayload.success).toBe(false)
      expect(denialPayload.error?.message).toBeTruthy()
      denialBody = JSON.stringify(denialPayload)
    } else {
      denialBody = await approvalResponse.text()
      expect(denialBody.trim().length).toBeGreaterThan(0)
    }
    expect(denialBody).not.toMatch(/"success"\s*:\s*true/i)
    expect(denialBody).not.toMatch(/"approved"\s*:\s*true/i)
    expect(denialBody).not.toContain("Approved")

    // Verify through the applicant's own low-privilege view that the attempted
    // write neither created membership nor changed the Pending application.
    await expectApplicantStillPending(applicantContext, applicantProjectId)
    const applicationsAfter = await readGroupApplications(
      regularProjectId,
      team.id,
      applicant.id,
    )
    expect(applicationsAfter).toHaveLength(applicationsBefore.length)
    expect(applicationsAfter).toEqual(applicationsBefore)
    expect(applicationsAfter[0].status).toBe("PENDING")
  } finally {
    await regularContext.close()
    await applicantContext.close()
    await prisma.$disconnect()
  }
})
