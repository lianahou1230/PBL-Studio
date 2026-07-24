import { resetFunctionTestData } from "./fixtures/function-test-data"
import {
  expect,
  test,
  type BrowserContext,
  type Locator,
  type Page,
} from "@playwright/test"
import { prisma } from "../lib/db"

test.beforeEach(async () => {
  await resetFunctionTestData()
})

const STUDENT_EMAIL = "student001@example.com"
const STUDENT_PASSWORD = "student123"
const COURSE_NAME = "Student Function Test Course"
const COURSE_INVITE_CODE = "COURSEDXEw7T"
const PROJECT_NAME = "Student Function Test Project"

type CourseSummary = {
  id: string
  name: string
  teacher: string
}

type CoursesPayload = {
  success: true
  data: { courses: CourseSummary[] }
}

type JoinCoursePayload = {
  success: boolean
  data?: { course?: { id: string; name: string } }
  error?: { message?: string }
}

async function signInAsStudent(page: Page) {
  await page.goto("/login")

  const studentRoleButton = page.getByRole("button", {
    name: "Student",
    exact: true,
  })
  await expect(studentRoleButton).toBeVisible()
  await studentRoleButton.click()

  const signInPanel = page.getByRole("tabpanel", { name: "Sign in" })
  await signInPanel.getByPlaceholder("Email address").fill(STUDENT_EMAIL)
  await signInPanel.getByPlaceholder("Password").fill(STUDENT_PASSWORD)

  const [loginResponse] = await Promise.all([
    page.waitForResponse(
      (response) =>
        response.request().method() === "POST" &&
        new URL(response.url()).pathname === "/api/auth/login",
    ),
    signInPanel
      .getByRole("button", { name: "Sign in", exact: true })
      .click(),
  ])

  expect(loginResponse.status()).toBe(200)
  await page.waitForURL((url) => url.pathname === "/")
  await expect(
    page.getByRole("heading", { name: "My courses", level: 2 }),
  ).toBeVisible()
}

function getCourseCard(page: Page): Locator {
  return page
    .locator('[data-slot="card"]')
    .filter({ has: page.getByText(COURSE_NAME, { exact: true }) })
    .filter({ has: page.getByText(/^Instructor:\s/) })
}

function getCourseList(page: Page): Locator {
  return page.locator("section").filter({
    has: page.getByRole("heading", { name: "My courses", level: 2 }),
  })
}

function getCourseCardInCourseList(page: Page): Locator {
  return getCourseList(page)
    .locator('[data-slot="card"]')
    .filter({ has: page.getByText(COURSE_NAME, { exact: true }) })
}

async function expectCourseLoadedOnceInCourseList(page: Page) {
  const courseList = getCourseList(page)
  await expect(courseList).toHaveCount(1)
  await expect(
    courseList.getByRole("heading", { name: "My courses", level: 2 }),
  ).toBeVisible()

  // The dashboard initially renders sample cards. Waiting for this real course
  // title proves that /api/me/courses has replaced the sample data before count().
  await expect(
    courseList.getByText(COURSE_NAME, { exact: true }),
  ).toHaveCount(1)
  const courseCard = getCourseCardInCourseList(page)
  await expect(courseCard).toHaveCount(1)
  return courseCard
}

async function readMyCourses(context: BrowserContext) {
  const response = await context.request.get("/api/me/courses")
  expect(response.status()).toBe(200)
  const payload = (await response.json()) as CoursesPayload
  expect(payload.success).toBe(true)
  return payload.data.courses
}

function sortedCourseIds(courses: CourseSummary[]) {
  return courses.map((course) => course.id).sort()
}

async function countCourseMemberships() {
  return prisma.courseMember.count({
    where: {
      user: { email: STUDENT_EMAIL },
      course: { name: COURSE_NAME },
    },
  })
}

function monitorPage(page: Page) {
  const serverFailures: string[] = []
  const pageErrors: string[] = []

  page.on("response", (response) => {
    if (response.status() >= 500) {
      serverFailures.push(`${response.status()} ${response.url()}`)
    }
  })
  page.on("pageerror", (error) => pageErrors.push(error.message))

  return { serverFailures, pageErrors }
}

async function expectNoCrashOrServerError(
  page: Page,
  monitor: ReturnType<typeof monitorPage>,
) {
  await expect(
    page.getByRole("heading", { name: "My courses", level: 2 }),
  ).toBeVisible()
  expect(monitor.serverFailures).toEqual([])
  expect(monitor.pageErrors).toEqual([])
}

test("invalid course invite code is rejected without changing enrollment", async ({
  browser,
}) => {
  const baseURL = test.info().project.use.baseURL ?? "http://localhost:3000"
  const context = await browser.newContext({ baseURL })

  try {
    const page = await context.newPage()
    const monitor = monitorPage(page)
    await signInAsStudent(page)

    const coursesBefore = await readMyCourses(context)
    const loadedCourseCard = await expectCourseLoadedOnceInCourseList(page)
    const courseCardsBefore = await loadedCourseCard.count()
    expect(courseCardsBefore).toBe(1)

    const invalidCode = `INVALID-CODE-${Date.now()}`
    await page
      .getByLabel("Course code (case-sensitive)", { exact: true })
      .fill(invalidCode)

    const [joinResponse] = await Promise.all([
      page.waitForResponse(
        (response) =>
          response.request().method() === "POST" &&
          new URL(response.url()).pathname === "/api/invites/join-course",
      ),
      page
        .getByRole("button", { name: "Join course", exact: true })
        .click(),
    ])

    expect(joinResponse.status()).toBe(404)
    expect(joinResponse.status()).toBeLessThan(500)
    const joinPayload = (await joinResponse.json()) as JoinCoursePayload
    expect(joinPayload.success).toBe(false)
    const failureMessage = joinPayload.error?.message
    expect(failureMessage).toBeTruthy()
    await expect(
      page.getByText(failureMessage as string, { exact: true }),
    ).toBeVisible()

    const coursesAfter = await readMyCourses(context)
    expect(sortedCourseIds(coursesAfter)).toEqual(sortedCourseIds(coursesBefore))
    await expect(getCourseCard(page)).toHaveCount(courseCardsBefore)
    await expectNoCrashOrServerError(page, monitor)

    await page.reload()
    await expect(getCourseCard(page)).toHaveCount(courseCardsBefore)
    const coursesAfterReload = await readMyCourses(context)
    expect(sortedCourseIds(coursesAfterReload)).toEqual(
      sortedCourseIds(coursesBefore),
    )
    await expectNoCrashOrServerError(page, monitor)
  } finally {
    await context.close()
  }
})

test("rejoining an enrolled course is idempotent and never duplicates membership", async ({
  browser,
}) => {
  const baseURL = test.info().project.use.baseURL ?? "http://localhost:3000"
  const context = await browser.newContext({ baseURL })
  let reloginContext: BrowserContext | null = null

  try {
    const page = await context.newPage()
    const monitor = monitorPage(page)
    await signInAsStudent(page)

    const coursesBefore = await readMyCourses(context)
    const matchingCoursesBefore = coursesBefore.filter(
      (course) => course.name === COURSE_NAME,
    )
    expect(matchingCoursesBefore).toHaveLength(1)
    expect(await countCourseMemberships()).toBe(1)

    await page
      .getByLabel("Course code (case-sensitive)", { exact: true })
      .fill(COURSE_INVITE_CODE)

    const [joinResponse] = await Promise.all([
      page.waitForResponse(
        (response) =>
          response.request().method() === "POST" &&
          new URL(response.url()).pathname === "/api/invites/join-course",
      ),
      page
        .getByRole("button", { name: "Join course", exact: true })
        .click(),
    ])

    // The real route uses an upsert, so its safe duplicate result is the same
    // existing course rather than a guessed error string.
    expect(joinResponse.status()).toBe(200)
    expect(joinResponse.status()).toBeLessThan(500)
    const joinPayload = (await joinResponse.json()) as JoinCoursePayload
    expect(joinPayload.success).toBe(true)
    expect(joinPayload.data?.course?.id).toBe(matchingCoursesBefore[0].id)
    expect(await countCourseMemberships()).toBe(1)

    await expect(
      page.getByRole("heading", { name: COURSE_NAME, level: 1 }),
    ).toBeVisible()

    const coursesAfterJoin = await readMyCourses(context)
    expect(
      coursesAfterJoin.filter((course) => course.name === COURSE_NAME),
    ).toHaveLength(1)
    expect(sortedCourseIds(coursesAfterJoin)).toEqual(
      sortedCourseIds(coursesBefore),
    )

    await page.reload()
    await expect(
      page.getByRole("heading", { name: "My courses", level: 2 }),
    ).toBeVisible()
    expect(await countCourseMemberships()).toBe(1)
    const coursesAfterReload = await readMyCourses(context)
    expect(sortedCourseIds(coursesAfterReload)).toEqual(
      sortedCourseIds(coursesBefore),
    )

    reloginContext = await browser.newContext({ baseURL })
    const reloginPage = await reloginContext.newPage()
    const reloginMonitor = monitorPage(reloginPage)
    await signInAsStudent(reloginPage)
    expect(await countCourseMemberships()).toBe(1)
    const coursesAfterRelogin = await readMyCourses(reloginContext)
    expect(
      coursesAfterRelogin.filter((course) => course.id === matchingCoursesBefore[0].id),
    ).toHaveLength(1)
    expect(sortedCourseIds(coursesAfterRelogin)).toEqual(
      sortedCourseIds(coursesBefore),
    )

    // Reuse the already-passing course visibility flow: wait for the real
    // course title, open it, then verify its real project content.
    const enrolledCourse = reloginPage.getByText(COURSE_NAME, { exact: true })
    await expect(enrolledCourse).toBeVisible()
    await enrolledCourse.click()
    await expect(
      reloginPage.getByRole("heading", { name: COURSE_NAME, level: 1 }),
    ).toBeVisible()
    await expect(
      reloginPage.getByRole("heading", { name: "Course projects", level: 2 }),
    ).toBeVisible()
    await expect(
      reloginPage.getByText(PROJECT_NAME, { exact: true }),
    ).toBeVisible()
    await expectNoCrashOrServerError(page, monitor)
    expect(reloginMonitor.serverFailures).toEqual([])
    expect(reloginMonitor.pageErrors).toEqual([])
  } finally {
    await context.close()
    await reloginContext?.close()
    await prisma.$disconnect()
  }
})
