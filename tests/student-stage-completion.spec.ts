import { resetFunctionTestData } from "./fixtures/function-test-data"
import { expect, test, type Page } from "@playwright/test"

test.beforeEach(async () => {
  await resetFunctionTestData()
})

const PROJECT_NAME = "Student Function Test Project"
const TEAM_NAME = "Student Test Team 01"

async function signInAsStudent(page: Page) {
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
  await page.waitForURL((url) => url.pathname === "/")
}

async function openProjectWorkspace(page: Page) {
  await expect(page.getByRole("heading", { name: "My projects", level: 2 })).toBeVisible()

  const projectCardTitle = page.getByText(PROJECT_NAME, { exact: true })
  await expect(projectCardTitle).toBeVisible()
  await projectCardTitle.click()

  await expect(page.getByRole("heading", { name: TEAM_NAME, level: 3 })).toBeVisible()
  await expect(page.getByRole("heading", { name: "Project stages", level: 4 })).toBeVisible()
}

function completedProblemFramingButton(page: Page) {
  return page.getByRole("button", { name: /^Problem framing\s+Completed\b/ })
}

test("completed stage remains complete while the project is still incomplete", async ({ page }) => {
  await signInAsStudent(page)
  await openProjectWorkspace(page)
  await expect(completedProblemFramingButton(page)).toBeVisible()

  await page.reload()
  await openProjectWorkspace(page)
  await expect(completedProblemFramingButton(page)).toBeVisible()

  await page.getByRole("button", { name: /^Concept generation\b/ }).click()
  await expect(page.getByRole("heading", { name: "Concept generation", level: 1 })).toBeVisible()
  await expect(page.getByRole("button", { name: "Complete project", exact: true })).toBeDisabled()

  await completedProblemFramingButton(page).click()
  await expect(page.getByRole("heading", { name: "Problem framing", level: 1 })).toBeVisible()
  await expect(page.getByText("Stage deliverable", { exact: true })).toBeVisible()
  await expect(page.getByPlaceholder(/^Write your stage deliverable\./)).not.toHaveValue("")
  await expect(page.getByText("Published to showcase", { exact: true })).toBeVisible()
})
