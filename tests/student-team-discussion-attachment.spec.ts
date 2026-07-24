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

const PROJECT_NAME = "Student Function Test Project"
const TEAM_TWO_NAME = "Student Test Team 02"
const TEAM_ONE_NAME = "Student Test Team 01"
const TEAM_TWO_LEADER_EMAIL = "student002@example.com"
const TEAM_ONE_LEADER_EMAIL = "student@example.com"
const STUDENT_PASSWORD = "student123"
const TARGET_STAGE = "Prototyping"
const OTHER_STAGE = "Test & reflect"
const DISCUSSION_CONTENT = "E2E Team Discussion Attachment Test"
const ATTACHMENT_NAME = "e2e-team-discussion-attachment.txt"
const ATTACHMENT_CONTENT =
  "SchoolAI automated team discussion attachment test"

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

function getProjectCard(page: Page, teamName: string): Locator {
  return page
    .locator('[data-slot="card"]')
    .filter({ has: page.getByText(PROJECT_NAME, { exact: true }) })
    .filter({
      has: page.getByText(`Team: ${teamName}`, { exact: true }),
    })
}

async function openProjectWorkspace(page: Page, teamName: string) {
  await expect(
    page.getByRole("heading", { name: "My projects", level: 2 }),
  ).toBeVisible()

  const projectCard = getProjectCard(page, teamName)
  await expect(projectCard).toHaveCount(1)
  await projectCard.getByText(PROJECT_NAME, { exact: true }).click()

  await expect(
    page.getByRole("heading", { name: teamName, level: 3 }),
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
}

function getTeamDiscussionCard(page: Page): Locator {
  return page
    .getByRole("main")
    .locator('[data-slot="card"]')
    .filter({
      has: page.getByText(/^Team discussion\s*\d+\s+posts$/),
    })
}

function getDiscussionPost(page: Page, discussionCard: Locator): Locator {
  return discussionCard.locator("div.rounded-lg.border.p-4").filter({
    has: page.getByText(DISCUSSION_CONTENT, { exact: true }),
  })
}

async function expectTeamTwoDiscussionAttachment(page: Page) {
  const discussionCard = getTeamDiscussionCard(page)
  await expect(discussionCard).toHaveCount(1)

  const discussionPost = getDiscussionPost(page, discussionCard)
  await expect(discussionPost).toHaveCount(1)
  await expect(
    discussionPost.getByText(DISCUSSION_CONTENT, { exact: true }),
  ).toBeVisible()

  const attachmentLink = discussionPost.getByRole("link", {
    name: ATTACHMENT_NAME,
    exact: true,
  })
  await expect(attachmentLink).toHaveCount(1)
  await expect(attachmentLink).toBeVisible()
  await expect(attachmentLink).toBeEnabled()
  await expect(attachmentLink).toHaveAttribute("href", /\S+/)

  return attachmentLink
}

async function expectAttachmentAccessible(
  context: BrowserContext,
  page: Page,
  attachmentLink: Locator,
) {
  const attachmentHref = await attachmentLink.getAttribute("href")
  if (!attachmentHref) {
    throw new Error("Team discussion attachment link has no href")
  }

  const attachmentUrl = new URL(attachmentHref, page.url()).toString()
  const attachmentResponse = await context.request.get(attachmentUrl)

  expect(attachmentResponse.status()).toBeGreaterThanOrEqual(200)
  expect(attachmentResponse.status()).toBeLessThan(300)
  expect(await attachmentResponse.text()).toContain(ATTACHMENT_CONTENT)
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

async function expectTeamOneDiscussionIsolation(page: Page) {
  const discussionCard = getTeamDiscussionCard(page)
  await expect(discussionCard).toHaveCount(1)
  await expect(
    discussionCard.getByText(DISCUSSION_CONTENT, { exact: true }),
  ).toHaveCount(0)
  await expect(
    discussionCard.getByText(ATTACHMENT_NAME, { exact: true }),
  ).toHaveCount(0)
}

test("team discussion attachment persists for Team 02 and stays isolated from Team 01", async ({
  browser,
}) => {
  test.setTimeout(120_000)

  const baseURL = test.info().project.use.baseURL ?? "http://localhost:3000"
  const teamTwoContext = await browser.newContext({ baseURL })
  const teamOneContext = await browser.newContext({ baseURL })

  try {
    const teamTwoPage = await teamTwoContext.newPage()
    await signInAsStudent(teamTwoPage, TEAM_TWO_LEADER_EMAIL)
    await openProjectWorkspace(teamTwoPage, TEAM_TWO_NAME)
    await openStage(teamTwoPage, TARGET_STAGE)

    const attachmentLink =
      await expectTeamTwoDiscussionAttachment(teamTwoPage)
    await expectAttachmentAccessible(
      teamTwoContext,
      teamTwoPage,
      attachmentLink,
    )

    await teamTwoPage.reload()
    await openProjectWorkspace(teamTwoPage, TEAM_TWO_NAME)
    await openStage(teamTwoPage, TARGET_STAGE)
    await expectTeamTwoDiscussionAttachment(teamTwoPage)

    await openStage(teamTwoPage, OTHER_STAGE)
    await openStage(teamTwoPage, TARGET_STAGE)
    await expectTeamTwoDiscussionAttachment(teamTwoPage)

    await returnToDashboard(teamTwoPage)
    await signOut(teamTwoPage)
    await signInAsStudent(teamTwoPage, TEAM_TWO_LEADER_EMAIL)
    await openProjectWorkspace(teamTwoPage, TEAM_TWO_NAME)
    await openStage(teamTwoPage, TARGET_STAGE)
    await expectTeamTwoDiscussionAttachment(teamTwoPage)

    const teamOnePage = await teamOneContext.newPage()
    await signInAsStudent(teamOnePage, TEAM_ONE_LEADER_EMAIL)
    await openProjectWorkspace(teamOnePage, TEAM_ONE_NAME)
    await openStage(teamOnePage, TARGET_STAGE)
    await expectTeamOneDiscussionIsolation(teamOnePage)
  } finally {
    await teamTwoContext.close()
    await teamOneContext.close()
  }
})
