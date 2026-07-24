import { resetFunctionTestData } from "./fixtures/function-test-data"
import { expect, test, type Locator, type Page } from "@playwright/test"

test.beforeEach(async () => {
  await resetFunctionTestData()
})

const STUDENT_EMAIL = "student@example.com"
const STUDENT_PASSWORD = "student123"
const PROJECT_NAME = "Student Function Test Project"
const TEAM_ONE_NAME = "Student Test Team 01"
const TEAM_TWO_NAME = "Student Test Team 02"
const TOP_LEVEL_COMMENT = "E2E Cross-group Comment Test"
const TEAM_ONE_REPLY = "E2E Team 01 Reply Test"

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

async function openProjectWorkspace(page: Page) {
  await expect(
    page.getByRole("heading", { name: "My projects", level: 2 }),
  ).toBeVisible()

  const projectCardTitle = page.getByText(PROJECT_NAME, { exact: true })
  await expect(projectCardTitle).toBeVisible()
  await projectCardTitle.click()

  await expect(
    page.getByRole("heading", { name: TEAM_ONE_NAME, level: 3 }),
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

function getTopLevelComment(page: Page): Locator {
  return page
    .getByRole("main")
    .getByText(TOP_LEVEL_COMMENT, { exact: true })
}

function getTopLevelCommentThread(page: Page): Locator {
  return getTopLevelComment(page).locator("xpath=parent::div")
}

function getPeerReviewCard(page: Page): Locator {
  return getTopLevelComment(page).locator(
    "xpath=ancestor::div[@data-slot='card']",
  )
}

async function verifyPeerReviewThread(page: Page) {
  const peerReviewCard = getPeerReviewCard(page)
  await expect(peerReviewCard).toBeVisible()

  const topLevelComment = getTopLevelComment(page)
  await expect(topLevelComment).toBeVisible()

  const topLevelCommentContainer = getTopLevelCommentThread(page)
  const topLevelCommentAuthor = topLevelComment.locator(
    "xpath=preceding-sibling::div",
  )
  await expect(
    topLevelCommentAuthor.getByText(TEAM_TWO_NAME, { exact: true }),
  ).toBeVisible()

  const reply = topLevelCommentContainer.getByText(TEAM_ONE_REPLY, {
    exact: true,
  })
  await expect(reply).toBeVisible()

  const replyContainer = reply.locator("xpath=parent::div")
  await expect(
    replyContainer.getByText(TEAM_ONE_NAME, { exact: true }),
  ).toBeVisible()
}

async function verifyTopLevelCommentEntryIsUnavailable(page: Page) {
  const peerReviewCard = getPeerReviewCard(page)

  await expect(
    peerReviewCard.getByRole("button", {
      name: "Leave comment",
      exact: true,
    }),
  ).toHaveCount(0)
  await expect(peerReviewCard.getByRole("textbox")).toHaveCount(0)
}

test("team member can see a persisted reply to cross-group peer review", async ({
  page,
}) => {
  await signInAsStudent(page)
  await openProjectWorkspace(page)
  await openProblemFraming(page)
  await verifyPeerReviewThread(page)

  await page.reload()

  await openProjectWorkspace(page)
  await openProblemFraming(page)
  await verifyPeerReviewThread(page)

  await page.getByRole("button", { name: /^Concept generation\b/ }).click()
  await expect(
    page.getByRole("heading", { name: "Concept generation", level: 1 }),
  ).toBeVisible()

  await openProblemFraming(page)
  await verifyPeerReviewThread(page)
  await verifyTopLevelCommentEntryIsUnavailable(page)
})
