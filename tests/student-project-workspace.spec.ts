import { resetFunctionTestData } from "./fixtures/function-test-data"
import { expect, test } from "@playwright/test"

test.beforeEach(async () => {
  await resetFunctionTestData()
})

const PROJECT_NAME = "Student Function Test Project"
const TEAM_NAME = "Student Test Team 01"

test("team lead can open the student project workspace and see every stage", async ({ page }) => {
  await page.goto("/login")

  const studentRoleButton = page.getByRole("button", { name: "Student", exact: true })
  await expect(studentRoleButton).toBeVisible()
  await studentRoleButton.click()

  const signInPanel = page.getByRole("tabpanel", { name: "Sign in" })
  await signInPanel.getByPlaceholder("Email address").fill("student@example.com")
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
  await page.waitForURL((url) => url.pathname === "/")

  await expect(page.getByRole("heading", { name: "My projects", level: 2 })).toBeVisible()
  await expect(page.getByText(`Team: ${TEAM_NAME}`, { exact: true })).toBeVisible()

  const projectCardTitle = page.getByText(PROJECT_NAME, { exact: true })
  await expect(projectCardTitle).toBeVisible()
  await projectCardTitle.click()

  await expect(page.getByRole("heading", { name: TEAM_NAME, level: 3 })).toBeVisible()
  await expect(page.getByTitle(`${loginPayload.data.user.name} (Team lead)`)).toBeVisible()
  await expect(page.getByRole("heading", { name: "Project stages", level: 4 })).toBeVisible()

  await expect(page.getByRole("button", { name: /^Problem framing\b/ })).toBeVisible()
  await expect(page.getByRole("button", { name: /^Concept generation\b/ })).toBeVisible()
  await expect(page.getByRole("button", { name: /^Feasibility review\b/ })).toBeVisible()
  await expect(page.getByRole("button", { name: /^Prototyping\b/ })).toBeVisible()
  await expect(page.getByRole("button", { name: /^Test & reflect\b/ })).toBeVisible()
})
