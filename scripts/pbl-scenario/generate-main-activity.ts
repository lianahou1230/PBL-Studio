import {
  GroupHealthStatus,
  NotificationType,
  PrismaClient,
  ProjectStatus,
  StageWorkStatus,
  type Prisma,
} from "@prisma/client"
import {
  PBL_MAIN_COURSE,
  PBL_MAIN_PROJECT,
  PBL_MAIN_SCENARIO_ID,
} from "./main-config"
import {
  PBL_MAIN_ACTIVITY_EXPECTED_COUNTS,
  PBL_MAIN_ACTIVITY_TEAMS,
  STAGE_FEEDBACK_NOTIFICATION,
  TEAM06_REMINDER,
} from "./main-activity-config"
import {
  ACTIVITY_EXPECTED_AGGREGATES_PATH,
  ACTIVITY_MANIFEST_PATH,
  ACTIVITY_PEER_EDGES_PATH,
  ACTIVITY_TEAM_SUMMARY_PATH,
  activityDriftReport,
  buildActivityBasePreflightChecks,
  buildActivityAttachments,
  buildActivityChecks,
  buildActivityManifest,
  buildExpectedAggregates,
  buildExpectedDiscussions,
  buildExpectedFeedback,
  buildExpectedPeerEdges,
  buildExpectedStageWorks,
  canonicalReferenceTime,
  collectActivityState,
  createMissingAttachmentFiles,
  hasActivityFootprint,
  inspectAttachmentFiles,
  loadActivityManifest,
  parseActivityArguments,
  rollbackAttachmentFiles,
  teamLastActivityAt,
  unexpectedAttachmentEntries,
  type ActivityManifest,
} from "./scenario-content"
import {
  failedChecks,
  loadManifest,
  toCsv,
  writeJson,
  writeText,
  type ScenarioManifest,
} from "./scenario-utils"

const prisma = new PrismaClient()

function requiredValue<T>(value: T | null | undefined, label: string): T {
  if (value === null || value === undefined) {
    throw new Error(`Missing required scenario value: ${label}`)
  }
  return value
}

function resolveReferenceTime(
  argument: string | null,
  manifest: ActivityManifest | null,
) {
  if (manifest) {
    const manifestReference = canonicalReferenceTime(manifest.referenceTime)
    if (argument) {
      const requested = canonicalReferenceTime(argument)
      if (requested !== manifestReference) {
        throw new Error(
          JSON.stringify(
            {
              scenarioId: PBL_MAIN_SCENARIO_ID,
              status: "drift",
              message:
                "The supplied reference time differs from the activity manifest. No writes were attempted.",
              expected: manifestReference,
              actual: requested,
            },
            null,
            2,
          ),
        )
      }
    }
    return manifestReference
  }
  if (!argument) {
    throw new Error(
      "The first dry-run and apply require --reference-time=<ISO UTC timestamp>",
    )
  }
  return canonicalReferenceTime(argument)
}

function printPlan(
  mode: "dry-run" | "apply",
  referenceTime: string,
  existingConsistent: boolean,
  attachmentInspection: Awaited<
    ReturnType<typeof inspectAttachmentFiles>
  >,
  unexpectedEntries: Awaited<
    ReturnType<typeof unexpectedAttachmentEntries>
  >,
) {
  const aggregates = buildExpectedAggregates(referenceTime)
  console.log(
    JSON.stringify(
      {
        scenarioId: PBL_MAIN_SCENARIO_ID,
        mode,
        referenceTime,
        plannedAction: existingConsistent
          ? "NO-OP: deterministic activity data already matches"
          : mode === "dry-run"
            ? "PLAN ONLY: no database, attachment, or result-file writes"
            : "CREATE: attachment preparation plus one Prisma interactive transaction",
        teams: aggregates.teamAggregates,
        global: aggregates.global,
        stageAggregates: aggregates.stageAggregates,
        attachmentInspection: {
          matching: attachmentInspection.filter(
            (item) => item.status === "matching",
          ).length,
          missing: attachmentInspection.filter(
            (item) => item.status === "missing",
          ).length,
          conflicts: attachmentInspection
            .filter((item) => item.status === "conflict")
            .map((item) => ({
              filename: item.descriptor.filename,
              reason: item.reason,
            })),
          unexpectedEntries,
        },
      },
      null,
      2,
    ),
  )
}

async function createActivityRows(
  tx: Prisma.TransactionClient,
  referenceTime: string,
  baseManifest: ScenarioManifest,
) {
  const initialState = await collectActivityState(tx)
  if (hasActivityFootprint(initialState)) {
    throw new Error(
      JSON.stringify(
        {
          scenarioId: PBL_MAIN_SCENARIO_ID,
          status: "drift",
          message:
            "Activity data appeared after preflight. The transaction was aborted.",
        },
        null,
        2,
      ),
    )
  }

  const baseChecks = await buildActivityBasePreflightChecks(
    tx,
    initialState,
    baseManifest,
  )
  const baseFailures = failedChecks(baseChecks)
  if (baseFailures.length > 0) {
    throw new Error(
      JSON.stringify(
        {
          scenarioId: PBL_MAIN_SCENARIO_ID,
          status: "base-conflict",
          message:
            "The 37-condition base scenario is no longer valid. The transaction was aborted.",
          conflicts: baseFailures,
        },
        null,
        2,
      ),
    )
  }

  const teacher = requiredValue(initialState.base.teacher, "scenario teacher")
  const project = requiredValue(initialState.base.project, "scenario project")
  const groupByName = new Map(
    project.groups.map((group) => [group.name, group]),
  )
  const stageByOrder = new Map(
    project.stages.map((stage) => [stage.order, stage]),
  )
  const userByEmail = new Map(
    project.groups.flatMap((group) =>
      group.memberships.map((membership) => [
        membership.user.email,
        membership.user,
      ] as const),
    ),
  )

  const expectedWorks = buildExpectedStageWorks(referenceTime)
  const attachmentByKey = new Map(
    buildActivityAttachments().map((attachment) => [
      `${attachment.teamNumber}|${attachment.stageOrder}`,
      attachment,
    ]),
  )
  const workIdByKey = new Map<string, string>()

  for (const expected of expectedWorks) {
    const group = requiredValue(
      groupByName.get(expected.teamName),
      expected.teamName,
    )
    const stage = requiredValue(
      stageByOrder.get(expected.stageOrder),
      `stage ${expected.stageOrder}`,
    )
    const uploadAuthor = expected.snapshots[0]
      ? requiredValue(
          userByEmail.get(expected.snapshots[0].authorEmail),
          expected.snapshots[0].authorEmail,
        )
      : null
    const attachment = attachmentByKey.get(
      `${expected.teamNumber}|${expected.stageOrder}`,
    )

    if (attachment) {
      await tx.upload.create({
        data: {
          userId: requiredValue(
            uploadAuthor,
            `${attachment.filename} owner`,
          ).id,
          storageKey: attachment.storageKey,
          originalName: attachment.filename,
          mimeType: attachment.mimeType,
          size: attachment.size,
          url: attachment.url,
          createdAt: new Date(expected.createdAt),
        },
      })
    }

    const work = await tx.stageWork.create({
      data: {
        projectId: project.id,
        groupId: group.id,
        stageId: stage.id,
        status:
          expected.status === "COMPLETED"
            ? StageWorkStatus.COMPLETED
            : StageWorkStatus.IN_PROGRESS,
        draftContent: expected.draftContent,
        publicContent: expected.publicContent,
        attachmentUrl: attachment?.url ?? null,
        attachmentName: attachment?.filename ?? null,
        isPublished: expected.isPublished,
        publishedAt: expected.publishedAt
          ? new Date(expected.publishedAt)
          : null,
        completedAt: expected.completedAt
          ? new Date(expected.completedAt)
          : null,
        lastDraftSavedAt: expected.lastDraftSavedAt
          ? new Date(expected.lastDraftSavedAt)
          : null,
        createdAt: new Date(expected.createdAt),
        updatedAt: new Date(expected.updatedAt),
      },
    })
    workIdByKey.set(
      `${expected.teamNumber}|${expected.stageOrder}`,
      work.id,
    )

    if (expected.snapshots.length > 0) {
      await tx.stageWorkSnapshot.createMany({
        data: expected.snapshots.map((snapshot) => ({
          stageWorkId: work.id,
          content: snapshot.content,
          createdById: requiredValue(
            userByEmail.get(snapshot.authorEmail),
            `${expected.teamName} stage ${expected.stageOrder} ${snapshot.action} snapshot author`,
          ).id,
          createdAt: new Date(snapshot.createdAt),
        })),
      })
    }
  }

  for (const expected of buildExpectedDiscussions(referenceTime)) {
    const group = requiredValue(
      groupByName.get(expected.teamName),
      expected.teamName,
    )
    const stage = requiredValue(
      stageByOrder.get(expected.stageOrder),
      `stage ${expected.stageOrder}`,
    )
    const author = requiredValue(
      userByEmail.get(expected.authorEmail),
      expected.authorEmail,
    )
    await tx.discussionPost.create({
      data: {
        projectId: project.id,
        groupId: group.id,
        stageId: stage.id,
        authorId: author.id,
        title: expected.title,
        content: expected.content,
        attachmentUrl: null,
        attachmentName: null,
        createdAt: new Date(expected.createdAt),
        updatedAt: new Date(expected.createdAt),
      },
    })
  }

  for (const expected of buildExpectedFeedback(referenceTime)) {
    const group = requiredValue(
      groupByName.get(expected.teamName),
      expected.teamName,
    )
    const stage =
      expected.stageOrder === null
        ? null
        : requiredValue(
            stageByOrder.get(expected.stageOrder),
            `stage ${expected.stageOrder}`,
          )
    const intervention = await tx.teacherIntervention.create({
      data: {
        projectId: project.id,
        groupId: group.id,
        stageId: stage?.id ?? null,
        teacherId: teacher.id,
        content: expected.content,
        linkUrl: null,
        attachmentUrl: null,
        attachmentName: null,
        createdAt: new Date(expected.createdAt),
      },
    })
    const createdAt = new Date(expected.createdAt)
    const leader =
      expected.kind === "team"
        ? requiredValue(
            group.memberships.find((membership) => membership.isLeader),
            `${expected.teamName} leader`,
          )
        : null
    await tx.notification.createMany({
      data: group.memberships.map((membership) => ({
        userId: membership.userId,
        type: NotificationType.TEACHER_INTERVENTION,
        title:
          expected.kind === "stage"
            ? STAGE_FEEDBACK_NOTIFICATION.title
            : TEAM06_REMINDER.title,
        message: expected.content,
        source: [
          PBL_MAIN_COURSE.name,
          PBL_MAIN_PROJECT.name,
          stage?.name,
        ]
          .filter(Boolean)
          .join(" - "),
        projectId: project.id,
        groupId: group.id,
        stageId: stage?.id ?? null,
        interventionId: intervention.id,
        readAt:
          expected.kind === "team" &&
          membership.userId === leader?.userId
            ? null
            : new Date(createdAt.getTime() + 60_000),
        createdAt,
      })),
    })
  }

  const expectedEdges = buildExpectedPeerEdges(referenceTime)
  for (const expected of expectedEdges) {
    const source = requiredValue(
      groupByName.get(expected.sourceTeamName),
      expected.sourceTeamName,
    )
    const author = requiredValue(
      userByEmail.get(expected.authorEmail),
      expected.authorEmail,
    )
    const targetWorkId = requiredValue(
      workIdByKey.get(
        `${expected.targetTeamNumber}|${expected.targetStageOrder}`,
      ),
      `peer target ${expected.targetTeamName}`,
    )
    await tx.stageWorkComment.create({
      data: {
        stageWorkId: targetWorkId,
        authorId: author.id,
        groupId: source.id,
        parentId: null,
        content: expected.content,
        attachmentUrl: null,
        attachmentName: null,
        createdAt: new Date(expected.createdAt),
        updatedAt: new Date(expected.createdAt),
      },
    })
    await tx.stageWorkLike.create({
      data: {
        stageWorkId: targetWorkId,
        userId: author.id,
        createdAt: new Date(expected.createdAt),
      },
    })
  }

  for (const team of PBL_MAIN_ACTIVITY_TEAMS) {
    const group = requiredValue(groupByName.get(team.name), team.name)
    const lastActivityAt = teamLastActivityAt(referenceTime, team)
    await tx.group.update({
      where: { id: group.id },
      data: {
        lastActivityAt,
        updatedAt: lastActivityAt,
        healthStatus:
          team.storedHealthStatus === "HEALTHY"
            ? GroupHealthStatus.HEALTHY
            : team.storedHealthStatus === "WATCH"
              ? GroupHealthStatus.WATCH
              : GroupHealthStatus.AT_RISK,
        projectCompletedAt: team.projectCompleted
          ? lastActivityAt
          : null,
      },
    })
  }

  await tx.project.update({
    where: { id: project.id },
    data: { status: ProjectStatus.IN_PROGRESS },
  })

  return collectActivityState(tx)
}

function buildTeamSummaryCsv(referenceTime: string) {
  const aggregates = buildExpectedAggregates(referenceTime)
  return toCsv(
    [
      "teamNumber",
      "teamName",
      "topic",
      "category",
      "completedStages",
      "publishedStageWorks",
      "draftStageWorks",
      "snapshots",
      "discussionPosts",
      "attachments",
      "peerReviewsSent",
      "peerReviewsReceived",
      "stageFeedback",
      "teamLevelFeedback",
      "lastActivityAt",
      "storedHealthStatus",
      "updateStatus",
      "collaborationHealthScore",
      "collaborationHealthLabel",
      "projectCompleted",
    ],
    aggregates.teamAggregates.map((team) => ({
      teamNumber: team.number,
      teamName: team.name,
      topic: team.topic,
      category: team.category,
      completedStages: team.completedStages,
      publishedStageWorks: team.publishedStageWorks,
      draftStageWorks: team.draftStageWorks,
      snapshots: team.snapshots,
      discussionPosts: team.discussionPosts,
      attachments: team.attachments,
      peerReviewsSent: team.peerReviewsSent,
      peerReviewsReceived: team.peerReviewsReceived,
      stageFeedback: team.stageFeedback,
      teamLevelFeedback: team.teamLevelFeedback,
      lastActivityAt: team.lastActivityAt,
      storedHealthStatus: team.storedHealthStatus,
      updateStatus: team.updateStatus,
      collaborationHealthScore: team.collaborationHealth.score,
      collaborationHealthLabel: team.collaborationHealth.label,
      projectCompleted: team.projectCompleted,
    })),
  )
}

function buildPeerEdgesCsv(
  manifest: ActivityManifest,
  referenceTime: string,
) {
  const expectedByNumber = new Map(
    buildExpectedPeerEdges(referenceTime).map((edge) => [
      edge.edgeNumber,
      edge,
    ]),
  )
  return toCsv(
    [
      "edgeNumber",
      "sourceTeam",
      "targetTeam",
      "targetStageOrder",
      "targetStageName",
      "authorEmail",
      "likeUserEmail",
      "commentId",
      "likeId",
      "createdAt",
    ],
    manifest.peerReviewEdges.map((edge) => {
      const expected = requiredValue(
        expectedByNumber.get(edge.edgeNumber),
        `edge ${edge.edgeNumber}`,
      )
      return {
        edgeNumber: edge.edgeNumber,
        sourceTeam: expected.sourceTeamName,
        targetTeam: expected.targetTeamName,
        targetStageOrder: expected.targetStageOrder,
        targetStageName: expected.targetStageName,
        authorEmail: edge.authorEmail,
        likeUserEmail: edge.likeUserEmail,
        commentId: edge.commentId,
        likeId: edge.likeId,
        createdAt: expected.createdAt,
      }
    }),
  )
}

async function writeActivityOutputs(
  manifest: ActivityManifest,
  referenceTime: string,
) {
  await writeJson(ACTIVITY_MANIFEST_PATH, manifest)
  await writeText(
    ACTIVITY_TEAM_SUMMARY_PATH,
    buildTeamSummaryCsv(referenceTime),
  )
  await writeText(
    ACTIVITY_PEER_EDGES_PATH,
    buildPeerEdgesCsv(manifest, referenceTime),
  )
  await writeJson(
    ACTIVITY_EXPECTED_AGGREGATES_PATH,
    buildExpectedAggregates(referenceTime),
  )
}

async function main() {
  const args = parseActivityArguments(process.argv.slice(2))
  const [baseManifest, activityManifest] = await Promise.all([
    loadManifest(),
    loadActivityManifest(),
  ])
  if (!baseManifest || baseManifest.scenarioId !== PBL_MAIN_SCENARIO_ID) {
    throw new Error(
      "The validated pbl-main-v1 base manifest is required before activity generation",
    )
  }

  const referenceTime = resolveReferenceTime(
    args.referenceTimeArgument,
    activityManifest,
  )
  const state = await collectActivityState(prisma)
  const activityExists = hasActivityFootprint(state)
  const attachmentInspection = await inspectAttachmentFiles()
  const unexpectedEntries = await unexpectedAttachmentEntries()
  const fileConflicts = attachmentInspection.filter(
    (item) => item.status === "conflict",
  )

  if (activityExists) {
    if (!activityManifest) {
      console.error(
        JSON.stringify(
          {
            scenarioId: PBL_MAIN_SCENARIO_ID,
            status: "drift",
            message:
              "Activity data exists without an activity manifest. No writes were attempted.",
          },
          null,
          2,
        ),
      )
      process.exitCode = 1
      return
    }
    const checks = await buildActivityChecks(
      prisma,
      state,
      referenceTime,
      activityManifest,
      baseManifest,
    )
    if (failedChecks(checks).length > 0) {
      console.error(
        JSON.stringify(activityDriftReport(checks), null, 2),
      )
      process.exitCode = 1
      return
    }

    printPlan(
      args.mode,
      referenceTime,
      true,
      attachmentInspection,
      unexpectedEntries,
    )
    if (args.mode === "dry-run") return

    const refreshedManifest = buildActivityManifest(
      state,
      referenceTime,
      "already-consistent",
      baseManifest,
    )
    await writeActivityOutputs(refreshedManifest, referenceTime)
    console.log("Activity data already consistent; database unchanged.")
    return
  }

  if (activityManifest) {
    throw new Error(
      JSON.stringify(
        {
          scenarioId: PBL_MAIN_SCENARIO_ID,
          status: "drift",
          message:
            "An activity manifest exists but the database has no complete activity dataset.",
        },
        null,
        2,
      ),
    )
  }

  const baseChecks = await buildActivityBasePreflightChecks(
    prisma,
    state,
    baseManifest,
  )
  if (failedChecks(baseChecks).length > 0) {
    console.error(
      JSON.stringify(
        {
          scenarioId: PBL_MAIN_SCENARIO_ID,
          status: "base-conflict",
          message:
            "The base scenario no longer satisfies its activity-free validation contract.",
          conflicts: failedChecks(baseChecks),
        },
        null,
        2,
      ),
    )
    process.exitCode = 1
    return
  }

  if (fileConflicts.length > 0 || unexpectedEntries.length > 0) {
    console.error(
      JSON.stringify(
        {
          scenarioId: PBL_MAIN_SCENARIO_ID,
          status: "attachment-conflict",
          message:
            "Existing attachment paths contain different content. No writes were attempted.",
          conflicts: fileConflicts.map((item) => ({
            filename: item.descriptor.filename,
            reason: item.reason,
          })).concat(
            unexpectedEntries.map((entry) => ({
              filename: entry.name,
              reason: `Unexpected ${entry.kind} in the scenario attachment directory`,
            })),
          ),
        },
        null,
        2,
      ),
    )
    process.exitCode = 1
    return
  }

  printPlan(
    args.mode,
    referenceTime,
    false,
    attachmentInspection,
    unexpectedEntries,
  )
  if (args.mode === "dry-run") return

  const createdFiles = await createMissingAttachmentFiles(attachmentInspection)
  let manifest: ActivityManifest
  try {
    manifest = await prisma.$transaction(
      async (tx) => {
        const createdState = await createActivityRows(
          tx,
          referenceTime,
          baseManifest,
        )
        const provisionalManifest = buildActivityManifest(
          createdState,
          referenceTime,
          "created",
          baseManifest,
        )
        const checks = await buildActivityChecks(
          tx,
          createdState,
          referenceTime,
          provisionalManifest,
          baseManifest,
        )
        if (failedChecks(checks).length > 0) {
          throw new Error(
            JSON.stringify(activityDriftReport(checks), null, 2),
          )
        }
        return provisionalManifest
      },
      {
        maxWait: 5_000,
        timeout: 60_000,
      },
    )
  } catch (error) {
    await rollbackAttachmentFiles(createdFiles)
    throw error
  }

  await writeActivityOutputs(manifest, referenceTime)
  console.log(
    `Activity scenario created: ${PBL_MAIN_ACTIVITY_EXPECTED_COUNTS.totalStageWorks} stage works, ${PBL_MAIN_ACTIVITY_EXPECTED_COUNTS.discussionPosts} discussions, ${PBL_MAIN_ACTIVITY_EXPECTED_COUNTS.peerReviewComments} peer edges.`,
  )
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
