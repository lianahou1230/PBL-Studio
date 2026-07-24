import { resetFunctionTestData } from "./fixtures/function-test-data"
import { expect, test, type Locator, type Page } from "@playwright/test"

test.beforeEach(async () => {
  await resetFunctionTestData()
})

const STUDENT_PASSWORD = "student123"
const STUDENT_EMAILS = ["student@example.com", "student001@example.com"]
const PROJECT_NAME = "Student Function Test Project"
const TEAM_NAME = "Student Test Team 01"
const STAGE_FEEDBACK = "E2E Problem Framing Stage Feedback Test"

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
        response.url().endsWith("/api/auth/login") &&
        response.request().method() === "POST",
    ),
    signInPanel
      .getByRole("button", { name: "Sign in", exact: true })
      .click(),
  ])

  expect(loginResponse.ok()).toBeTruthy()
  await page.waitForURL((url) => url.pathname === "/")
}

async function openProjectWorkspace(page: Page) {
  await expect(
    page.getByRole("heading", { name: "My projects", level: 2 }),
  ).toBeVisible()

  const projectCardTitle = page.getByText(PROJECT_NAME, { exact: true })
  await expect(projectCardTitle).toBeVisible()
  await projectCardTitle.click()

  await expect(
    page.getByRole("heading", { name: TEAM_NAME, level: 3 }),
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

function getInstructorFeedbackLog(page: Page): Locator {
  return page
    .getByRole("main")
    .locator('[data-slot="card"]')
    .filter({
      has: page.getByText(/^Instructor feedback\s*\d+$/),
    })
}

async function verifyStageFeedbackIsVisible(
  page: Page,
  verifyReadOnlyControls = false,
) {
  const feedbackLog = getInstructorFeedbackLog(page)
  await expect(feedbackLog).toBeVisible()

  const feedbackText = feedbackLog.getByText(STAGE_FEEDBACK, { exact: true })
  await expect(feedbackText).toBeVisible()

  const feedbackContainer = feedbackText.locator("xpath=parent::div")
  await expect(
    feedbackContainer.getByText("Instructor", { exact: true }),
  ).toBeVisible()

  if (verifyReadOnlyControls) {
    await expect(feedbackContainer.getByRole("button")).toHaveCount(0)
    await expect(feedbackContainer.getByRole("textbox")).toHaveCount(0)
    await expect(
      feedbackContainer.getByText(/^(Reply|Like|Edit)$/i),
    ).toHaveCount(0)
  }
}

async function verifyStageFeedbackIsAbsent(page: Page) {
  const feedbackLog = getInstructorFeedbackLog(page)
  await expect(feedbackLog).toBeVisible()
  await expect(
    feedbackLog.getByText(STAGE_FEEDBACK, { exact: true }),
  ).toHaveCount(0)
}

async function verifyFeedbackVisibilityForStudent(page: Page, email: string) {
  await signInAsStudent(page, email)
  await openProjectWorkspace(page)
  await openProblemFraming(page)
  await verifyStageFeedbackIsVisible(page)

  await page.reload()

  await openProjectWorkspace(page)
  await openProblemFraming(page)
  await verifyStageFeedbackIsVisible(page)

  await openConceptGeneration(page)
  await verifyStageFeedbackIsAbsent(page)

  await openProblemFraming(page)
  await verifyStageFeedbackIsVisible(page, true)
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error)
}

test("stage feedback is visible only in Problem framing for both team members", async ({
  browser,
}) => {
  test.setTimeout(120_000)

  const baseURL =
    test.info().project.use.baseURL ?? "http://localhost:3000"
  const failures: Array<{ account: string; error: unknown }> = []

  for (const studentEmail of STUDENT_EMAILS) {
    const studentContext = await browser.newContext({ baseURL })
    try {
      const studentPage = await studentContext.newPage()
      await verifyFeedbackVisibilityForStudent(studentPage, studentEmail)
    } catch (error) {
      failures.push({ account: studentEmail, error })
    } finally {
      await studentContext.close()
    }
  }

  if (failures.length > 0) {
    throw new Error(
      failures
        .map(({ account, error }) => `${account}: ${errorMessage(error)}`)
        .join("\n\n"),
    )
  }
})
