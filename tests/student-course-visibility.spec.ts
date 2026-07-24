import { resetFunctionTestData } from "./fixtures/function-test-data"
import { expect, test } from "@playwright/test"

test.beforeEach(async () => {
  await resetFunctionTestData()
})

const COURSE_NAME = "Student Function Test Course"
const PROJECT_NAME = "Student Function Test Project"

test("student can open an enrolled course and see its project", async ({ page }) => {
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

  const enrolledCourse = page.getByText(COURSE_NAME, { exact: true })
  await expect(enrolledCourse).toBeVisible()
  await enrolledCourse.click()

  await expect(page.getByRole("heading", { name: COURSE_NAME, level: 1 })).toBeVisible()
  await expect(page.getByRole("heading", { name: "Course projects", level: 2 })).toBeVisible()
  await expect(page.getByText(PROJECT_NAME, { exact: true })).toBeVisible()
})
