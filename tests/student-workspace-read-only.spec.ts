import {
  expect,
  openStage,
  openWorkspace,
  readWorkspaceMarkers,
  signInAsWorkspaceStudent,
  test,
} from "./fixtures/workspace-fixture"

test("A: opening an untouched workspace does not create StageWork or bump the group", async ({
  page,
  workspaceFixture,
}) => {
  const before = await readWorkspaceMarkers(workspaceFixture)

  await signInAsWorkspaceStudent(page, workspaceFixture)
  await openWorkspace(page, workspaceFixture)
  await openStage(page, workspaceFixture.stages[0].name)

  const after = await readWorkspaceMarkers(workspaceFixture)
  expect(after.stageWorkCount).toBe(before.stageWorkCount)
  expect(after.snapshotCount).toBe(before.snapshotCount)
  expect(after.groupLastActivityAt).toBe(before.groupLastActivityAt)
})

test("B: an untouched stage is returned as null and displayed as not started", async ({
  page,
  workspaceFixture,
}) => {
  await signInAsWorkspaceStudent(page, workspaceFixture)

  const response = await page.request.get(
    `/api/projects/${workspaceFixture.projectId}/workspace`,
  )
  expect(response.status()).toBe(200)
  const payload = (await response.json()) as {
    success: boolean
    data: {
      stages: Array<{
        id: string
        work: null | { id: string; status: string }
      }>
    }
  }
  expect(payload.success).toBe(true)
  expect(
    payload.data.stages.find(
      (stage) => stage.id === workspaceFixture.stages[0].id,
    )?.work,
  ).toBeNull()

  await openWorkspace(page, workspaceFixture)
  const stageButton = page.getByRole("button", {
    name: new RegExp(`^${workspaceFixture.stages[0].name}\\b`),
  })
  await expect(stageButton).toContainText("Not started")
})

test("C: saving an unchanged empty stage creates no work, snapshot, or activity", async ({
  page,
  workspaceFixture,
}) => {
  await signInAsWorkspaceStudent(page, workspaceFixture)
  const before = await readWorkspaceMarkers(workspaceFixture)

  const response = await page.request.patch(
    `/api/projects/${workspaceFixture.projectId}/stages/${workspaceFixture.stages[0].id}/work`,
    {
      data: {
        action: "save",
        draftContent: "",
        attachmentUrl: null,
        attachmentName: null,
      },
    },
  )
  expect(response.status()).toBe(400)

  const after = await readWorkspaceMarkers(workspaceFixture)
  expect(after.stageWorkCount).toBe(before.stageWorkCount)
  expect(after.snapshotCount).toBe(before.snapshotCount)
  expect(after.groupLastActivityAt).toBe(before.groupLastActivityAt)
})

test("D: Save draft stays disabled until the untouched stage changes", async ({
  page,
  workspaceFixture,
}) => {
  await signInAsWorkspaceStudent(page, workspaceFixture)
  await openWorkspace(page, workspaceFixture)
  await openStage(page, workspaceFixture.stages[0].name)

  await expect(
    page.getByPlaceholder(/^Write your stage deliverable\./),
  ).toHaveValue("")
  await expect(
    page.getByRole("button", { name: /^Save draft\b/ }),
  ).toBeDisabled()

  const markers = await readWorkspaceMarkers(workspaceFixture)
  expect(markers.stageWorkCount).toBe(0)
  expect(markers.snapshotCount).toBe(0)
})
