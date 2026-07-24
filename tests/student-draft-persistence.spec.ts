import { randomUUID } from "node:crypto"
import { prisma } from "../lib/db"
import {
  expect,
  openStage,
  openWorkspace,
  signInAsWorkspaceStudent,
  test,
} from "./fixtures/workspace-fixture"

test("a unique stage draft persists and resets the dirty baseline", async ({
  page,
  workspaceFixture,
}, testInfo) => {
  const uniqueDraft =
    `Workspace draft worker-${testInfo.workerIndex} ${randomUUID()}`

  await signInAsWorkspaceStudent(page, workspaceFixture)
  await openWorkspace(page, workspaceFixture)
  await openStage(page, workspaceFixture.stages[0].name)

  const draftTextarea = page.getByPlaceholder(
    /^Write your stage deliverable\./,
  )
  const saveButton = page.getByRole("button", { name: /^Save draft\b/ })
  await expect(draftTextarea).toHaveValue("")
  await expect(saveButton).toBeDisabled()

  await draftTextarea.fill(uniqueDraft)
  await expect(saveButton).toBeEnabled()
  const [saveResponse] = await Promise.all([
    page.waitForResponse(
      (candidate) =>
        candidate.request().method() === "PATCH" &&
        new URL(candidate.url()).pathname ===
          `/api/projects/${workspaceFixture.projectId}/stages/${workspaceFixture.stages[0].id}/work`,
    ),
    saveButton.click(),
  ])
  expect(saveResponse.status()).toBe(200)
  await expect(saveButton).toBeDisabled()

  await openStage(page, workspaceFixture.stages[1].name)
  await expect(draftTextarea).toHaveValue("")
  await openStage(page, workspaceFixture.stages[0].name)
  await expect(draftTextarea).toHaveValue(uniqueDraft)
  await expect(saveButton).toBeDisabled()

  const savedWork = await prisma.stageWork.findUnique({
    where: {
      groupId_stageId: {
        groupId: workspaceFixture.groupId,
        stageId: workspaceFixture.stages[0].id,
      },
    },
    select: { draftContent: true },
  })
  expect(savedWork?.draftContent).toBe(uniqueDraft)
})
