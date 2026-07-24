import { resetFunctionTestData } from "./fixtures/function-test-data"
import { expect, test, type Page } from "@playwright/test"

test.beforeEach(async () => {
  await resetFunctionTestData()
})

const STUDENT_EMAIL = "student005@example.com"
const STUDENT_PASSWORD = "student123"
const PROJECT_NAME = "Project Completion Test Project"
const TEAM_NAME = "Project Completion Test Team"

const STAGES = [
  {
    name: "Problem framing",
    deliverable: "E2E Project Completion Test - Problem framing",
  },
  {
    name: "Concept generation",
    deliverable: "E2E Project Completion Test - Concept generation",
  },
  {
    name: "Feasibility review",
    deliverable: "E2E Project Completion Test - Feasibility review",
  },
  {
    name: "Prototyping",
    deliverable: "E2E Project Completion Test - Prototyping",
  },
  {
    name: "Test & reflect",
    deliverable: "E2E Project Completion Test - Test and reflect",
  },
] as const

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
        response.url().endsWith("/api/auth/login"),
    ),
    signInPanel
      .getByRole("button", { name: "Sign in", exact: true })
      .click(),
  ])

  expect(loginResponse.ok()).toBeTruthy()
  await page.waitForURL((url) => url.pathname === "/")
  await expect(
    page.getByRole("heading", { name: "My projects", level: 2 }),
  ).toBeVisible()
}

function getCompletedProjectCard(page: Page) {
  return page
    .locator('[data-slot="card"]')
    .filter({ has: page.getByText(PROJECT_NAME, { exact: true }) })
    .filter({ has: page.getByText(`Team: ${TEAM_NAME}`, { exact: true }) })
}

async function expectDashboardProjectCompleted(page: Page) {
  await expect(
    page.getByRole("heading", { name: "My projects", level: 2 }),
  ).toBeVisible()

  const projectCard = getCompletedProjectCard(page)
  await expect(projectCard).toHaveCount(1)
  await expect(
    projectCard.getByText(PROJECT_NAME, { exact: true }),
  ).toBeVisible()
  await expect(
    projectCard.getByText(`Team: ${TEAM_NAME}`, { exact: true }),
  ).toBeVisible()
  await expect(
    projectCard.getByText("Completed", { exact: true }),
  ).toBeVisible()
}

async function openProjectWorkspace(page: Page) {
  const projectCard = getCompletedProjectCard(page)
  await expect(projectCard).toHaveCount(1)
  await projectCard.click()

  await expect(
    page.getByRole("heading", { name: TEAM_NAME, level: 3 }),
  ).toBeVisible()
  await expect(
    page.getByRole("heading", { name: "Project stages", level: 4 }),
  ).toBeVisible()
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

function getStageButton(page: Page, stageName: string) {
  return page.getByRole("button", {
    name: new RegExp(`^${escapeRegExp(stageName)}\\b`),
  })
}

async function expectCompletedWorkspace(page: Page) {
  const stageNavigation = page.getByRole("complementary")
  await expect(
    stageNavigation.getByText("Completed", { exact: true }),
  ).toHaveCount(STAGES.length)

  for (const stage of STAGES) {
    const stageButton = getStageButton(page, stage.name)
    await expect(stageButton).toBeVisible()
    await expect(
      stageButton.getByText("Completed", { exact: true }),
    ).toBeVisible()
  }

  const projectCompletedButton = page.getByRole("button", {
    name: "Project completed",
    exact: true,
  })
  await expect(projectCompletedButton).toBeVisible()
  await expect(projectCompletedButton).toBeDisabled()
  await expect(
    page.getByRole("button", { name: "Complete project", exact: true }),
  ).toHaveCount(0)
}

async function expectStageDeliverables(page: Page) {
  for (const stage of STAGES) {
    await getStageButton(page, stage.name).click()
    await expect(
      page.getByRole("heading", { name: stage.name, level: 1 }),
    ).toBeVisible()
    await expect(
      page.getByText("Stage deliverable", { exact: true }),
    ).toBeVisible()
    const deliverableTextarea = page.getByPlaceholder(
      /^Write your stage deliverable\./,
    )
    const actualDeliverable = await deliverableTextarea.inputValue()
    expect(actualDeliverable.trim()).toBe(stage.deliverable)
  }
}

async function returnToDashboard(page: Page) {
  await page
    .getByRole("main")
    .getByRole("button", { name: "Back to dashboard", exact: true })
    .click()
  await expectDashboardProjectCompleted(page)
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

test("completed project and all stage deliverables persist after reload and re-login", async ({
  page,
}) => {
  await signInAsStudent(page)
  await expectDashboardProjectCompleted(page)
  await openProjectWorkspace(page)
  await expectCompletedWorkspace(page)
  await expectStageDeliverables(page)

  await page.reload()
  await expectDashboardProjectCompleted(page)
  await openProjectWorkspace(page)
  await expectCompletedWorkspace(page)

  await returnToDashboard(page)
  await signOut(page)
  await signInAsStudent(page)
  await expectDashboardProjectCompleted(page)
})
