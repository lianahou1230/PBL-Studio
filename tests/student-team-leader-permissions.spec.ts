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

const COURSE_NAME = "Student Function Test Course"
const PROJECT_NAME = "Student Function Test Project"
const TEAM_NAME = "Student Test Team 01"
const REGULAR_MEMBER_EMAIL = "student001@example.com"
const TEAM_LEADER_EMAIL = "student@example.com"
const APPLICANT_EMAIL = "student003@example.com"
const APPLICANT_DISPLAY_NAME = "Test Student 003"
const STUDENT_PASSWORD = "student123"

type StudentSession = {
  context: BrowserContext
  page: Page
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
        response.url().endsWith("/api/auth/login"),
    ),
    signInPanel
      .getByRole("button", { name: "Sign in", exact: true })
      .click(),
  ])

  expect(loginResponse.ok()).toBeTruthy()
  await page.waitForURL((url) => url.pathname === "/")
  await expect(
    page.getByRole("heading", { name: "My projects", level: 2 }),
  ).toBeVisible()
}

async function openTeamDetails(page: Page) {
  await expect(
    page.getByRole("heading", { name: "My courses", level: 2 }),
  ).toBeVisible()

  const course = page.getByText(COURSE_NAME, { exact: true })
  await expect(course).toBeVisible()
  await course.click()

  await expect(
    page.getByRole("heading", { name: COURSE_NAME, level: 1 }),
  ).toBeVisible()
  await expect(
    page.getByRole("heading", { name: "Course projects", level: 2 }),
  ).toBeVisible()

  const project = page.getByText(PROJECT_NAME, { exact: true })
  await expect(project).toBeVisible()
  await project.click()

  await expect(
    page.getByRole("heading", { name: PROJECT_NAME, level: 1 }),
  ).toBeVisible()
  await expect(
    page.getByRole("heading", { name: TEAM_NAME, level: 4 }),
  ).toBeVisible()
}

async function verifyRegularMemberPermissions(page: Page) {
  const main = page.getByRole("main")

  await expect(
    main.getByText(APPLICANT_DISPLAY_NAME, { exact: true }),
  ).toHaveCount(0)
  await expect(
    main.getByText(APPLICANT_EMAIL, { exact: true }),
  ).toHaveCount(0)

  await expect(
    main.getByRole("button", { name: "Approve", exact: true }),
  ).toHaveCount(0)
  await expect(
    main.getByRole("button", { name: "Decline", exact: true }),
  ).toHaveCount(0)
}

async function verifyTeamLeaderPermissions(page: Page) {
  const main = page.getByRole("main")

  await expect(
    main.getByText(APPLICANT_DISPLAY_NAME, { exact: true }),
  ).toBeVisible()

  const approveButton = main.getByRole("button", {
    name: "Approve",
    exact: true,
  })
  const declineButton = main.getByRole("button", {
    name: "Decline",
    exact: true,
  })

  await expect(approveButton).toBeVisible()
  await expect(approveButton).toBeEnabled()
  await expect(declineButton).toBeVisible()
  await expect(declineButton).toBeEnabled()
}

async function enterWorkspaceAndVerifyTeamDiscussion(page: Page) {
  const enterWorkspaceButton = page.getByRole("button", {
    name: "Enter workspace",
    exact: true,
  })
  await expect(enterWorkspaceButton).toBeEnabled()
  await enterWorkspaceButton.click()

  await expect(
    page.getByRole("heading", { name: TEAM_NAME, level: 3 }),
  ).toBeVisible()
  await page.getByRole("button", { name: /^Problem framing\b/ }).click()
  await expect(
    page.getByRole("heading", { name: "Problem framing", level: 1 }),
  ).toBeVisible()

  const teamDiscussionCard = page
    .getByRole("main")
    .locator('[data-slot="card"]')
    .filter({
      has: page.getByText(/^Team discussion\s*\d+\s+posts$/),
    })

  await expect(teamDiscussionCard).toBeVisible()
}

async function returnToDashboard(page: Page) {
  await page
    .getByRole("main")
    .getByRole("button", { name: "Back to dashboard", exact: true })
    .click()
  await expect(
    page.getByRole("heading", { name: "My projects", level: 2 }),
  ).toBeVisible()
}

async function reloadAndReopenTeamDetails(page: Page) {
  await page.reload()
  await openTeamDetails(page)
}

test("team application approval controls are restricted to the Team 01 leader", async ({
  browser,
}) => {
  test.setTimeout(120_000)

  const baseURL =
    test.info().project.use.baseURL ?? "http://localhost:3000"
  const sessions: StudentSession[] = []

  try {
    const regularMemberContext = await browser.newContext({ baseURL })
    const regularMemberPage = await regularMemberContext.newPage()
    sessions.push({
      context: regularMemberContext,
      page: regularMemberPage,
    })

    await signInAsStudent(regularMemberPage, REGULAR_MEMBER_EMAIL)
    await openTeamDetails(regularMemberPage)
    await verifyRegularMemberPermissions(regularMemberPage)
    await enterWorkspaceAndVerifyTeamDiscussion(regularMemberPage)

    const teamLeaderContext = await browser.newContext({ baseURL })
    const teamLeaderPage = await teamLeaderContext.newPage()
    sessions.push({ context: teamLeaderContext, page: teamLeaderPage })

    await signInAsStudent(teamLeaderPage, TEAM_LEADER_EMAIL)
    await openTeamDetails(teamLeaderPage)
    await verifyTeamLeaderPermissions(teamLeaderPage)

    await reloadAndReopenTeamDetails(teamLeaderPage)
    await verifyTeamLeaderPermissions(teamLeaderPage)

    await returnToDashboard(regularMemberPage)
    await openTeamDetails(regularMemberPage)
    await reloadAndReopenTeamDetails(regularMemberPage)
    await verifyRegularMemberPermissions(regularMemberPage)

    await verifyTeamLeaderPermissions(teamLeaderPage)
  } finally {
    for (const session of sessions) {
      await session.context.close()
    }
  }
})
