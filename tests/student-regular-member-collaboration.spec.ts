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

const PROJECT_NAME = "Student Function Test Project"
const TEAM_ONE_NAME = "Student Test Team 01"
const TEAM_TWO_NAME = "Student Test Team 02"
const STUDENT_PASSWORD = "student123"
const REGULAR_MEMBER_EMAIL = "student001@example.com"
const TEAM_ONE_LEADER_EMAIL = "student@example.com"
const TEAM_TWO_LEADER_EMAIL = "student002@example.com"
const REGULAR_MEMBER_DISCUSSION = "E2E Regular Member Collaboration Test"
const EXISTING_TEAM_DISCUSSION = "E2E Team Discussion Persistence Test"

type StudentSession = {
  context: BrowserContext
  page: Page
}

async function signInAsStudent(page: Page, email: string): Promise<string> {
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
        response.url().endsWith("/api/auth/login"),
    ),
    signInPanel
      .getByRole("button", { name: "Sign in", exact: true })
      .click(),
  ])

  expect(loginResponse.ok()).toBeTruthy()
  const loginPayload = (await loginResponse.json()) as {
    data?: { user?: { name?: unknown } }
  }
  const displayName = loginPayload.data?.user?.name
  if (typeof displayName !== "string" || !displayName.trim()) {
    throw new Error(`Login response did not include a display name for ${email}`)
  }

  await page.waitForURL((url) => url.pathname === "/")
  return displayName
}

async function openProjectWorkspace(page: Page, teamName: string) {
  await expect(
    page.getByRole("heading", { name: "My projects", level: 2 }),
  ).toBeVisible()
  await expect(
    page.getByText(`Team: ${teamName}`, { exact: true }),
  ).toBeVisible()

  const projectCardTitle = page.getByText(PROJECT_NAME, { exact: true })
  await expect(projectCardTitle).toBeVisible()
  await projectCardTitle.click()

  await expect(
    page.getByRole("heading", { name: teamName, level: 3 }),
  ).toBeVisible()
  await expect(
    page.getByRole("heading", { name: "Project stages", level: 4 }),
  ).toBeVisible()
}

async function openProblemFraming(page: Page) {
  await page.getByRole("button", { name: /^Problem framing\b/ }).click()
  await expect(
    page.getByRole("heading", { name: "Problem framing", level: 1 }),
  ).toBeVisible()
}

async function openConceptGeneration(page: Page) {
  await page.getByRole("button", { name: /^Concept generation\b/ }).click()
  await expect(
    page.getByRole("heading", { name: "Concept generation", level: 1 }),
  ).toBeVisible()
}

function getTeamDiscussionCard(page: Page): Locator {
  return page
    .getByRole("main")
    .locator('[data-slot="card"]')
    .filter({
      has: page.getByText(/^Team discussion\s*\d+\s+posts$/),
    })
}

async function verifyRegularMemberDiscussion(
  page: Page,
  regularMemberName: string,
) {
  const teamDiscussionCard = getTeamDiscussionCard(page)
  await expect(teamDiscussionCard).toBeVisible()
  await expect(
    teamDiscussionCard.getByText(REGULAR_MEMBER_DISCUSSION, { exact: true }),
  ).toBeVisible()
  await expect(
    teamDiscussionCard.getByText(regularMemberName, { exact: true }),
  ).toBeVisible()
}

async function verifyExistingTeamDiscussion(page: Page) {
  const teamDiscussionCard = getTeamDiscussionCard(page)
  await expect(teamDiscussionCard).toBeVisible()
  await expect(
    teamDiscussionCard.getByText(EXISTING_TEAM_DISCUSSION, { exact: true }),
  ).toBeVisible()
}

async function verifyRegularMemberView(
  page: Page,
  regularMemberName: string,
) {
  await openProjectWorkspace(page, TEAM_ONE_NAME)
  await openProblemFraming(page)
  await verifyRegularMemberDiscussion(page, regularMemberName)

  await page.reload()

  await openProjectWorkspace(page, TEAM_ONE_NAME)
  await openProblemFraming(page)
  await verifyRegularMemberDiscussion(page, regularMemberName)

  await openConceptGeneration(page)
  await openProblemFraming(page)
  await verifyRegularMemberDiscussion(page, regularMemberName)
}

async function verifyTeamLeaderView(
  page: Page,
  regularMemberName: string,
) {
  await openProjectWorkspace(page, TEAM_ONE_NAME)
  await openProblemFraming(page)
  await verifyRegularMemberDiscussion(page, regularMemberName)
  await verifyExistingTeamDiscussion(page)

  await page.reload()

  await openProjectWorkspace(page, TEAM_ONE_NAME)
  await openProblemFraming(page)
  await verifyRegularMemberDiscussion(page, regularMemberName)
  await verifyExistingTeamDiscussion(page)
}

async function verifyTeamTwoIsolation(page: Page) {
  await openProjectWorkspace(page, TEAM_TWO_NAME)
  await openProblemFraming(page)

  const teamDiscussionCard = getTeamDiscussionCard(page)
  await expect(teamDiscussionCard).toBeVisible()
  await expect(
    teamDiscussionCard.getByText(REGULAR_MEMBER_DISCUSSION, { exact: true }),
  ).toHaveCount(0)
}

test("regular member discussion persists for Team 01 and stays isolated from Team 02", async ({
  browser,
}) => {
  test.setTimeout(120_000)

  const baseURL =
    test.info().project.use.baseURL ?? "http://localhost:3000"
  const sessions: StudentSession[] = []

  try {
    for (let index = 0; index < 3; index += 1) {
      const context = await browser.newContext({ baseURL })
      const page = await context.newPage()
      sessions.push({ context, page })
    }

    const regularMemberName = await signInAsStudent(
      sessions[0].page,
      REGULAR_MEMBER_EMAIL,
    )
    await signInAsStudent(sessions[1].page, TEAM_ONE_LEADER_EMAIL)
    await signInAsStudent(sessions[2].page, TEAM_TWO_LEADER_EMAIL)

    await verifyRegularMemberView(sessions[0].page, regularMemberName)
    await verifyTeamLeaderView(sessions[1].page, regularMemberName)
    await verifyTeamTwoIsolation(sessions[2].page)
  } finally {
    for (const session of sessions) {
      await session.context.close()
    }
  }
})
