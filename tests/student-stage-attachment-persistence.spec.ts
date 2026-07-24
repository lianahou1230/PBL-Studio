import { resetFunctionTestData } from "./fixtures/function-test-data"
import {
  expect,
  test,
  type Locator,
  type Page,
  type Response,
} from "@playwright/test"

test.beforeEach(async () => {
  await resetFunctionTestData()
})

const STUDENT_EMAIL = "student002@example.com"
const STUDENT_PASSWORD = "student123"
const PROJECT_NAME = "Student Function Test Project"
const TEAM_NAME = "Student Test Team 02"
const TARGET_STAGE = "Test & reflect"
const OTHER_STAGE = "Prototyping"
const DELIVERABLE_CONTENT = "E2E Stage Attachment Automated Persistence Test"
const ATTACHMENT_NAME = "e2e-stage-attachment.txt"
const ATTACHMENT_CONTENT = "SchoolAI automated stage attachment test"

function createAttachmentBuffer() {
  const buffer = Buffer.alloc(1024, " ")
  buffer.write(ATTACHMENT_CONTENT, "utf8")
  return buffer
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

function getProjectCard(page: Page): Locator {
  return page
    .locator('[data-slot="card"]')
    .filter({ has: page.getByText(PROJECT_NAME, { exact: true }) })
    .filter({
      has: page.getByText(`Team: ${TEAM_NAME}`, { exact: true }),
    })
}

async function openProjectWorkspace(page: Page) {
  await expect(
    page.getByRole("heading", { name: "My projects", level: 2 }),
  ).toBeVisible()

  const projectCard = getProjectCard(page)
  await expect(projectCard).toHaveCount(1)
  await projectCard.getByText(PROJECT_NAME, { exact: true }).click()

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

async function openStage(page: Page, stageName: string) {
  const stageButton = page.getByRole("button", {
    name: new RegExp(`^${escapeRegExp(stageName)}\\b`),
  })
  await expect(stageButton).toBeVisible()
  await stageButton.click()
  await expect(
    page.getByRole("heading", { name: stageName, level: 1 }),
  ).toBeVisible()
  await expect(
    page.getByText("Stage deliverable", { exact: true }),
  ).toBeVisible()
}

function getStageDeliverableCard(page: Page): Locator {
  return page
    .getByRole("main")
    .locator('[data-slot="card"]')
    .filter({
      has: page.getByText("Stage deliverable", { exact: true }),
    })
}

async function expectDeliverableAndAttachment(page: Page) {
  const deliverableCard = getStageDeliverableCard(page)
  await expect(deliverableCard).toHaveCount(1)

  const deliverableTextarea = deliverableCard.getByPlaceholder(
    /^Write your stage deliverable\./,
  )
  await expect(deliverableTextarea).toBeVisible()
  await expect
    .poll(async () => (await deliverableTextarea.inputValue()).trim())
    .toBe(DELIVERABLE_CONTENT)

  await expect(
    deliverableCard.getByText(ATTACHMENT_NAME, { exact: true }),
  ).toBeVisible()
}

function isUploadResponse(response: Response) {
  return (
    response.request().method() === "POST" &&
    new URL(response.url()).pathname === "/api/uploads"
  )
}

function isStageDraftSaveResponse(response: Response) {
  const request = response.request()
  const pathname = new URL(response.url()).pathname

  if (
    request.method() !== "PATCH" ||
    !/^\/api\/projects\/[^/]+\/stages\/[^/]+\/work$/.test(pathname)
  ) {
    return false
  }

  try {
    const body = request.postDataJSON() as {
      action?: unknown
      draftContent?: unknown
      recordDraftSave?: unknown
      attachmentName?: unknown
    }

    return (
      body.action === "save" &&
      body.recordDraftSave === true &&
      body.draftContent === DELIVERABLE_CONTENT &&
      body.attachmentName === ATTACHMENT_NAME
    )
  } catch {
    return false
  }
}

async function returnToDashboard(page: Page) {
  await page
    .getByRole("main")
    .getByRole("button", { name: "Back to dashboard", exact: true })
    .click()
  await expect(
    page.getByRole("heading", { name: "My projects", level: 2 }),
  ).toBeVisible()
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

test("stage attachment persists after reload, stage navigation, and re-login", async ({
  page,
}) => {
  await signInAsStudent(page)
  await openProjectWorkspace(page)
  await openStage(page, TARGET_STAGE)

  const deliverableCard = getStageDeliverableCard(page)
  await expect(deliverableCard).toHaveCount(1)
  await deliverableCard
    .getByPlaceholder(/^Write your stage deliverable\./)
    .fill(DELIVERABLE_CONTENT)

  const attachmentInput = deliverableCard.locator('input[type="file"]')
  await expect(attachmentInput).toHaveCount(1)

  const [uploadResponse] = await Promise.all([
    page.waitForResponse(isUploadResponse),
    attachmentInput.setInputFiles({
      name: ATTACHMENT_NAME,
      mimeType: "text/plain",
      buffer: createAttachmentBuffer(),
    }),
  ])

  expect(uploadResponse.ok()).toBeTruthy()
  await expect(
    deliverableCard.getByText(ATTACHMENT_NAME, { exact: true }),
  ).toBeVisible()

  const [saveResponse] = await Promise.all([
    page.waitForResponse(isStageDraftSaveResponse),
    deliverableCard
      .getByRole("button", { name: /^Save draft\b/ })
      .click(),
  ])

  expect(saveResponse.status()).toBeGreaterThanOrEqual(200)
  expect(saveResponse.status()).toBeLessThan(300)
  await expect(page.getByText("Saved", { exact: true })).toBeVisible()

  await page.reload()
  await openProjectWorkspace(page)
  await openStage(page, TARGET_STAGE)
  await expectDeliverableAndAttachment(page)

  await openStage(page, OTHER_STAGE)
  await openStage(page, TARGET_STAGE)
  await expectDeliverableAndAttachment(page)

  await returnToDashboard(page)
  await signOut(page)
  await signInAsStudent(page)
  await openProjectWorkspace(page)
  await openStage(page, TARGET_STAGE)
  await expectDeliverableAndAttachment(page)
})
