import { resetFunctionTestData } from "./fixtures/function-test-data"
import { expect, test, type Locator, type Page } from "@playwright/test"

test.beforeEach(async () => {
  await resetFunctionTestData()
})

const TEACHER_EMAIL = "teacher@example.com"
const TEACHER_PASSWORD = "teacher123"
const STUDENT_PASSWORD = "student123"
const STUDENT_EMAILS = ["student@example.com", "student001@example.com"]
const PROJECT_NAME = "Student Function Test Project"
const TEAM_NAME = "Student Test Team 01"
const REMINDER_TITLE = "Instructor reminder"

async function signIn(
  page: Page,
  role: "Instructor" | "Student",
  email: string,
  password: string,
) {
  await page.goto("/login")

  const roleButton = page.getByRole("button", { name: role, exact: true })
  await expect(roleButton).toBeVisible()
  await roleButton.click()

  const signInPanel = page.getByRole("tabpanel", { name: "Sign in" })
  await signInPanel.getByPlaceholder("Email address").fill(email)
  await signInPanel.getByPlaceholder("Password").fill(password)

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

  expect(loginResponse.status()).toBe(200)
  await page.waitForURL((url) => url.pathname === "/")
}

async function sendTeamFeedback(page: Page, feedbackContent: string) {
  await signIn(
    page,
    "Instructor",
    TEACHER_EMAIL,
    TEACHER_PASSWORD,
  )

  await expect(
    page.getByRole("heading", { name: "Active projects", level: 2 }),
  ).toBeVisible()

  const projectHeading = page.getByRole("heading", {
    name: PROJECT_NAME,
    level: 3,
    exact: true,
  })
  await expect(projectHeading).toBeVisible()
  await projectHeading.click()

  await expect(
    page.getByRole("heading", {
      name: `${PROJECT_NAME} — Project monitor`,
      level: 1,
      exact: true,
    }),
  ).toBeVisible()

  const teamRow = page.getByRole("row").filter({
    has: page.getByText(TEAM_NAME, { exact: true }),
  })
  await expect(teamRow).toBeVisible()
  await teamRow
    .getByRole("button", { name: "Send feedback", exact: true })
    .click()

  const feedbackDialog = page.getByRole("dialog", {
    name: `Send feedback — ${TEAM_NAME}`,
    exact: true,
  })
  await expect(feedbackDialog).toBeVisible()
  await feedbackDialog
    .getByLabel("Feedback message", { exact: true })
    .fill(feedbackContent)

  await expect(
    feedbackDialog.getByRole("radio", {
      name: "Send to all team members",
      exact: true,
    }),
  ).toBeChecked()

  const [sendResponse] = await Promise.all([
    page.waitForResponse(
      (response) =>
        response.request().method() === "POST" &&
        response.url().includes("/api/teacher/groups/") &&
        response.url().endsWith("/interventions"),
    ),
    feedbackDialog
      .getByRole("button", { name: "Send now", exact: true })
      .click(),
  ])

  expect(sendResponse.ok()).toBeTruthy()
  await expect(feedbackDialog).toBeHidden()
  await expect(page.getByText("Feedback sent", { exact: true })).toBeVisible()
}

function getTodoCard(page: Page): Locator {
  return page.locator('[data-slot="card"]').filter({
    has: page.getByText("To-do", { exact: true }),
  })
}

function getReminderText(page: Page, feedbackContent: string): Locator {
  return getTodoCard(page).getByText(feedbackContent, { exact: true })
}

async function dismissReminderIfPresent(
  page: Page,
  feedbackContent: string,
) {
  const reminderDialog = page.getByRole("dialog", {
    name: REMINDER_TITLE,
    exact: true,
  })

  if (!(await reminderDialog.isVisible().catch(() => false))) {
    const reminderText = getReminderText(page, feedbackContent)
    if (await reminderText.isVisible().catch(() => false)) {
      await reminderText.click().catch(() => undefined)
    }
  }

  if (await reminderDialog.isVisible().catch(() => false)) {
    await reminderDialog
      .getByRole("button", { name: "Got it", exact: true })
      .click()
      .catch(() => undefined)
  }
}

async function verifyStudentReminderLifecycle(
  page: Page,
  email: string,
  feedbackContent: string,
) {
  let acknowledged = false

  try {
    const initialTodosResponsePromise = page.waitForResponse(
      (response) =>
        response.request().method() === "GET" &&
        response.url().endsWith("/api/me/todos"),
    )
    await signIn(page, "Student", email, STUDENT_PASSWORD)

    const initialTodosResponse = await initialTodosResponsePromise
    expect(initialTodosResponse.ok()).toBeTruthy()
    await expect(
      page.getByRole("heading", { name: "My projects", level: 2 }),
    ).toBeVisible()

    const dashboardUrl = page.url()
    const todoCard = getTodoCard(page)
    await expect(todoCard).toBeVisible()
    await expect(
      todoCard.getByText("Loading…", { exact: true }),
    ).toBeHidden()

    const reminderText = getReminderText(page, feedbackContent)
    await expect(reminderText).toBeVisible({ timeout: 15_000 })

    const [readResponse] = await Promise.all([
      page.waitForResponse(
        (response) =>
          response.request().method() === "POST" &&
          response.url().includes("/api/me/todos/") &&
          response.url().endsWith("/read"),
      ),
      reminderText.click(),
    ])

    expect(readResponse.ok()).toBeTruthy()
    await expect(page).toHaveURL(dashboardUrl)

    const reminderDialog = page.getByRole("dialog", {
      name: REMINDER_TITLE,
      exact: true,
    })
    await expect(reminderDialog).toBeVisible()
    await expect(
      reminderDialog.getByRole("heading", {
        name: REMINDER_TITLE,
        exact: true,
      }),
    ).toBeVisible()
    await expect(
      reminderDialog.getByText(feedbackContent, { exact: true }),
    ).toBeVisible()

    await reminderDialog
      .getByRole("button", { name: "Got it", exact: true })
      .click()
    acknowledged = true

    await expect(reminderDialog).toBeHidden()
    await expect(getReminderText(page, feedbackContent)).toHaveCount(0)
    await expect(page).toHaveURL(dashboardUrl)

    const refreshedTodosResponsePromise = page.waitForResponse(
      (response) =>
        response.request().method() === "GET" &&
        response.url().endsWith("/api/me/todos"),
    )
    await page.reload()

    const refreshedTodosResponse = await refreshedTodosResponsePromise
    expect(refreshedTodosResponse.ok()).toBeTruthy()

    await expect(
      page.getByRole("heading", { name: "My projects", level: 2 }),
    ).toBeVisible()
    const refreshedTodoCard = getTodoCard(page)
    await expect(refreshedTodoCard).toBeVisible()
    await expect(
      refreshedTodoCard.getByText("Loading…", { exact: true }),
    ).toBeHidden()
    await expect(getReminderText(page, feedbackContent)).toHaveCount(0)
    await expect(page).toHaveURL(dashboardUrl)
  } finally {
    if (!acknowledged) {
      await dismissReminderIfPresent(page, feedbackContent)
    }
  }
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error)
}

test("team feedback is delivered to every member and stays read", async ({
  browser,
}) => {
  test.setTimeout(120_000)

  const feedbackContent = `E2E Team Feedback Lifecycle Test ${Date.now()}`
  const baseURL =
    test.info().project.use.baseURL ?? "http://localhost:3000"

  const teacherContext = await browser.newContext({ baseURL })
  try {
    const teacherPage = await teacherContext.newPage()
    await sendTeamFeedback(teacherPage, feedbackContent)
  } finally {
    await teacherContext.close()
  }

  const failures: Array<{ account: string; error: unknown }> = []
  for (const studentEmail of STUDENT_EMAILS) {
    const studentContext = await browser.newContext({ baseURL })
    try {
      const studentPage = await studentContext.newPage()
      await verifyStudentReminderLifecycle(
        studentPage,
        studentEmail,
        feedbackContent,
      )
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
