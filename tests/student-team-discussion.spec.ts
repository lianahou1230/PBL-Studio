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

async function openProblemFraming(page: Page) {
  await page.getByRole("button", { name: /^Problem framing\b/ }).click()
  await expect(page.getByRole("heading", { name: "Problem framing", level: 1 })).toBeVisible()
  await expect(page.getByText(/Team discussion/)).toBeVisible()
}

test("team discussion post persists after reload and stage navigation", async ({ page }) => {
  const discussionContent = `E2E Team Discussion Test ${Date.now()}`

  await signInAsStudent(page)
  await openProjectWorkspace(page)
  await openProblemFraming(page)

  const discussionInput = page.getByPlaceholder(/^Share ideas or stage progress/)
  await discussionInput.fill(discussionContent)

  const [postResponse] = await Promise.all([
    page.waitForResponse(
      (response) =>
        response.request().method() === "POST" &&
        response.url().includes("/api/projects/") &&
        response.url().endsWith("/discussions"),
    ),
    page.getByRole("button", { name: "Post", exact: true }).click(),
  ])

  expect(postResponse.ok()).toBeTruthy()
  await expect(page.getByText(discussionContent, { exact: true })).toBeVisible()

  await page.reload()
  await openProjectWorkspace(page)
  await openProblemFraming(page)
  await expect(page.getByText(discussionContent, { exact: true })).toBeVisible()

  await page.getByRole("button", { name: /^Concept generation\b/ }).click()
  await expect(page.getByRole("heading", { name: "Concept generation", level: 1 })).toBeVisible()

  await openProblemFraming(page)
  await expect(page.getByText(discussionContent, { exact: true })).toBeVisible()
})
