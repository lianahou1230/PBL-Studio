import { resetFunctionTestData } from "./fixtures/function-test-data"
import { expect, test } from "@playwright/test"

test.beforeEach(async () => {
  await resetFunctionTestData()
})

test("student can sign in and reach the student dashboard", async ({ page }) => {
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

  await expect(page).not.toHaveURL(/\/login(?:[/?#]|$)/)
  await expect(page.getByRole("heading", { name: "My courses", exact: true })).toBeVisible()
  await expect(page.getByRole("button", { name: "Sign out", exact: true })).toBeVisible()
})
