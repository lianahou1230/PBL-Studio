import { resetFunctionTestData } from "./fixtures/function-test-data"
import { expect, test, type Locator, type Page } from "@playwright/test";

test.beforeEach(async () => {
  await resetFunctionTestData()
})

const STUDENT_EMAIL = "student002@example.com";
const STUDENT_PASSWORD = "student123";
const PROJECT_NAME = "Student Function Test Project";
const VIEWER_TEAM_NAME = "Student Test Team 02";
const PUBLISHING_TEAM_NAME = "Student Test Team 01";
const STAGE_NAME = "Problem framing";
const DELIVERABLE_TITLE = "Problem framing deliverable";
const DELIVERABLE_CONTENT = "E2E Draft Persistence Test";
const COMMENT_CONTENT = "E2E Cross-group Comment Test";

async function loginAsStudent(page: Page) {
  await page.goto("/login");
  await page.getByRole("button", { name: "Student", exact: true }).click();

  const signInPanel = page.getByRole("tabpanel", { name: "Sign in" });
  await signInPanel
    .getByPlaceholder("Email address")
    .fill(STUDENT_EMAIL);
  await signInPanel.getByPlaceholder("Password").fill(STUDENT_PASSWORD);

  const loginResponsePromise = page.waitForResponse(
    (response) =>
      response.url().includes("/api/auth/login") &&
      response.request().method() === "POST",
  );
  await signInPanel
    .getByRole("button", { name: "Sign in", exact: true })
    .click();

  const loginResponse = await loginResponsePromise;
  expect(loginResponse.status()).toBe(200);
  await expect(page).toHaveURL((url) => url.pathname === "/");
}

async function openProjectShowcase(page: Page) {
  await expect(
    page.getByRole("heading", { name: "My projects", level: 2 }),
  ).toBeVisible();
  await expect(
    page.getByText(`Team: ${VIEWER_TEAM_NAME}`, { exact: true }),
  ).toBeVisible();

  await page.getByText(PROJECT_NAME, { exact: true }).click();

  await expect(
    page.getByRole("heading", { name: VIEWER_TEAM_NAME, level: 3 }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Project stages", level: 4 }),
  ).toBeVisible();

  await page
    .getByRole("button", { name: "Go to project showcase", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Project showcase", level: 1 }),
  ).toBeVisible();
}

function getPublishedDeliverableCard(page: Page): Locator {
  return page
    .getByRole("heading", { name: DELIVERABLE_TITLE, level: 3 })
    .locator("..")
    .locator("..")
    .filter({
      has: page.getByText(PUBLISHING_TEAM_NAME, { exact: true }),
    });
}

async function verifyPublishedDeliverableCard(page: Page): Promise<Locator> {
  const deliverableCard = getPublishedDeliverableCard(page);

  await expect(deliverableCard).toBeVisible();
  await expect(
    deliverableCard.getByText(PUBLISHING_TEAM_NAME, { exact: true }),
  ).toBeVisible();
  await expect(
    deliverableCard.getByText(STAGE_NAME, { exact: true }),
  ).toBeVisible();
  await expect(
    deliverableCard.getByText(new RegExp(DELIVERABLE_CONTENT)),
  ).toBeVisible();

  // The page does not expose an aria-pressed or another semantic liked state.
  // A non-zero count verifies that the existing like remains without clicking it.
  const likeCountButton = deliverableCard.getByRole("button", {
    name: /^\d+$/,
  });
  await expect(likeCountButton).toBeVisible();
  const likeCount = Number((await likeCountButton.textContent())?.trim());
  expect(likeCount).toBeGreaterThan(0);

  return deliverableCard;
}

async function verifyDeliverableDetails(page: Page) {
  await expect(
    page.getByRole("heading", { name: DELIVERABLE_TITLE, level: 1 }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: PUBLISHING_TEAM_NAME, level: 2 }),
  ).toBeVisible();
  await expect(page.getByText(new RegExp(DELIVERABLE_CONTENT))).toBeVisible();

  const comment = page.getByText(COMMENT_CONTENT, { exact: true });
  await expect(comment).toBeVisible();

  const commentContainer = comment.locator("..");
  await expect(
    commentContainer.getByText(VIEWER_TEAM_NAME, { exact: true }),
  ).toBeVisible();
}

test("student can view a liked cross-group deliverable and its comment", async ({
  page,
}) => {
  await loginAsStudent(page);
  await openProjectShowcase(page);

  const deliverableCard = await verifyPublishedDeliverableCard(page);
  await deliverableCard
    .getByRole("button", { name: "View details", exact: true })
    .click();
  await verifyDeliverableDetails(page);

  await page.reload();

  await openProjectShowcase(page);
  const refreshedDeliverableCard = await verifyPublishedDeliverableCard(page);
  await refreshedDeliverableCard
    .getByRole("button", { name: "View details", exact: true })
    .click();
  await verifyDeliverableDetails(page);
});
