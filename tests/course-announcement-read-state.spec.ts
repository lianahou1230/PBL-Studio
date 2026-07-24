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

const TEACHER_EMAIL = "teacher@example.com"
const TEACHER_PASSWORD = "teacher123"
const STUDENT_PASSWORD = "student123"
const STUDENT_EMAILS = [
  "student@example.com",
  "student001@example.com",
  "student002@example.com",
]
const COURSE_NAME = "Student Function Test Course"

type StudentSession = {
  email: string
  context: BrowserContext
  page: Page
  loggedIn: boolean
  announcementRead: boolean
}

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

function getNewAnnouncementCard(page: Page): Locator {
  return page
    .getByRole("main")
    .locator('[data-slot="card"]')
    .filter({
      has: page.getByText("New announcement", { exact: true }),
    })
}

async function publishCourseAnnouncement(
  page: Page,
  announcementTitle: string,
  announcementBody: string,
) {
  await signIn(
    page,
    "Instructor",
    TEACHER_EMAIL,
    TEACHER_PASSWORD,
  )

  await expect(
    page.getByRole("heading", { name: "My courses", level: 2 }),
  ).toBeVisible()

  const courseHeading = page.getByRole("heading", {
    name: COURSE_NAME,
    level: 3,
    exact: true,
  })
  await expect(courseHeading).toBeVisible()
  await courseHeading.click()

  await expect(
    page.getByRole("heading", { name: COURSE_NAME, level: 1 }),
  ).toBeVisible()

  const announcementCard = getNewAnnouncementCard(page)
  await expect(announcementCard).toBeVisible()
  await announcementCard
    .getByPlaceholder("Enter title, e.g. Design review next week")
    .fill(announcementTitle)
  await announcementCard
    .getByPlaceholder(
      "Lab hours, deadlines, safety requirements, or resource updates...",
    )
    .fill(announcementBody)

  const pinSwitch = announcementCard.getByRole("switch")
  await expect(pinSwitch).not.toBeChecked()

  const [publishResponse] = await Promise.all([
    page.waitForResponse(
      (response) =>
        response.request().method() === "POST" &&
        response.url().includes("/api/teacher/courses/") &&
        response.url().endsWith("/announcements"),
    ),
    announcementCard
      .getByRole("button", { name: "Publish", exact: true })
      .click(),
  ])

  expect(publishResponse.ok()).toBeTruthy()
  await expect(
    page.getByText("Announcement published", { exact: true }),
  ).toBeVisible()
  await expect(page.getByText(announcementTitle, { exact: true })).toBeVisible()
}

function isTodoResponse(response: {
  request: () => { method: () => string }
  url: () => string
}) {
  return (
    response.request().method() === "GET" &&
    response.url().endsWith("/api/me/todos")
  )
}

function getTodoCard(page: Page): Locator {
  return page.locator('[data-slot="card"]').filter({
    has: page.getByText("To-do", { exact: true }),
  })
}

function getAnnouncementTodoText(
  page: Page,
  announcementTitle: string,
): Locator {
  return getTodoCard(page).getByText(announcementTitle, { exact: true })
}

async function waitForStudentDashboard(page: Page) {
  await expect(
    page.getByRole("heading", { name: "My projects", level: 2 }),
  ).toBeVisible()

  const todoCard = getTodoCard(page)
  await expect(todoCard).toBeVisible()
  await expect(
    todoCard.getByText("Loading…", { exact: true }),
  ).toBeHidden()
}

async function loginStudentAndVerifyUnread(
  session: StudentSession,
  announcementTitle: string,
) {
  const todosResponsePromise = session.page.waitForResponse(isTodoResponse)
  await signIn(
    session.page,
    "Student",
    session.email,
    STUDENT_PASSWORD,
  )
  session.loggedIn = true

  const todosResponse = await todosResponsePromise
  expect(todosResponse.ok()).toBeTruthy()
  await waitForStudentDashboard(session.page)
  await expect(
    getAnnouncementTodoText(session.page, announcementTitle),
  ).toBeVisible({ timeout: 15_000 })
}

async function verifyAnnouncementDetails(
  page: Page,
  announcementTitle: string,
  announcementBody: string,
) {
  await expect(
    page.getByRole("heading", { name: COURSE_NAME, level: 1 }),
  ).toBeVisible()

  await page
    .getByRole("button", { name: /^View all \(\d+\)$/ })
    .click()

  const announcementDialog = page.getByRole("dialog", {
    name: "Announcements",
    exact: true,
  })
  await expect(announcementDialog).toBeVisible()

  const announcementListTitle = announcementDialog.getByRole("heading", {
    name: announcementTitle,
    level: 4,
    exact: true,
  })
  await expect(announcementListTitle).toBeVisible()
  await announcementListTitle.click()

  await expect(
    announcementDialog.getByRole("heading", {
      name: announcementTitle,
      level: 2,
      exact: true,
    }),
  ).toBeVisible()
  await expect(
    announcementDialog.getByText(announcementBody, { exact: true }),
  ).toBeVisible()

  await announcementDialog
    .getByRole("button", { name: "Close", exact: true })
    .click()
  await expect(announcementDialog).toBeHidden()
}

async function returnToDashboardAndVerifyRead(
  page: Page,
  announcementTitle: string,
) {
  const todosResponsePromise = page.waitForResponse(isTodoResponse)
  await page
    .getByRole("button", { name: "Back to dashboard", exact: true })
    .click()

  const todosResponse = await todosResponsePromise
  expect(todosResponse.ok()).toBeTruthy()
  await waitForStudentDashboard(page)
  await expect(
    getAnnouncementTodoText(page, announcementTitle),
  ).toHaveCount(0)
}

async function readAnnouncementAndVerifyContent(
  session: StudentSession,
  announcementTitle: string,
  announcementBody: string,
) {
  const announcementText = getAnnouncementTodoText(
    session.page,
    announcementTitle,
  )
  await expect(announcementText).toBeVisible({ timeout: 15_000 })

  const courseAnnouncementsResponsePromise = session.page.waitForResponse(
    (response) =>
      response.request().method() === "GET" &&
      response.url().includes("/api/courses/") &&
      response.url().endsWith("/announcements"),
  )
  const [readResponse] = await Promise.all([
    session.page.waitForResponse(
      (response) =>
        response.request().method() === "POST" &&
        response.url().includes("/api/me/todos/") &&
        response.url().endsWith("/read"),
    ),
    announcementText.click(),
  ])

  expect(readResponse.ok()).toBeTruthy()
  session.announcementRead = true

  const courseAnnouncementsResponse =
    await courseAnnouncementsResponsePromise
  expect(courseAnnouncementsResponse.ok()).toBeTruthy()

  await verifyAnnouncementDetails(
    session.page,
    announcementTitle,
    announcementBody,
  )
  await returnToDashboardAndVerifyRead(session.page, announcementTitle)
}

async function refreshDashboardAndVerifyUnread(
  page: Page,
  announcementTitle: string,
) {
  const todosResponsePromise = page.waitForResponse(isTodoResponse)
  await page.reload()

  const todosResponse = await todosResponsePromise
  expect(todosResponse.ok()).toBeTruthy()
  await waitForStudentDashboard(page)
  await expect(
    getAnnouncementTodoText(page, announcementTitle),
  ).toBeVisible({ timeout: 15_000 })
}

async function refreshDashboardAndVerifyRead(
  page: Page,
  announcementTitle: string,
) {
  const todosResponsePromise = page.waitForResponse(isTodoResponse)
  await page.reload()

  const todosResponse = await todosResponsePromise
  expect(todosResponse.ok()).toBeTruthy()
  await waitForStudentDashboard(page)
  await expect(
    getAnnouncementTodoText(page, announcementTitle),
  ).toHaveCount(0)
}

async function ensureAnnouncementIsRead(
  session: StudentSession,
  announcementTitle: string,
) {
  if (!session.loggedIn || session.announcementRead) return

  try {
    const todosResponsePromise = session.page
      .waitForResponse(isTodoResponse, { timeout: 10_000 })
      .catch(() => null)
    await session.page.goto("/")
    await todosResponsePromise
    await waitForStudentDashboard(session.page)

    const announcementText = getAnnouncementTodoText(
      session.page,
      announcementTitle,
    )
    if (!(await announcementText.isVisible().catch(() => false))) {
      session.announcementRead = true
      return
    }

    const [readResponse] = await Promise.all([
      session.page.waitForResponse(
        (response) =>
          response.request().method() === "POST" &&
          response.url().includes("/api/me/todos/") &&
          response.url().endsWith("/read"),
      ),
      announcementText.click(),
    ])
    if (readResponse.ok()) session.announcementRead = true
  } catch {
    // Best-effort cleanup; the primary assertion error is reported below.
  }
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error)
}

test("course announcement read state is independent for each student", async ({
  browser,
}) => {
  test.setTimeout(180_000)

  const announcementTitle = `E2E Course Announcement Read Test ${Date.now()}`
  const announcementBody = `Full announcement content: ${announcementTitle}`
  const baseURL =
    test.info().project.use.baseURL ?? "http://localhost:3000"

  const teacherContext = await browser.newContext({ baseURL })
  try {
    const teacherPage = await teacherContext.newPage()
    await publishCourseAnnouncement(
      teacherPage,
      announcementTitle,
      announcementBody,
    )
  } finally {
    await teacherContext.close()
  }

  const sessions: StudentSession[] = []
  const failures: Array<{ account: string; step: string; error: unknown }> = []

  try {
    for (const email of STUDENT_EMAILS) {
      const context = await browser.newContext({ baseURL })
      const page = await context.newPage()
      sessions.push({
        email,
        context,
        page,
        loggedIn: false,
        announcementRead: false,
      })
    }

    for (const session of sessions) {
      try {
        await loginStudentAndVerifyUnread(session, announcementTitle)
      } catch (error) {
        failures.push({ account: session.email, step: "initial unread", error })
      }
    }

    const firstStudent = sessions.find(
      (session) => session.email === "student@example.com",
    )
    if (firstStudent?.loggedIn) {
      try {
        await readAnnouncementAndVerifyContent(
          firstStudent,
          announcementTitle,
          announcementBody,
        )
      } catch (error) {
        failures.push({ account: firstStudent.email, step: "read", error })
      }
    }

    for (const session of sessions.filter(
      (item) => item.email !== "student@example.com" && item.loggedIn,
    )) {
      try {
        await refreshDashboardAndVerifyUnread(
          session.page,
          announcementTitle,
        )
      } catch (error) {
        failures.push({
          account: session.email,
          step: "independent unread",
          error,
        })
      }
    }

    for (const session of sessions.filter(
      (item) => item.email !== "student@example.com" && item.loggedIn,
    )) {
      try {
        await readAnnouncementAndVerifyContent(
          session,
          announcementTitle,
          announcementBody,
        )
      } catch (error) {
        failures.push({ account: session.email, step: "read", error })
      }
    }

    for (const session of sessions.filter(
      (item) => item.loggedIn && item.announcementRead,
    )) {
      try {
        await refreshDashboardAndVerifyRead(
          session.page,
          announcementTitle,
        )
      } catch (error) {
        failures.push({
          account: session.email,
          step: "persisted read state",
          error,
        })
      }
    }
  } finally {
    for (const session of sessions) {
      await ensureAnnouncementIsRead(session, announcementTitle)
      await session.context.close()
    }
  }

  if (failures.length > 0) {
    throw new Error(
      failures
        .map(
          ({ account, step, error }) =>
            `${account} (${step}): ${errorMessage(error)}`,
        )
        .join("\n\n"),
    )
  }
})
