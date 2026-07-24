import { resetFunctionTestData } from "./fixtures/function-test-data"
import { expect, test } from "@playwright/test"

test.beforeEach(async () => {
  await resetFunctionTestData()
})

const COURSE_NAME = "Student Function Test Course"
const PROJECT_NAME = "Student Function Test Project"
const TEAM_NAME = "Student Test Team 01"

test("approved non-leader member can access the team workspace", async ({ page }) => {
  await page.goto("/login")

  const studentRoleButton = page.getByRole("button", { name: "Student", exact: true })
  await expect(studentRoleButton).toBeVisible()
  await studentRoleButton.click()

  const signInPanel = page.getByRole("tabpanel", { name: "Sign in" })
  await signInPanel.getByPlaceholder("Email address").fill("student001@example.com")
  await signInPanel.getByPlaceholder("Password").fill("student123")

  const [loginResponse] = await Promise.all([
    page.waitForResponse(
      (response) =>
        response.url().endsWith("/api/auth/login") && response.request().method() === "POST",
    ),
    signInPanel.getByRole("button", { name: "Sign in", exact: true }).click(),
  ])

  expect(loginResponse.status()).toBe(200)
  const loginPayload = (await loginResponse.json()) as {
    data: { user: { name: string } }
  }
  const studentName = loginPayload.data.user.name
  await page.waitForURL((url) => url.pathname === "/")

  await expect(page.getByRole("heading", { name: "My projects", level: 2 })).toBeVisible()
  await expect(page.getByText(`Team: ${TEAM_NAME}`, { exact: true })).toBeVisible()

  const dashboardProject = page.getByText(PROJECT_NAME, { exact: true })
  await expect(dashboardProject).toBeVisible()
  await dashboardProject.click()

  await expect(page.getByRole("heading", { name: TEAM_NAME, level: 3 })).toBeVisible()
  await expect(page.getByTitle(`${studentName} (Team lead)`)).toHaveCount(0)
  await expect(page.getByRole("button", { name: /^Problem framing\b/ })).toBeVisible()
  await expect(page.getByRole("button", { name: /^Concept generation\b/ })).toBeVisible()
  await expect(page.getByRole("button", { name: /^Feasibility review\b/ })).toBeVisible()
  await expect(page.getByRole("button", { name: /^Prototyping\b/ })).toBeVisible()
  await expect(page.getByRole("button", { name: /^Test & reflect\b/ })).toBeVisible()

  await page
    .getByRole("main")
    .getByRole("button", { name: "Back to dashboard", exact: true })
    .click()
  await expect(page.getByRole("heading", { name: "My courses", level: 2 })).toBeVisible()

  await page.getByText(COURSE_NAME, { exact: true }).click()
  await expect(page.getByRole("heading", { name: COURSE_NAME, level: 1 })).toBeVisible()
  await expect(page.getByRole("heading", { name: "Course projects", level: 2 })).toBeVisible()

  await page.getByText(PROJECT_NAME, { exact: true }).click()
  await expect(page.getByRole("heading", { name: PROJECT_NAME, level: 1 })).toBeVisible()

  const joinExistingTeamCard = page.locator('[data-slot="card"]').filter({
    has: page.getByText("Join an existing team", { exact: true }),
  })
  const teamCard = joinExistingTeamCard
    .locator('div:has(> [data-slot="progress"])')
    .filter({ has: page.getByRole("heading", { name: TEAM_NAME, level: 4 }) })
  await expect(teamCard).toHaveCount(1)
  await expect(teamCard.getByText(/^Members \d+\/5$/)).toBeVisible()
  await expect(teamCard.getByText("Joined", { exact: true })).toBeVisible()
  await expect(teamCard.getByText(/^Team lead: /)).toBeVisible()
  await expect(teamCard.getByText(`Team lead: ${studentName}`, { exact: true })).toHaveCount(0)
  await expect(teamCard.getByRole("button", { name: "Approve", exact: true })).toHaveCount(0)
  await expect(teamCard.getByRole("button", { name: "Decline", exact: true })).toHaveCount(0)

  const joinedTeamMessage = page.getByText(
    new RegExp(`You joined\\s+.*${TEAM_NAME}.*You can enter the workspace\\.`),
  )
  await expect(joinedTeamMessage).toBeVisible()
  await expect(page.getByRole("button", { name: "Leave team", exact: true })).toBeVisible()
  await expect(page.getByRole("button", { name: "Disband team", exact: true })).toHaveCount(0)

  const enterWorkspaceButton = page.getByRole("button", {
    name: "Enter workspace",
    exact: true,
  })
  await expect(enterWorkspaceButton).toBeEnabled()
  await enterWorkspaceButton.click()

  await expect(page.getByRole("heading", { name: TEAM_NAME, level: 3 })).toBeVisible()
  await expect(page.getByTitle(`${studentName} (Team lead)`)).toHaveCount(0)
  await expect(page.getByRole("heading", { name: "Project stages", level: 4 })).toBeVisible()
})
