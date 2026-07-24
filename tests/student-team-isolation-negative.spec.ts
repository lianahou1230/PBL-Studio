import { resetFunctionTestData } from "./fixtures/function-test-data"
import {
  expect,
  test,
  type BrowserContext,
  type Locator,
  type Page,
} from "@playwright/test"

test.beforeEach(async () => {
  await resetFunctionTestData()
})

const TEAM_ONE_EMAIL = "student@example.com"
const TEAM_TWO_EMAIL = "student002@example.com"
const STUDENT_PASSWORD = "student123"
const PROJECT_NAME = "Student Function Test Project"
const TEAM_ONE_NAME = "Student Test Team 01"
const TEAM_TWO_NAME = "Student Test Team 02"
const RESTRICTED_TEAM_TWO_CONTENT = [
  "E2E Instructor Feedback Attachment Test",
  "E2E Team Discussion Attachment Test",
  "E2E Near-Limit Attachment Test",
] as const

type WorkspacePayload = {
  success: true
  data: {
    project: { id: string; name: string }
    team: { id: string; name: string }
    stages: Array<{ id: string; name: string }>
    discussions: unknown[]
    interventions: unknown[]
  }
}

type OpenedWorkspace = {
  pageRoute: string
  apiRoute: string
  rawBody: string
  payload: WorkspacePayload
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

function getProjectCard(page: Page, teamName: string): Locator {
  return page
    .locator('[data-slot="card"]')
    .filter({ has: page.getByText(PROJECT_NAME, { exact: true }) })
    .filter({ has: page.getByText(`Team: ${teamName}`, { exact: true }) })
}

async function openWorkspace(
  page: Page,
  teamName: string,
): Promise<OpenedWorkspace> {
  const projectCard = getProjectCard(page, teamName)
  await expect(projectCard).toHaveCount(1)

  const [workspaceResponse] = await Promise.all([
    page.waitForResponse(
      (response) =>
        response.request().method() === "GET" &&
        /^\/api\/projects\/[^/]+\/workspace$/.test(
          new URL(response.url()).pathname,
        ),
    ),
    projectCard.getByText(PROJECT_NAME, { exact: true }).click(),
  ])

  expect(workspaceResponse.status()).toBe(200)
  const rawBody = await workspaceResponse.text()
  const payload = JSON.parse(rawBody) as WorkspacePayload
  expect(payload.success).toBe(true)
  expect(payload.data.team.name).toBe(teamName)

  await expect(
    page.getByRole("heading", { name: teamName, level: 3 }),
  ).toBeVisible()
  await expect(
    page.getByRole("heading", { name: "Project stages", level: 4 }),
  ).toBeVisible()

  return {
    pageRoute: page.url(),
    apiRoute: workspaceResponse.url(),
    rawBody,
    payload,
  }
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

function expectRestrictedContentAbsent(rawBody: string) {
  for (const content of RESTRICTED_TEAM_TWO_CONTENT) {
    expect(rawBody).not.toContain(content)
  }
}

async function expectRestrictedContentAbsentFromPage(page: Page) {
  for (const content of RESTRICTED_TEAM_TWO_CONTENT) {
    await expect(page.getByText(content, { exact: true })).toHaveCount(0)
  }
}

test("Team 01 cannot replay Team 02's direct workspace page route", async ({
  browser,
}) => {
  const baseURL = test.info().project.use.baseURL ?? "http://localhost:3000"
  const teamTwoContext = await browser.newContext({ baseURL })
  const teamOneContext = await browser.newContext({ baseURL })

  try {
    const teamTwoPage = await teamTwoContext.newPage()
    const teamTwoFailures = monitorServerFailures(teamTwoPage)
    await signInAsStudent(teamTwoPage, TEAM_TWO_EMAIL)
    const teamTwoWorkspace = await openWorkspace(teamTwoPage, TEAM_TWO_NAME)

    // The real application exposes only / and /login as pages; workspace
    // selection is client state. Capture and replay the actual URL instead of
    // inventing a team-specific page path that the application does not have.
    const discoveredPageUrl = new URL(teamTwoWorkspace.pageRoute)
    expect(discoveredPageUrl.pathname).toBe("/")
    expect(discoveredPageUrl.search).toBe("")
    expect(discoveredPageUrl.hash).toBe("")

    const teamOnePage = await teamOneContext.newPage()
    const teamOneFailures = monitorServerFailures(teamOnePage)
    await signInAsStudent(teamOnePage, TEAM_ONE_EMAIL)

    const navigationResponse = await teamOnePage.goto(
      teamTwoWorkspace.pageRoute,
    )
    expect(navigationResponse).not.toBeNull()
    expect(navigationResponse?.status()).toBe(200)
    expect(navigationResponse?.status()).toBeLessThan(500)
    await expect(
      teamOnePage.getByRole("heading", { name: "My projects", level: 2 }),
    ).toBeVisible()
    await expect(getProjectCard(teamOnePage, TEAM_ONE_NAME)).toHaveCount(1)
    await expect(getProjectCard(teamOnePage, TEAM_TWO_NAME)).toHaveCount(0)
    await expectRestrictedContentAbsentFromPage(teamOnePage)

    const teamOneWorkspace = await openWorkspace(teamOnePage, TEAM_ONE_NAME)
    expect(new URL(teamOneWorkspace.apiRoute).pathname).toBe(
      new URL(teamTwoWorkspace.apiRoute).pathname,
    )
    expect(teamOneWorkspace.payload.data.team.name).toBe(TEAM_ONE_NAME)
    expect(teamOneWorkspace.payload.data.team.id).not.toBe(
      teamTwoWorkspace.payload.data.team.id,
    )
    expectRestrictedContentAbsent(teamOneWorkspace.rawBody)
    await expectRestrictedContentAbsentFromPage(teamOnePage)

    expect(teamTwoFailures).toEqual([])
    expect(teamOneFailures).toEqual([])
  } finally {
    await teamTwoContext.close()
    await teamOneContext.close()
  }
})

test("Team 01 cannot read Team 02 data from the real workspace API", async ({
  browser,
}) => {
  const baseURL = test.info().project.use.baseURL ?? "http://localhost:3000"
  const teamTwoContext = await browser.newContext({ baseURL })
  const teamOneContext = await browser.newContext({ baseURL })

  try {
    const teamTwoPage = await teamTwoContext.newPage()
    await signInAsStudent(teamTwoPage, TEAM_TWO_EMAIL)
    const teamTwoWorkspace = await openWorkspace(teamTwoPage, TEAM_TWO_NAME)

    // openWorkspace captured the GET actually issued by ProjectWorkspace.
    // Its response carries the authenticated group id and every stage id.
    const workspaceRoute = new URL(teamTwoWorkspace.apiRoute).pathname
    expect(workspaceRoute).toMatch(/^\/api\/projects\/[^/]+\/workspace$/)

    const ownerResponse = await teamTwoContext.request.get(workspaceRoute)
    expect(ownerResponse.status()).toBe(200)
    expect(ownerResponse.headers()["content-type"] ?? "").toContain("json")
    const ownerBody = await ownerResponse.text()
    const ownerPayload = JSON.parse(ownerBody) as WorkspacePayload
    expect(ownerPayload.success).toBe(true)
    expect(ownerPayload.data.team.name).toBe(TEAM_TWO_NAME)
    expect(ownerPayload.data.team.id).toBe(
      teamTwoWorkspace.payload.data.team.id,
    )
    expect(ownerPayload.data.stages.length).toBeGreaterThan(0)
    expect(
      ownerPayload.data.stages.every((stage) => Boolean(stage.id)),
    ).toBe(true)
    expect(ownerBody).toContain(TEAM_TWO_NAME)
    expect(
      RESTRICTED_TEAM_TWO_CONTENT.some((content) =>
        ownerBody.includes(content),
      ),
    ).toBe(true)

    const teamOnePage = await teamOneContext.newPage()
    await signInAsStudent(teamOnePage, TEAM_ONE_EMAIL)
    const isolatedResponse = await teamOneContext.request.get(workspaceRoute)
    expect(isolatedResponse.status()).not.toBe(500)
    const isolatedBody = await isolatedResponse.text()
    expectRestrictedContentAbsent(isolatedBody)

    if (isolatedResponse.status() === 200) {
      expect(isolatedResponse.headers()["content-type"] ?? "").toContain(
        "json",
      )
      const isolatedPayload = JSON.parse(isolatedBody) as WorkspacePayload
      expect(isolatedPayload.success).toBe(true)
      expect(isolatedPayload.data.team.name).toBe(TEAM_ONE_NAME)
      expect(isolatedPayload.data.team.id).not.toBe(
        ownerPayload.data.team.id,
      )
    } else {
      expect([401, 403, 404]).toContain(isolatedResponse.status())
    }
  } finally {
    await teamTwoContext.close()
    await teamOneContext.close()
  }
})
