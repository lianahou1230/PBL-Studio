import { resetFunctionTestData } from "./fixtures/function-test-data"
import {
  expect,
  test,
  type BrowserContext,
  type Page,
} from "@playwright/test"

test.beforeEach(async () => {
  await resetFunctionTestData()
})

const TEAM_02_LEADER = {
  email: "student002@example.com",
  password: "student123",
}

const PROJECT_NAME = "Student Function Test Project"
const TEAM_02_NAME = "Student Test Team 02"

const TEAM_02_RESTRICTED_CONTENT = [
  "E2E Instructor Feedback Attachment Test",
  "E2E Team Discussion Attachment Test",
  "E2E Near-Limit Attachment Test",
]

type ProjectsPayload = {
  success: true
  data: {
    projects: Array<{
      id: string
      name: string
      groupName: string | null
    }>
  }
}

async function signInAsStudent(
  context: BrowserContext,
  email: string,
  password: string,
): Promise<Page> {
  const page = await context.newPage()

  await page.goto("/login")
  const studentRoleButton = page.getByRole("button", {
    name: "Student",
    exact: true,
  })
  await expect(studentRoleButton).toBeVisible()
  await studentRoleButton.click()

  const signInPanel = page.getByRole("tabpanel", { name: "Sign in" })
  await signInPanel.getByPlaceholder("Email address").fill(email)
  await signInPanel.getByPlaceholder("Password").fill(password)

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

  return page
}

async function getTeam02WorkspacePath(context: BrowserContext): Promise<string> {
  const projectsResponse = await context.request.get("/api/me/projects")
  expect(projectsResponse.status()).toBe(200)
  expect(projectsResponse.headers()["content-type"] ?? "").toContain("json")

  const payload = (await projectsResponse.json()) as ProjectsPayload
  expect(payload.success).toBe(true)
  const team02Project = payload.data.projects.find(
    (project) =>
      project.name === PROJECT_NAME && project.groupName === TEAM_02_NAME,
  )
  expect(team02Project).toBeTruthy()

  const workspacePath = `/api/projects/${team02Project?.id}/workspace`
  expect(workspacePath).toMatch(/^\/api\/projects\/[^/]+\/workspace$/)
  return workspacePath
}

function expectNoRestrictedTeam02Content(body: string): void {
  for (const restrictedText of TEAM_02_RESTRICTED_CONTENT) {
    expect(body).not.toContain(restrictedText)
  }
}

test("unauthenticated user cannot access the real instructor dashboard route", async ({
  browser,
}) => {
  const baseURL = test.info().project.use.baseURL ?? "http://localhost:3000"
  const context = await browser.newContext({ baseURL })

  try {
    const page = await context.newPage()

    // This is the real protected endpoint used to populate the instructor dashboard.
    const response = await page.goto("/api/teacher/dashboard")

    expect(response).not.toBeNull()
    expect(response?.status()).not.toBe(500)
    expect([401, 403, 404]).toContain(response?.status())

    const body = await page.locator("body").innerText()
    expect(body).not.toMatch(
      /create course|course management|project monitor|send feedback/i,
    )
    await expect(page.getByRole("button", { name: /send feedback/i })).toHaveCount(0)
  } finally {
    await context.close()
  }
})

test("unauthenticated user cannot read the real Team 02 workspace API", async ({
  browser,
}) => {
  const baseURL = test.info().project.use.baseURL ?? "http://localhost:3000"
  const ownerContext = await browser.newContext({ baseURL })
  const unauthenticatedContext = await browser.newContext({ baseURL })

  try {
    await signInAsStudent(
      ownerContext,
      TEAM_02_LEADER.email,
      TEAM_02_LEADER.password,
    )
    const workspacePath = await getTeam02WorkspacePath(ownerContext)

    // This is the GET workspace route proven by the passing Team 02 isolation test;
    // the read-only owner project listing supplies the exact Team 02 project id.
    const unauthenticatedResponse = await unauthenticatedContext.request.get(
      workspacePath,
    )

    expect(unauthenticatedResponse.status()).not.toBe(500)
    expect([401, 403, 404]).toContain(unauthenticatedResponse.status())

    const body = await unauthenticatedResponse.text()
    expectNoRestrictedTeam02Content(body)
    expect(body).not.toContain(TEAM_02_NAME)
    expect(body).not.toMatch(/"success"\s*:\s*true/i)
  } finally {
    await Promise.all([ownerContext.close(), unauthenticatedContext.close()])
  }
})
