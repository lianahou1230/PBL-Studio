import { resetFunctionTestData } from "./fixtures/function-test-data"
import {
  expect,
  test,
  type BrowserContext,
  type Locator,
  type Page,
  type Response,
} from "@playwright/test"

test.beforeEach(async () => {
  await resetFunctionTestData()
})

const TEACHER_EMAIL = "teacher@example.com"
const TEACHER_PASSWORD = "teacher123"
const STUDENT_EMAIL = "student002@example.com"
const STUDENT_PASSWORD = "student123"
const PROJECT_NAME = "Student Function Test Project"
const TEAM_NAME = "Student Test Team 02"
const REMINDER_TITLE = "Instructor reminder"
const FEEDBACK_PREFIX = "E2E Team Feedback Attachment Lifecycle Test"
const ATTACHMENT_NAME = "e2e-team-feedback-attachment.txt"
const ATTACHMENT_CONTENT =
  "SchoolAI automated team-level feedback attachment test"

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
        response.request().method() === "POST" &&
        response.url().endsWith("/api/auth/login"),
    ),
    signInPanel
      .getByRole("button", { name: "Sign in", exact: true })
      .click(),
  ])

  expect(loginResponse.ok()).toBeTruthy()
  await page.waitForURL((url) => url.pathname === "/")
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

function isUploadResponse(response: Response) {
  return (
    response.request().method() === "POST" &&
    new URL(response.url()).pathname === "/api/uploads"
  )
}

function isFeedbackSendResponse(response: Response, feedbackContent: string) {
  const request = response.request()
  const pathname = new URL(response.url()).pathname

  if (
    request.method() !== "POST" ||
    !/^\/api\/teacher\/groups\/[^/]+\/interventions$/.test(pathname)
  ) {
    return false
  }

  try {
    const body = request.postDataJSON() as {
      content?: unknown
      kind?: unknown
      recipientUserIds?: unknown
      attachmentUrl?: unknown
      attachmentName?: unknown
    }

    return (
      body.content === feedbackContent &&
      body.kind === "reminder" &&
      body.recipientUserIds === undefined &&
      typeof body.attachmentUrl === "string" &&
      body.attachmentUrl.length > 0 &&
      body.attachmentName === ATTACHMENT_NAME
    )
  } catch {
    return false
  }
}

function isTodosResponse(response: Response) {
  return (
    response.request().method() === "GET" &&
    new URL(response.url()).pathname === "/api/me/todos"
  )
}

function isTodoReadResponse(response: Response) {
  return (
    response.request().method() === "POST" &&
    /^\/api\/me\/todos\/[^/]+\/read$/.test(
      new URL(response.url()).pathname,
    )
  )
}

async function sendTeamFeedback(page: Page, feedbackContent: string) {
  await signIn(page, "Instructor", TEACHER_EMAIL, TEACHER_PASSWORD)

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
      name: new RegExp(`${escapeRegExp(PROJECT_NAME)}.*Project monitor`),
      level: 1,
    }),
  ).toBeVisible()

  const teamRow = page.getByRole("row").filter({
    has: page.getByText(TEAM_NAME, { exact: true }),
  })
  await expect(teamRow).toHaveCount(1)
  await teamRow
    .getByRole("button", { name: "Send feedback", exact: true })
    .click()

  const feedbackDialog = page.getByRole("dialog", {
    name: new RegExp(`^Send feedback.*${escapeRegExp(TEAM_NAME)}$`),
  })
  await expect(feedbackDialog).toBeVisible()
  await feedbackDialog
    .getByLabel("Feedback message", { exact: true })
    .fill(feedbackContent)

  const attachmentInput = feedbackDialog.locator('input[type="file"]')
  await expect(attachmentInput).toHaveCount(1)

  const [uploadResponse] = await Promise.all([
    page.waitForResponse(isUploadResponse),
    attachmentInput.setInputFiles({
      name: ATTACHMENT_NAME,
      mimeType: "text/plain",
      buffer: Buffer.from(ATTACHMENT_CONTENT, "utf8"),
    }),
  ])

  expect(uploadResponse.status()).toBeGreaterThanOrEqual(200)
  expect(uploadResponse.status()).toBeLessThan(300)
  await expect(
    feedbackDialog.getByText(ATTACHMENT_NAME, { exact: true }),
  ).toBeVisible()
  await expect(
    page.getByText("Attachment uploaded", { exact: true }),
  ).toBeVisible()

  await expect(
    feedbackDialog.getByRole("radio", {
      name: "Send to all team members",
      exact: true,
    }),
  ).toBeChecked()

  const [sendResponse] = await Promise.all([
    page.waitForResponse((response) =>
      isFeedbackSendResponse(response, feedbackContent),
    ),
    feedbackDialog
      .getByRole("button", { name: "Send now", exact: true })
      .click(),
  ])

  expect(sendResponse.status()).toBeGreaterThanOrEqual(200)
  expect(sendResponse.status()).toBeLessThan(300)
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

function getReminderDialog(page: Page): Locator {
  return page.getByRole("dialog", {
    name: REMINDER_TITLE,
    exact: true,
  })
}

async function expectDashboard(page: Page) {
  await expect(
    page.getByRole("heading", { name: "My projects", level: 2 }),
  ).toBeVisible()
  await expect(
    page.getByRole("heading", { name: "Project stages", level: 4 }),
  ).toHaveCount(0)
}

async function expectTodoLoaded(page: Page) {
  const todoCard = getTodoCard(page)
  await expect(todoCard).toHaveCount(1)
  await expect(
    todoCard.getByText("Loading…", { exact: true }),
  ).toBeHidden()
}

async function expectAttachmentAccessible(
  context: BrowserContext,
  page: Page,
  attachmentLink: Locator,
) {
  const attachmentHref = await attachmentLink.getAttribute("href")
  if (!attachmentHref) {
    throw new Error("Instructor reminder attachment link has no href")
  }

  const attachmentUrl = new URL(attachmentHref, page.url()).toString()
  const attachmentResponse = await context.request.get(attachmentUrl)

  expect(attachmentResponse.status()).toBeGreaterThanOrEqual(200)
  expect(attachmentResponse.status()).toBeLessThan(300)
  expect(await attachmentResponse.text()).toContain(ATTACHMENT_CONTENT)
}

async function signOut(page: Page) {
  const [logoutResponse] = await Promise.all([
    page.waitForResponse(
      (response) =>
        response.request().method() === "POST" &&
        response.url().endsWith("/api/auth/logout"),
    ),
    page.getByRole("button", { name: "Sign out", exact: true }).click(),
  ])

  expect(logoutResponse.ok()).toBeTruthy()
  await page.waitForURL((url) => url.pathname === "/login")
}

async function acknowledgeReminderIfPresent(
  page: Page,
  feedbackContent: string,
) {
  const reminderDialog = getReminderDialog(page)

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
  context: BrowserContext,
  page: Page,
  feedbackContent: string,
) {
  let acknowledged = false

  try {
    const initialTodosResponsePromise = page.waitForResponse(isTodosResponse)
    await signIn(page, "Student", STUDENT_EMAIL, STUDENT_PASSWORD)
    const initialTodosResponse = await initialTodosResponsePromise

    expect(initialTodosResponse.ok()).toBeTruthy()
    await expectDashboard(page)
    await expectTodoLoaded(page)

    const dashboardUrl = page.url()
    const reminderText = getReminderText(page, feedbackContent)
    await expect(reminderText).toBeVisible({ timeout: 15_000 })

    const [readResponse] = await Promise.all([
      page.waitForResponse(isTodoReadResponse),
      reminderText.click(),
    ])

    expect(readResponse.ok()).toBeTruthy()
    await expect(page).toHaveURL(dashboardUrl)
    await expect(
      page.getByText("Project stages", { exact: true }),
    ).toHaveCount(0)

    const reminderDialog = getReminderDialog(page)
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

    const attachmentLink = reminderDialog.getByRole("link", {
      name: ATTACHMENT_NAME,
      exact: true,
    })
    await expect(attachmentLink).toHaveCount(1)
    await expect(attachmentLink).toBeVisible()
    await expect(attachmentLink).toBeEnabled()
    await expect(attachmentLink).toHaveAttribute("href", /\S+/)
    await expectAttachmentAccessible(context, page, attachmentLink)

    await reminderDialog
      .getByRole("button", { name: "Got it", exact: true })
      .click()
    acknowledged = true

    await expect(reminderDialog).toBeHidden()
    await expect(getReminderText(page, feedbackContent)).toHaveCount(0)
    await expect(page).toHaveURL(dashboardUrl)
    await expectDashboard(page)

    const refreshedTodosResponsePromise = page.waitForResponse(isTodosResponse)
    await page.reload()
    const refreshedTodosResponse = await refreshedTodosResponsePromise

    expect(refreshedTodosResponse.ok()).toBeTruthy()
    await expectDashboard(page)
    await expectTodoLoaded(page)
    await expect(getReminderText(page, feedbackContent)).toHaveCount(0)

    await signOut(page)

    const reloginTodosResponsePromise = page.waitForResponse(isTodosResponse)
    await signIn(page, "Student", STUDENT_EMAIL, STUDENT_PASSWORD)
    const reloginTodosResponse = await reloginTodosResponsePromise

    expect(reloginTodosResponse.ok()).toBeTruthy()
    await expectDashboard(page)
    await expectTodoLoaded(page)
    await expect(getReminderText(page, feedbackContent)).toHaveCount(0)
  } finally {
    if (!acknowledged) {
      await acknowledgeReminderIfPresent(page, feedbackContent)
    }
  }
}

test("team feedback attachment is delivered and stays read after acknowledgement", async ({
  browser,
}) => {
  test.setTimeout(120_000)

  const feedbackContent = `${FEEDBACK_PREFIX} ${Date.now()}`
  const baseURL = test.info().project.use.baseURL ?? "http://localhost:3000"
  const teacherContext = await browser.newContext({ baseURL })
  const studentContext = await browser.newContext({ baseURL })

  try {
    const teacherPage = await teacherContext.newPage()
    await sendTeamFeedback(teacherPage, feedbackContent)

    const studentPage = await studentContext.newPage()
    await verifyStudentReminderLifecycle(
      studentContext,
      studentPage,
      feedbackContent,
    )
  } finally {
    await teacherContext.close()
    await studentContext.close()
  }
})
