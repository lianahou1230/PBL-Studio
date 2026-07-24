import { resetFunctionTestData } from "./fixtures/function-test-data"
import { expect, test, type Page } from "@playwright/test"

test.beforeEach(async () => {
  await resetFunctionTestData()
})

const PROJECT_NAME = "Student Function Test Project"
const TEAM_NAME = "Student Test Team 01"
const STAGE_NAME = "Problem framing"
const PUBLISHED_CONTENT = "E2E Draft Persistence Test"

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

async function openProblemFraming(page: Page) {
  await page.getByRole("button", { name: /^Problem framing\b/ }).click()
  await expect(page.getByRole("heading", { name: STAGE_NAME, level: 1 })).toBeVisible()
}

async function openProjectShowcase(page: Page) {
  await page.getByRole("button", { name: "Go to project showcase", exact: true }).click()
  await expect(page.getByRole("heading", { name: "Project showcase", level: 1 })).toBeVisible()
}

async function expectPublishedDeliverable(page: Page) {
  await expect(page.getByText(TEAM_NAME, { exact: true })).toBeVisible()
  await expect(page.getByText(STAGE_NAME, { exact: true })).toBeVisible()
  await expect(page.getByText(new RegExp(PUBLISHED_CONTENT))).toBeVisible()
}

test("published stage deliverable remains visible in the project showcase", async ({ page }) => {
  await signInAsStudent(page)
  await openProjectWorkspace(page)
  await openProblemFraming(page)
  await expect(page.getByText("Published to showcase", { exact: true })).toBeVisible()

  await openProjectShowcase(page)
  await expectPublishedDeliverable(page)

  await page.reload()
  await openProjectWorkspace(page)
  await openProblemFraming(page)
  await openProjectShowcase(page)
  await expectPublishedDeliverable(page)

  await page.getByRole("button", { name: "Back to project workspace", exact: true }).click()
  await openProblemFraming(page)
  await expect(page.getByText("Published to showcase", { exact: true })).toBeVisible()
})
