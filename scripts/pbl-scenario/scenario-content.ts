import { createHash } from "node:crypto"
import {
  mkdir,
  readdir,
  readFile,
  stat,
  unlink,
  writeFile,
} from "node:fs/promises"
import path from "node:path"
import type { Prisma } from "@prisma/client"
import {
  PBL_MAIN_COURSE,
  PBL_MAIN_PROJECT,
  PBL_MAIN_SCENARIO_ID,
  PBL_MAIN_STAGES,
  PBL_MAIN_TEAMS,
  type TeamTarget,
} from "./main-config"
import {
  PBL_MAIN_ACTIVITY_EXPECTED_COUNTS,
  PBL_MAIN_ACTIVITY_TEAMS,
  PBL_MAIN_ACTIVITY_UPLOAD_DIRECTORY,
  PBL_MAIN_ACTIVITY_UPLOAD_PREFIX,
  PBL_MAIN_ACTIVITY_VERSION,
  PBL_MAIN_PEER_REVIEW_EDGES,
  STAGE_FEEDBACK_NOTIFICATION,
  TEAM06_REMINDER,
  activityTeamByNumber,
  discussionAuthorMemberIndex,
  latestPublishedStageOrder,
  snapshotAuthorMemberIndex,
  stageByOrder,
  type PeerReviewEdgePlan,
  type TeamActivityPlan,
} from "./main-activity-config"
import {
  PROJECT_ROOT,
  buildBaseValidationChecks,
  collectScenarioState,
  failedChecks,
  type ScenarioManifest,
  type ValidationCheck,
} from "./scenario-utils"

export const ACTIVITY_MANIFEST_PATH = path.join(
  PROJECT_ROOT,
  "scenario-results",
  "pbl-main-activity-manifest.json",
)
export const ACTIVITY_TEAM_SUMMARY_PATH = path.join(
  PROJECT_ROOT,
  "scenario-results",
  "pbl-main-team-summary.csv",
)
export const ACTIVITY_PEER_EDGES_PATH = path.join(
  PROJECT_ROOT,
  "scenario-results",
  "pbl-main-peer-review-edges.csv",
)
export const ACTIVITY_EXPECTED_AGGREGATES_PATH = path.join(
  PROJECT_ROOT,
  "scenario-results",
  "pbl-main-expected-aggregates.json",
)
export const ACTIVITY_VALIDATION_JSON_PATH = path.join(
  PROJECT_ROOT,
  "scenario-results",
  "pbl-main-activity-validation.json",
)
export const ACTIVITY_VALIDATION_MARKDOWN_PATH = path.join(
  PROJECT_ROOT,
  "scenario-results",
  "pbl-main-activity-validation.md",
)
export const ACTIVITY_ATTACHMENT_DIRECTORY = path.join(
  PROJECT_ROOT,
  ...PBL_MAIN_ACTIVITY_UPLOAD_DIRECTORY.split("/"),
)

export type ActivityMode = "dry-run" | "apply"

export type ActivityArguments = {
  mode: ActivityMode
  referenceTimeArgument: string | null
}

export type ActivityCheck = ValidationCheck & {
  scope?: string
}

export type ActivityAttachment = {
  teamNumber: number
  teamName: string
  teamTopic: string
  stageOrder: number
  stageName: string
  purpose: string
  filename: string
  storageKey: string
  url: string
  mimeType: "text/plain"
  content: string
  size: number
  sha256: string
  diskPath: string
}

export type ExpectedStageWork = {
  teamNumber: number
  teamName: string
  stageOrder: number
  stageName: string
  status: "COMPLETED" | "IN_PROGRESS"
  draftContent: string
  publicContent: string | null
  isPublished: boolean
  publishedAt: string | null
  completedAt: string | null
  lastDraftSavedAt: string | null
  createdAt: string
  updatedAt: string
  snapshots: Array<{
    action: "save" | "publish" | "complete"
    content: string
    authorEmail: string
    createdAt: string
  }>
  attachment: ActivityAttachment | null
}

export type ExpectedDiscussion = {
  teamNumber: number
  teamName: string
  stageOrder: number
  stageName: string
  ordinal: number
  stageOrdinal: number
  authorEmail: string
  title: string
  content: string
  createdAt: string
}

export type ExpectedFeedback = {
  teamNumber: number
  teamName: string
  stageOrder: number | null
  stageName: string | null
  kind: "stage" | "team"
  content: string
  createdAt: string
}

export type ExpectedPeerEdge = PeerReviewEdgePlan & {
  sourceTeamName: string
  targetTeamName: string
  targetStageOrder: number
  targetStageName: string
  authorEmail: string
  likeUserEmail: string
  content: string
  createdAt: string
}

export type ActivityManifest = {
  scenarioId: string
  activityVersion: number
  referenceTime: string
  generatedAt: string
  databaseAction: "created" | "already-consistent"
  baseManifestScenarioId: string
  project: {
    id: string
    name: string
    status: string
  }
  teams: Array<{
    id: string
    number: number
    name: string
    topic: string
    target: TeamTarget
    configuredLastActivityAt: string
    resolvedActivityAt: string
    resolvedActivitySource:
      | "Group.lastActivityAt"
      | "Group.updatedAt"
      | `StageWork.updatedAt:${number}`
    expectedMonitorStatus: "normal" | "warning" | "danger"
    healthStatus: string
    projectCompletedAt: string | null
    discussionAuthors: string[]
    snapshotAuthors: string[]
    peerReviewAuthors: string[]
  }>
  stageWorks: Array<{
    id: string
    teamNumber: number
    stageOrder: number
    status: string
    isPublished: boolean
    snapshots: Array<{
      id: string
      action: "save" | "publish" | "complete"
      content: string
      createdById: string
      createdByEmail: string
      createdAt: string
    }>
  }>
  discussions: Array<{
    id: string
    teamNumber: number
    stageOrder: number
    authorEmail: string
  }>
  peerReviewEdges: Array<{
    edgeNumber: number
    commentId: string
    likeId: string
    sourceTeamNumber: number
    targetTeamNumber: number
    targetStageOrder: number
    authorEmail: string
    likeUserEmail: string
  }>
  feedback: Array<{
    id: string
    teamNumber: number
    stageOrder: number | null
    kind: "stage" | "team"
  }>
  notifications: Array<{
    id: string
    userEmail: string
    interventionId: string | null
    readAt: string | null
  }>
  attachments: Array<{
    uploadId: string
    teamNumber: number
    stageOrder: number
    storageKey: string
    originalName: string
    mimeType: string
    url: string
    size: number
    sha256: string
  }>
  expectedCounts: typeof PBL_MAIN_ACTIVITY_EXPECTED_COUNTS
  preservedExistingCourses: ScenarioManifest["preservedExistingCourses"]
}

export type ActivityState = Awaited<ReturnType<typeof collectActivityState>>

export function parseActivityArguments(args: string[]): ActivityArguments {
  let mode: ActivityMode | null = null
  let referenceTimeArgument: string | null = null

  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index]
    if (argument === "--dry-run" || argument === "--apply") {
      const nextMode = argument === "--apply" ? "apply" : "dry-run"
      if (mode && mode !== nextMode) {
        throw new Error("Choose exactly one mode: --dry-run or --apply")
      }
      mode = nextMode
      continue
    }
    if (argument.startsWith("--reference-time=")) {
      referenceTimeArgument = argument.slice("--reference-time=".length)
      continue
    }
    if (argument === "--reference-time") {
      referenceTimeArgument = args[index + 1] ?? null
      index += 1
      continue
    }
    throw new Error(`Unknown argument: ${argument}`)
  }

  if (!mode) {
    throw new Error("Choose exactly one mode: --dry-run or --apply")
  }

  return { mode, referenceTimeArgument }
}

export function canonicalReferenceTime(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)) {
    throw new Error(
      "--reference-time must be a canonical ISO UTC timestamp such as 2026-07-23T04:00:00.000Z",
    )
  }
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString() !== value) {
    throw new Error("--reference-time is not a valid canonical ISO UTC timestamp")
  }
  return value
}

export function subtractHours(referenceTime: string, hours: number) {
  return new Date(new Date(referenceTime).getTime() - hours * 3_600_000)
}

export function teamLastActivityAt(
  referenceTime: string,
  team: TeamActivityPlan,
) {
  return subtractHours(referenceTime, team.target.targetLastActiveHours)
}

export function teamEventAt(
  referenceTime: string,
  team: TeamActivityPlan,
  minutesBeforeLastActivity: number,
) {
  return new Date(
    teamLastActivityAt(referenceTime, team).getTime() -
      minutesBeforeLastActivity * 60_000,
  )
}

export function stageWorkContent(
  team: TeamActivityPlan,
  stageOrder: number,
  draft: boolean,
) {
  const stage = stageByOrder(stageOrder)
  const state = draft ? "working draft" : "validated deliverable"
  return [
    `${team.name} — ${stage.name}`,
    `Topic: ${team.topic}.`,
    `This ${state} records the team's stage ${stage.order} reasoning, evidence, and decisions for the Sustainable Smart Campus Challenge.`,
    draft
      ? `The team is still comparing alternatives and has not released this ${stage.name} work to the showcase.`
      : `The team has reviewed the evidence and published this ${stage.name} result for peer learning.`,
  ].join("\n")
}

export function discussionTitle(
  team: TeamActivityPlan,
  stageOrder: number,
  stageOrdinal: number,
) {
  return `${team.name} ${stageByOrder(stageOrder).name} discussion ${stageOrdinal}`
}

export function discussionContent(
  team: TeamActivityPlan,
  stageOrder: number,
  stageOrdinal: number,
) {
  const stage = stageByOrder(stageOrder)
  return `${team.name} discusses ${team.topic} during ${stage.name}: evidence thread ${stageOrdinal} compares assumptions, constraints, and the next decision.`
}

export function stageFeedbackContent(
  team: TeamActivityPlan,
  stageOrder: number,
) {
  const stage = stageByOrder(stageOrder)
  return `Instructor feedback for ${team.name} on ${stage.name}: strengthen the evidence trail for ${team.topic} and make the next validation decision explicit.`
}

export function team06ReminderContent() {
  const team = activityTeamByNumber(6)
  return `Team-level reminder for ${team.name}: coordinate the next accessibility test for ${team.topic}, assign owners, and confirm the next checkpoint.`
}

export function peerCommentContent(
  source: TeamActivityPlan,
  target: TeamActivityPlan,
  targetStageOrder: number,
) {
  const stage = stageByOrder(targetStageOrder)
  return `${source.name} peer review of ${target.name}'s ${stage.name}: the ${target.topic} evidence is useful; clarify one measurable trade-off against ${source.topic}.`
}

export function attachmentPurpose(
  team: TeamActivityPlan,
  stageOrder: number,
) {
  return `Evidence note supporting ${team.topic} during ${stageByOrder(stageOrder).name}`
}

export function attachmentContent(
  team: TeamActivityPlan,
  stageOrder: number,
) {
  const stage = stageByOrder(stageOrder)
  return [
    `scenarioId: ${PBL_MAIN_SCENARIO_ID}`,
    `team name: ${team.name}`,
    `team topic: ${team.topic}`,
    `stage order: ${stage.order}`,
    `stage name: ${stage.name}`,
    `attachment purpose: ${attachmentPurpose(team, stageOrder)}`,
    "",
  ].join("\n")
}

export function sha256Text(content: string) {
  return createHash("sha256").update(content, "utf8").digest("hex")
}

export function buildActivityAttachments(): ActivityAttachment[] {
  return PBL_MAIN_ACTIVITY_TEAMS.flatMap((team) =>
    team.attachmentStageOrders.map((stageOrder) => {
      const stage = stageByOrder(stageOrder)
      const filename = `team${String(team.number).padStart(2, "0")}-stage${String(stageOrder).padStart(2, "0")}-evidence.txt`
      const storageKey = `${PBL_MAIN_ACTIVITY_UPLOAD_PREFIX}${filename}`
      const content = attachmentContent(team, stageOrder)
      return {
        teamNumber: team.number,
        teamName: team.name,
        teamTopic: team.topic,
        stageOrder,
        stageName: stage.name,
        purpose: attachmentPurpose(team, stageOrder),
        filename,
        storageKey,
        url: `/uploads/${storageKey}`,
        mimeType: "text/plain" as const,
        content,
        size: Buffer.byteLength(content, "utf8"),
        sha256: sha256Text(content),
        diskPath: path.join(ACTIVITY_ATTACHMENT_DIRECTORY, filename),
      }
    }),
  )
}

export function buildExpectedStageWorks(
  referenceTime: string,
): ExpectedStageWork[] {
  const attachments = buildActivityAttachments()
  return PBL_MAIN_ACTIVITY_TEAMS.flatMap((team) => {
    const published = team.completedStageOrders.map((stageOrder) => {
      const stage = stageByOrder(stageOrder)
      const authorIndex = snapshotAuthorMemberIndex(team, stageOrder)
      const configuredTeam = PBL_MAIN_TEAMS[team.number - 1]
      const snapshotAuthorEmail = configuredTeam.memberEmails[authorIndex]
      const content = stageWorkContent(team, stageOrder, false)
      const savedAt = teamEventAt(
        referenceTime,
        team,
        540 - stageOrder,
      ).toISOString()
      const publishedAt = teamEventAt(
        referenceTime,
        team,
        510 - stageOrder,
      ).toISOString()
      const completedAt = teamEventAt(
        referenceTime,
        team,
        480 - stageOrder,
      ).toISOString()
      return {
        teamNumber: team.number,
        teamName: team.name,
        stageOrder,
        stageName: stage.name,
        status: "COMPLETED" as const,
        draftContent: content,
        publicContent: content,
        isPublished: true,
        publishedAt,
        completedAt,
        lastDraftSavedAt: savedAt,
        createdAt: teamEventAt(
          referenceTime,
          team,
          720 + stageOrder,
        ).toISOString(),
        updatedAt: completedAt,
        snapshots: [
          {
            action: "save" as const,
            content,
            authorEmail: snapshotAuthorEmail,
            createdAt: savedAt,
          },
          {
            action: "publish" as const,
            content,
            authorEmail: snapshotAuthorEmail,
            createdAt: publishedAt,
          },
          {
            action: "complete" as const,
            content,
            authorEmail: snapshotAuthorEmail,
            createdAt: completedAt,
          },
        ],
        attachment:
          attachments.find(
            (item) =>
              item.teamNumber === team.number &&
              item.stageOrder === stageOrder,
          ) ?? null,
      }
    })

    if (team.draftStageOrder === null) return published
    const stageOrder = team.draftStageOrder
    const stage = stageByOrder(stageOrder)
    const authorIndex = snapshotAuthorMemberIndex(team, stageOrder)
    const configuredTeam = PBL_MAIN_TEAMS[team.number - 1]
    const content = stageWorkContent(team, stageOrder, true)
    const updatedAt = teamEventAt(
      referenceTime,
      team,
      360 + stageOrder,
    ).toISOString()
    return [
      ...published,
      {
        teamNumber: team.number,
        teamName: team.name,
        stageOrder,
        stageName: stage.name,
        status: "IN_PROGRESS" as const,
        draftContent: content,
        publicContent: null,
        isPublished: false,
        publishedAt: null,
        completedAt: null,
        lastDraftSavedAt: updatedAt,
        createdAt: teamEventAt(
          referenceTime,
          team,
          600 + stageOrder,
        ).toISOString(),
        updatedAt,
        snapshots: [
          {
            action: "save" as const,
            content,
            authorEmail: configuredTeam.memberEmails[authorIndex],
            createdAt: updatedAt,
          },
        ],
        attachment: null,
      },
    ]
  })
}

export function buildExpectedDiscussions(
  referenceTime: string,
): ExpectedDiscussion[] {
  return PBL_MAIN_ACTIVITY_TEAMS.flatMap((team) => {
    const configuredTeam = PBL_MAIN_TEAMS[team.number - 1]
    const discussionTotal = Object.values(
      team.discussionCountsByStage,
    ).reduce((sum, count) => sum + count, 0)
    let ordinal = 0
    return Object.entries(team.discussionCountsByStage).flatMap(
      ([stageOrderText, count]) => {
        const stageOrder = Number(stageOrderText)
        const stage = stageByOrder(stageOrder)
        return Array.from({ length: count }, (_, stageIndex) => {
          const currentOrdinal = ordinal
          ordinal += 1
          const stageOrdinal = stageIndex + 1
          return {
            teamNumber: team.number,
            teamName: team.name,
            stageOrder,
            stageName: stage.name,
            ordinal: currentOrdinal + 1,
            stageOrdinal,
            authorEmail:
              configuredTeam.memberEmails[
                discussionAuthorMemberIndex(team, currentOrdinal)
              ],
            title: discussionTitle(team, stageOrder, stageOrdinal),
            content: discussionContent(team, stageOrder, stageOrdinal),
            createdAt: teamEventAt(
              referenceTime,
              team,
              discussionTotal - 1 - currentOrdinal,
            ).toISOString(),
          }
        })
      },
    )
  })
}

export function buildExpectedFeedback(
  referenceTime: string,
): ExpectedFeedback[] {
  const stageFeedback = PBL_MAIN_ACTIVITY_TEAMS.flatMap((team) =>
    team.feedbackStageOrders.map((stageOrder, index) => ({
      teamNumber: team.number,
      teamName: team.name,
      stageOrder,
      stageName: stageByOrder(stageOrder).name,
      kind: "stage" as const,
      content: stageFeedbackContent(team, stageOrder),
      createdAt: teamEventAt(
        referenceTime,
        team,
        180 - index,
      ).toISOString(),
    })),
  )
  const team06 = activityTeamByNumber(6)
  return [
    ...stageFeedback,
    {
      teamNumber: 6,
      teamName: team06.name,
      stageOrder: null,
      stageName: null,
      kind: "team" as const,
      content: team06ReminderContent(),
      createdAt: teamEventAt(referenceTime, team06, 30).toISOString(),
    },
  ]
}

export function buildExpectedPeerEdges(
  referenceTime: string,
): ExpectedPeerEdge[] {
  const edgeIndexBySource = new Map<number, number>()
  return PBL_MAIN_PEER_REVIEW_EDGES.map((edge) => {
    const source = activityTeamByNumber(edge.sourceTeamNumber)
    const target = activityTeamByNumber(edge.targetTeamNumber)
    const configuredSource = PBL_MAIN_TEAMS[source.number - 1]
    const withinSource = edgeIndexBySource.get(source.number) ?? 0
    edgeIndexBySource.set(source.number, withinSource + 1)
    const targetStageOrder = latestPublishedStageOrder(target)
    const authorEmail =
      configuredSource.memberEmails[edge.sourceMemberIndex]
    return {
      ...edge,
      sourceTeamName: source.name,
      targetTeamName: target.name,
      targetStageOrder,
      targetStageName: stageByOrder(targetStageOrder).name,
      authorEmail,
      likeUserEmail: authorEmail,
      content: peerCommentContent(source, target, targetStageOrder),
      createdAt: teamEventAt(
        referenceTime,
        source,
        60 - withinSource,
      ).toISOString(),
    }
  })
}

export async function collectActivityState(db: Prisma.TransactionClient) {
  const base = await collectScenarioState(db)
  const projectId = base.project?.id ?? null
  if (!projectId) {
    return {
      base,
      stageWorks: [],
      discussions: [],
      interventions: [],
      notifications: [],
      uploads: [],
      discussionReplies: [],
      discussionPostLikes: [],
      discussionReplyLikes: [],
      stageWorkCommentLikes: [],
    }
  }

  const [
    stageWorks,
    discussions,
    interventions,
    notifications,
    uploads,
    discussionReplies,
    discussionPostLikes,
    discussionReplyLikes,
    stageWorkCommentLikes,
  ] = await Promise.all([
    db.stageWork.findMany({
      where: { projectId },
      include: {
        group: true,
        stage: true,
        snapshots: {
          include: { createdBy: true },
          orderBy: { createdAt: "asc" },
        },
        comments: {
          include: {
            author: true,
            group: true,
          },
          orderBy: { createdAt: "asc" },
        },
        likes: {
          include: { user: true },
          orderBy: { createdAt: "asc" },
        },
      },
      orderBy: [{ group: { name: "asc" } }, { stage: { order: "asc" } }],
    }),
    db.discussionPost.findMany({
      where: { projectId },
      include: {
        author: true,
        group: true,
        stage: true,
        replies: true,
        likes: true,
      },
      orderBy: { createdAt: "asc" },
    }),
    db.teacherIntervention.findMany({
      where: { projectId },
      include: {
        teacher: true,
        group: true,
        stage: true,
        notifications: {
          include: { user: true },
          orderBy: { createdAt: "asc" },
        },
      },
      orderBy: { createdAt: "asc" },
    }),
    db.notification.findMany({
      where: { projectId },
      include: {
        user: true,
        intervention: true,
      },
      orderBy: { createdAt: "asc" },
    }),
    db.upload.findMany({
      where: {
        storageKey: { startsWith: PBL_MAIN_ACTIVITY_UPLOAD_PREFIX },
      },
      include: { user: true },
      orderBy: { storageKey: "asc" },
    }),
    db.discussionReply.findMany({
      where: { post: { projectId } },
    }),
    db.discussionPostLike.findMany({
      where: { post: { projectId } },
    }),
    db.discussionReplyLike.findMany({
      where: { reply: { post: { projectId } } },
    }),
    db.stageWorkCommentLike.findMany({
      where: { comment: { stageWork: { projectId } } },
    }),
  ])

  return {
    base,
    stageWorks,
    discussions,
    interventions,
    notifications,
    uploads,
    discussionReplies,
    discussionPostLikes,
    discussionReplyLikes,
    stageWorkCommentLikes,
  }
}

export function hasActivityFootprint(state: ActivityState) {
  const projectChanged =
    state.base.project?.status !== undefined &&
    state.base.project.status !== PBL_MAIN_PROJECT.status
  const groupChanged = (state.base.project?.groups ?? []).some(
    (group) =>
      group.lastActivityAt !== null ||
      group.projectCompletedAt !== null ||
      group.healthStatus !== "HEALTHY",
  )
  return Boolean(
    projectChanged ||
      groupChanged ||
      state.stageWorks.length ||
      state.discussions.length ||
      state.interventions.length ||
      state.notifications.length ||
      state.uploads.length,
  )
}

export async function buildActivityBasePreflightChecks(
  db: Prisma.TransactionClient,
  state: ActivityState,
  baseManifest: ScenarioManifest,
) {
  const checks: ActivityCheck[] = (
    await buildBaseValidationChecks(state.base, baseManifest)
  ).map((check) => ({ ...check, scope: "base" }))
  checks.push({
    id: "base-manifest-present",
    label: "Validated base manifest exists",
    expected: true,
    actual: true,
    passed: true,
    scope: "base",
  })
  const expectedPrimaryIds = {
    teacherId: baseManifest.teacher.id,
    courseId: baseManifest.course.id,
    projectId: baseManifest.project.id,
  }
  const actualPrimaryIds = {
    teacherId: state.base.teacher?.id ?? null,
    courseId: state.base.course?.id ?? null,
    projectId: state.base.project?.id ?? null,
  }
  checks.push({
    id: "base-primary-ids",
    label: "Base teacher, course, and project IDs match the base manifest",
    expected: expectedPrimaryIds,
    actual: actualPrimaryIds,
    passed: sameJson(actualPrimaryIds, expectedPrimaryIds),
    scope: "base",
  })

  const preserved = await db.course.findMany({
    where: {
      id: {
        in: baseManifest.preservedExistingCourses.map(
          (course) => course.id,
        ),
      },
    },
    select: {
      id: true,
      name: true,
      teacherId: true,
      inviteCode: true,
    },
  })
  const byId = new Map(preserved.map((course) => [course.id, course]))
  const changed = baseManifest.preservedExistingCourses.filter(
    (expected) => {
      const actual = byId.get(expected.id)
      return (
        !actual ||
        actual.name !== expected.name ||
        actual.teacherId !== expected.teacherId ||
        actual.inviteCode !== expected.inviteCode
      )
    },
  )
  checks.push({
    id: "base-preserved-existing-courses",
    label: "All courses recorded before base apply remain unchanged",
    expected: [],
    actual: changed.map((course) => ({
      id: course.id,
      name: course.name,
    })),
    passed: changed.length === 0,
    scope: "base",
  })
  return checks
}

export function updateStatusFromHours(hours: number) {
  const days = Math.floor(hours / 24)
  if (days <= 1) return "normal" as const
  if (days <= 3) return "warning" as const
  return "danger" as const
}

export function resolveGroupActivityAt(
  group: { lastActivityAt: Date | null; updatedAt: Date },
  stageWorks: Array<{ updatedAt: Date; stage: { order: number } }>,
) {
  let resolvedActivityAt = group.lastActivityAt ?? group.updatedAt
  let resolvedActivitySource:
    | "Group.lastActivityAt"
    | "Group.updatedAt"
    | `StageWork.updatedAt:${number}` = group.lastActivityAt
    ? "Group.lastActivityAt"
    : "Group.updatedAt"

  for (const work of stageWorks) {
    if (work.updatedAt.getTime() > resolvedActivityAt.getTime()) {
      resolvedActivityAt = work.updatedAt
      resolvedActivitySource = `StageWork.updatedAt:${work.stage.order}`
    }
  }

  return { resolvedActivityAt, resolvedActivitySource }
}

function collaborationHealth(
  team: TeamActivityPlan,
  receivedPeerReviews: number,
) {
  const posts = Object.values(team.discussionCountsByStage).reduce(
    (sum, count) => sum + count,
    0,
  )
  const snapshots = team.expectedSnapshotCount
  const published = team.completedStageOrders.length
  const completed = team.completedStageOrders.length
  const updateStatus = updateStatusFromHours(
    team.target.targetLastActiveHours,
  )
  let score = 0
  score += Math.max(0, Math.min(28, posts * 5))
  score += Math.max(0, Math.min(24, snapshots * 2))
  score += Math.max(0, Math.min(20, receivedPeerReviews * 2))
  score += Math.max(0, Math.min(24, published * 6))
  score += Math.max(0, Math.min(20, completed * 4))
  if (updateStatus === "danger") score = Math.min(score, 26)
  else if (updateStatus === "warning") score = Math.min(score, 48)
  score = Math.round(Math.max(0, Math.min(100, score)))
  return {
    score,
    label: score >= 42 ? "Strong" : score >= 18 ? "Moderate" : "Weak",
  }
}

export function buildExpectedAggregates(referenceTime: string) {
  const edges = buildExpectedPeerEdges(referenceTime)
  const discussions = buildExpectedDiscussions(referenceTime)
  const works = buildExpectedStageWorks(referenceTime)
  const receivedByTeam = new Map<number, number>()
  const sentByTeam = new Map<number, number>()
  for (const edge of edges) {
    receivedByTeam.set(
      edge.targetTeamNumber,
      (receivedByTeam.get(edge.targetTeamNumber) ?? 0) + 1,
    )
    sentByTeam.set(
      edge.sourceTeamNumber,
      (sentByTeam.get(edge.sourceTeamNumber) ?? 0) + 1,
    )
  }

  const stageAggregates = PBL_MAIN_STAGES.map((stage) => {
    const entered = works.filter(
      (work) =>
        work.stageOrder === stage.order &&
        (Boolean(work.draftContent.trim()) || work.isPublished),
    ).length
    const completed = works.filter(
      (work) =>
        work.stageOrder === stage.order && work.status === "COMPLETED",
    ).length
    return {
      order: stage.order,
      name: stage.name,
      enteredGroups: entered,
      groupsEnteredPercent: Math.round((entered / 10) * 100),
      completedGroups: completed,
      completionPercent: Math.round((completed / 10) * 100),
    }
  })

  const studentStats = PBL_MAIN_TEAMS.flatMap((team) =>
    team.memberEmails.map((email) => ({
      email,
      name: email.replace("pbl.student", "PBL Student ").replace(
        "@example.com",
        "",
      ),
      teamNumber: team.number,
      teamName: team.name,
      posts: 0,
      comments: 0,
      replies: 0,
      likesGiven: 0,
      likesReceived: receivedByTeam.get(team.number) ?? 0,
    })),
  )
  const studentByEmail = new Map(
    studentStats.map((student) => [student.email, student]),
  )
  for (const discussion of discussions) {
    const student = studentByEmail.get(discussion.authorEmail)
    if (student) student.posts += 1
  }
  for (const edge of edges) {
    const student = studentByEmail.get(edge.authorEmail)
    if (student) {
      student.comments += 1
      student.likesGiven += 1
    }
  }

  const studentLeaderboard = studentStats
    .map((student) => ({
      ...student,
      score:
        student.comments +
        student.replies +
        student.likesGiven +
        student.likesReceived,
      dashboardActivityScore:
        student.posts +
        student.replies +
        student.comments +
        student.likesGiven,
    }))
    .sort((a, b) => b.score - a.score || a.email.localeCompare(b.email))
    .map((student, index) => ({ ...student, reportRank: index + 1 }))

  const mostActiveStudent = [...studentLeaderboard].sort(
    (a, b) =>
      b.dashboardActivityScore - a.dashboardActivityScore ||
      a.email.localeCompare(b.email),
  )[0]

  const teamAggregates = PBL_MAIN_ACTIVITY_TEAMS.map((team) => {
    const received = receivedByTeam.get(team.number) ?? 0
    const discussionCount = Object.values(
      team.discussionCountsByStage,
    ).reduce((sum, count) => sum + count, 0)
    const updateStatus = updateStatusFromHours(
      team.target.targetLastActiveHours,
    )
    const health = collaborationHealth(team, received)
    return {
      number: team.number,
      name: team.name,
      topic: team.topic,
      category: team.target.category,
      completedStages: team.completedStageOrders.length,
      publishedStageWorks: team.completedStageOrders.length,
      draftStageWorks: team.draftStageOrder === null ? 0 : 1,
      snapshots: team.expectedSnapshotCount,
      discussionPosts: discussionCount,
      attachments: team.attachmentStageOrders.length,
      peerReviewsSent: sentByTeam.get(team.number) ?? 0,
      peerReviewsReceived: received,
      stageFeedback: team.feedbackStageOrders.length,
      teamLevelFeedback: team.teamLevelFeedbackCount,
      lastActivityAt: teamLastActivityAt(referenceTime, team).toISOString(),
      targetLastActiveHours: team.target.targetLastActiveHours,
      storedHealthStatus: team.storedHealthStatus,
      updateStatus,
      lastUpdateDays: Math.floor(
        team.target.targetLastActiveHours / 24,
      ),
      collaborationHealth: health,
      projectCompleted: team.projectCompleted,
    }
  })

  const contentLeaderboard = works
    .filter((work) => work.isPublished)
    .map((work) => {
      const targetTeam = activityTeamByNumber(work.teamNumber)
      const isLatest =
        work.stageOrder === latestPublishedStageOrder(targetTeam)
      const reviews = isLatest
        ? (receivedByTeam.get(work.teamNumber) ?? 0)
        : 0
      return {
        teamNumber: work.teamNumber,
        teamName: work.teamName,
        stageOrder: work.stageOrder,
        stageName: work.stageName,
        likes: reviews,
        comments: reviews,
        score: reviews * 2,
      }
    })
    .sort(
      (a, b) =>
        b.score - a.score ||
        a.teamNumber - b.teamNumber ||
        a.stageOrder - b.stageOrder,
    )
    .map((item, index) => ({ ...item, reportRank: index + 1 }))

  const popularStage = PBL_MAIN_STAGES.map((stage) => ({
    stageName: stage.name,
    score: contentLeaderboard
      .filter((item) => item.stageOrder === stage.order)
      .reduce((sum, item) => sum + item.likes + item.comments, 0),
  })).sort((a, b) => b.score - a.score)[0]

  const riskQueue = teamAggregates
    .filter((team) => team.updateStatus !== "normal")
    .sort((a, b) => {
      const rank = (status: string) =>
        status === "danger" ? 0 : status === "warning" ? 1 : 2
      return (
        rank(a.updateStatus) - rank(b.updateStatus) ||
        b.lastUpdateDays - a.lastUpdateDays ||
        a.number - b.number
      )
    })
    .map((team, index) => ({
      teamNumber: team.number,
      teamName: team.name,
      priority: team.updateStatus,
      lastUpdateDays: team.lastUpdateDays,
      reportRank: index + 1,
    }))

  return {
    scenarioId: PBL_MAIN_SCENARIO_ID,
    referenceTime,
    formulas: {
      stageEntered:
        "draftContent.trim() || status !== NOT_STARTED || isPublished",
      stageCompleted: "status === COMPLETED",
      updateStatus:
        "floor(hours/24) <= 1 normal; <= 3 warning; otherwise danger",
      resolvedActivityAt:
        "max(Group.lastActivityAt ?? Group.updatedAt, each StageWork.updatedAt)",
      resolvedActivityDirectSources: [
        "Group.lastActivityAt",
        "Group.updatedAt only when Group.lastActivityAt is null",
        "StageWork.updatedAt",
      ],
      resolvedActivityExcludedDirectSources: [
        "StageWork.lastDraftSavedAt",
        "StageWork.publishedAt",
        "StageWork.completedAt",
        "StageWorkSnapshot.createdAt",
        "DiscussionPost.createdAt/updatedAt",
        "StageWorkComment.createdAt/updatedAt",
        "TeacherIntervention.createdAt",
        "Notification.createdAt",
        "StageWorkLike.createdAt",
      ],
      indirectGroupActivityBumps: [
        "stage-work save/publish/complete",
        "discussion post/reply",
        "peer stage-work comment by the source group",
        "project completion",
      ],
      dashboardActiveTeam:
        "(referenceTime - resolvedGroupActivityAt) / day <= 7",
      contentScore: "stageWork likes + top-level/all comments count",
      studentAnalyticsScore:
        "stage comments + discussion replies + stage-work/comment likes given + likes received",
      leaderboardTieBehavior:
        "APIs sort only by score; equal-score row order has no explicit database tie-breaker. Expected output uses email/team order only for deterministic reporting.",
      riskQueueTieBehavior:
        "Danger precedes warning and larger floored day counts precede smaller counts; equal priority/day rows have no explicit API tie-breaker. Expected output uses team number for deterministic reporting.",
    },
    validationOrderingRules: {
      riskQueue:
        "Validate danger before warning before normal, then floored inactive days descending within a tier; allow arbitrary order for equal tier and equal floored days.",
      contentLeaderboard:
        "Validate score descending and preserve relative order only across different scores; allow arbitrary order for ties.",
      studentLeaderboard:
        "Validate score descending and preserve relative order only across different scores; allow arbitrary order for ties.",
      deterministicReportOnly:
        "reportRank uses email or team/stage order only for CSV and paper reproducibility; it is not an API pass condition.",
    },
    global: PBL_MAIN_ACTIVITY_EXPECTED_COUNTS,
    teacherDashboard: {
      courseCount: 1,
      projectCount: 1,
      totalGroups: 10,
      activeGroupsWithinSevenDays: teamAggregates.filter(
        (team) => team.targetLastActiveHours <= 7 * 24,
      ).length,
      groupsNeedingAttention: teamAggregates.filter(
        (team) => team.updateStatus === "danger",
      ).length,
      projectCardNormalGroups: teamAggregates.filter(
        (team) => team.updateStatus === "normal",
      ).length,
      normalGroups: 4,
      warningGroups: 4,
      dangerGroups: 2,
      metricSemantics: {
        activeTeams: {
          value: 10,
          definition:
            "resolvedActivityAt is within seven days of referenceTime; this is not the number of normal-risk teams",
        },
        teamsNeedingAttention: {
          value: 2,
          definition: "monitor status is danger",
        },
        projectCardActiveGroups: {
          value: 4,
          total: 10,
          definition:
            "project card activeGroups counts monitor status normal",
        },
        overlap: {
          activeAndNeedsAttentionTeamNumbers: [9, 10],
          explanation:
            "Seven-day activity and danger status use different thresholds, so a team can be counted by both metrics.",
        },
      },
      riskQueue,
      popularStageName: popularStage?.stageName ?? null,
      mostActiveStudent: mostActiveStudent
        ? {
            email: mostActiveStudent.email,
            name: mostActiveStudent.name,
            teamName: mostActiveStudent.teamName,
            score: mostActiveStudent.dashboardActivityScore,
          }
        : null,
    },
    stageAggregates,
    teamAggregates,
    showcaseAnalytics: {
      publishedCount: 37,
      totalLikes: 20,
      totalComments: 20,
      activeStudents: studentLeaderboard.filter(
        (student) => student.score > 0,
      ).length,
      contentLeaderboard,
      studentLeaderboard,
    },
  }
}

export async function inspectAttachmentFiles() {
  const descriptors = buildActivityAttachments()
  const results = await Promise.all(
    descriptors.map(async (descriptor) => {
      try {
        const info = await stat(descriptor.diskPath)
        if (!info.isFile()) {
          return {
            descriptor,
            status: "conflict" as const,
            reason: "Path exists but is not a regular file",
          }
        }
        const bytes = await readFile(descriptor.diskPath)
        const sha256 = createHash("sha256").update(bytes).digest("hex")
        if (
          bytes.byteLength !== descriptor.size ||
          sha256 !== descriptor.sha256
        ) {
          return {
            descriptor,
            status: "conflict" as const,
            reason: "Existing file size or SHA-256 differs",
          }
        }
        return {
          descriptor,
          status: "matching" as const,
          reason: null,
        }
      } catch (error) {
        const code =
          typeof error === "object" && error && "code" in error
            ? String(error.code)
            : null
        if (code === "ENOENT") {
          return {
            descriptor,
            status: "missing" as const,
            reason: null,
          }
        }
        throw error
      }
    }),
  )
  return results
}

export async function unexpectedAttachmentEntries() {
  const expectedNames = new Set(
    buildActivityAttachments().map((attachment) => attachment.filename),
  )
  try {
    const entries = await readdir(ACTIVITY_ATTACHMENT_DIRECTORY, {
      withFileTypes: true,
    })
    return entries
      .filter(
        (entry) => !entry.isFile() || !expectedNames.has(entry.name),
      )
      .map((entry) => ({
        name: entry.name,
        kind: entry.isFile()
          ? "file"
          : entry.isDirectory()
            ? "directory"
            : "other",
      }))
  } catch (error) {
    const code =
      typeof error === "object" && error && "code" in error
        ? String(error.code)
        : null
    if (code === "ENOENT") return []
    throw error
  }
}

export async function createMissingAttachmentFiles(
  inspection: Awaited<ReturnType<typeof inspectAttachmentFiles>>,
) {
  const created: string[] = []
  await mkdir(ACTIVITY_ATTACHMENT_DIRECTORY, { recursive: true })
  try {
    for (const item of inspection) {
      if (item.status !== "missing") continue
      await writeFile(item.descriptor.diskPath, item.descriptor.content, {
        encoding: "utf8",
        flag: "wx",
      })
      created.push(item.descriptor.diskPath)
    }
    return created
  } catch (error) {
    await rollbackAttachmentFiles(created)
    throw error
  }
}

export async function rollbackAttachmentFiles(paths: string[]) {
  for (const filePath of [...paths].reverse()) {
    try {
      await unlink(filePath)
    } catch (error) {
      const code =
        typeof error === "object" && error && "code" in error
          ? String(error.code)
          : null
      if (code !== "ENOENT") throw error
    }
  }
}

function sameJson(actual: unknown, expected: unknown) {
  return JSON.stringify(actual) === JSON.stringify(expected)
}

function expectedTeamSize(teamNumber: number) {
  return teamNumber === 10 ? 4 : 5
}

export async function buildActivityChecks(
  db: Prisma.TransactionClient,
  state: ActivityState,
  referenceTime: string,
  activityManifest: ActivityManifest | null,
  baseManifest: ScenarioManifest | null,
): Promise<ActivityCheck[]> {
  const checks: ActivityCheck[] = []
  const add = (
    id: string,
    label: string,
    expected: unknown,
    actual: unknown,
    passed: boolean,
    scope?: string,
    details?: string,
  ) => {
    checks.push({
      id,
      label,
      expected,
      actual,
      passed,
      ...(scope ? { scope } : {}),
      ...(details ? { details } : {}),
    })
  }

  const baseChecks = await buildBaseValidationChecks(
    state.base,
    baseManifest,
  )
  const mutableBaseCheckIds = new Set([
    "project-shape",
    "team-base-shape",
    "no-premature-activity",
  ])
  checks.push(
    ...baseChecks
      .filter((check) => !mutableBaseCheckIds.has(check.id))
      .map((check) => ({ ...check, scope: "base" })),
  )

  if (baseManifest) {
    const actualBaseIdentity = {
      teacherId: state.base.teacher?.id ?? null,
      studentIds: state.base.scenarioStudents
        .map((student) => ({
          email: student.email,
          id: student.id,
        }))
        .sort((a, b) => a.email.localeCompare(b.email)),
      courseId: state.base.course?.id ?? null,
      projectId: state.base.project?.id ?? null,
      stages:
        state.base.project?.stages.map((stage) => ({
          order: stage.order,
          id: stage.id,
        })) ?? [],
      teams:
        state.base.project?.groups
          .map((group) => ({
            name: group.name,
            id: group.id,
          }))
          .sort((a, b) => a.name.localeCompare(b.name)) ?? [],
      applications:
        state.base.project?.applications
          .map((application) => ({
            applicantEmail: application.user.email,
            teamName: application.group.name,
            id: application.id,
            status: application.status,
          }))
          .sort((a, b) =>
            a.applicantEmail.localeCompare(b.applicantEmail),
          ) ?? [],
    }
    const expectedBaseIdentity = {
      teacherId: baseManifest.teacher.id,
      studentIds: baseManifest.students
        .map((student) => ({
          email: student.email,
          id: student.id,
        }))
        .sort((a, b) => a.email.localeCompare(b.email)),
      courseId: baseManifest.course.id,
      projectId: baseManifest.project.id,
      stages: baseManifest.stages.map((stage) => ({
        order: stage.order,
        id: stage.id,
      })),
      teams: baseManifest.teams
        .map((team) => ({
          name: team.name,
          id: team.id,
        }))
        .sort((a, b) => a.name.localeCompare(b.name)),
      applications: baseManifest.applications
        .map((application) => ({
          applicantEmail: application.applicantEmail,
          teamName: application.teamName,
          id: application.id,
          status: application.status,
        }))
        .sort((a, b) =>
          a.applicantEmail.localeCompare(b.applicantEmail),
        ),
    }
    add(
      "base-manifest-identities",
      "Base teacher, students, course, project, stages, teams, and applications retain their original IDs",
      expectedBaseIdentity,
      actualBaseIdentity,
      sameJson(actualBaseIdentity, expectedBaseIdentity),
      "base",
    )
  }

  add(
    "activity-manifest-present",
    "Activity manifest exists",
    true,
    Boolean(activityManifest),
    Boolean(activityManifest),
    "manifest",
  )
  add(
    "activity-manifest-identity",
    "Activity manifest belongs to the current scenario and base manifest",
    {
      scenarioId: PBL_MAIN_SCENARIO_ID,
      baseManifestScenarioId: PBL_MAIN_SCENARIO_ID,
    },
    activityManifest
      ? {
          scenarioId: activityManifest.scenarioId,
          baseManifestScenarioId:
            activityManifest.baseManifestScenarioId,
        }
      : null,
    Boolean(
      activityManifest &&
        activityManifest.scenarioId === PBL_MAIN_SCENARIO_ID &&
        activityManifest.baseManifestScenarioId ===
          PBL_MAIN_SCENARIO_ID,
    ),
    "manifest",
  )
  add(
    "activity-reference-time",
    "Activity manifest reference time matches the selected reference time",
    referenceTime,
    activityManifest?.referenceTime ?? null,
    activityManifest?.referenceTime === referenceTime,
    "manifest",
  )
  add(
    "activity-version",
    "Activity manifest version matches configuration",
    PBL_MAIN_ACTIVITY_VERSION,
    activityManifest?.activityVersion ?? null,
    activityManifest?.activityVersion === PBL_MAIN_ACTIVITY_VERSION,
    "manifest",
  )

  const project = state.base.project
  add(
    "activity-project-shape",
    "Scenario project immutable fields remain intact and status is IN_PROGRESS",
    {
      name: PBL_MAIN_PROJECT.name,
      description: PBL_MAIN_PROJECT.description,
      maxGroupSize: PBL_MAIN_PROJECT.maxGroupSize,
      startDate: PBL_MAIN_PROJECT.startDate,
      endDate: PBL_MAIN_PROJECT.endDate,
      courseName: PBL_MAIN_COURSE.name,
      status: "IN_PROGRESS",
    },
    project
      ? {
          name: project.name,
          description: project.description,
          maxGroupSize: project.maxGroupSize,
          startDate: project.startDate?.toISOString() ?? null,
          endDate: project.endDate?.toISOString() ?? null,
          courseName: state.base.course?.name ?? null,
          status: project.status,
        }
      : null,
    Boolean(
      project &&
        project.name === PBL_MAIN_PROJECT.name &&
        project.description === PBL_MAIN_PROJECT.description &&
        project.maxGroupSize === PBL_MAIN_PROJECT.maxGroupSize &&
        project.startDate?.toISOString() === PBL_MAIN_PROJECT.startDate &&
        project.endDate?.toISOString() === PBL_MAIN_PROJECT.endDate &&
        state.base.course?.name === PBL_MAIN_COURSE.name &&
        project.status === "IN_PROGRESS",
    ),
    "base",
  )

  const groups = project?.groups ?? []
  const groupByName = new Map(groups.map((group) => [group.name, group]))
  for (const team of PBL_MAIN_ACTIVITY_TEAMS) {
    const group = groupByName.get(team.name)
    const expectedLast = teamLastActivityAt(
      referenceTime,
      team,
    ).toISOString()
    const expectedCompleted = team.projectCompleted
      ? expectedLast
      : null
    const groupWorks = group
      ? state.stageWorks.filter((work) => work.group.id === group.id)
      : []
    const resolvedActivity = group
      ? resolveGroupActivityAt(group, groupWorks)
      : null
    const expectedMonitorStatus = updateStatusFromHours(
      team.target.targetLastActiveHours,
    )
    const actualMonitorStatus = resolvedActivity
      ? updateStatusFromHours(
          (new Date(referenceTime).getTime() -
            resolvedActivity.resolvedActivityAt.getTime()) /
            3_600_000,
        )
      : null
    const expectedResolved = {
      configuredLastActivityAt: expectedLast,
      resolvedActivityAt: expectedLast,
      resolvedActivitySource: "Group.lastActivityAt",
      expectedMonitorStatus,
    }
    const actualResolved = resolvedActivity
      ? {
          configuredLastActivityAt: expectedLast,
          resolvedActivityAt:
            resolvedActivity.resolvedActivityAt.toISOString(),
          resolvedActivitySource:
            resolvedActivity.resolvedActivitySource,
          expectedMonitorStatus: actualMonitorStatus,
        }
      : null
    const manifestTeam = activityManifest?.teams.find(
      (candidate) => candidate.number === team.number,
    )
    const manifestResolved = manifestTeam
      ? {
          configuredLastActivityAt:
            manifestTeam.configuredLastActivityAt,
          resolvedActivityAt: manifestTeam.resolvedActivityAt,
          resolvedActivitySource:
            manifestTeam.resolvedActivitySource,
          expectedMonitorStatus:
            manifestTeam.expectedMonitorStatus,
        }
      : null
    add(
      `team-${team.number}-resolved-activity`,
      `${team.name} resolves to its configured activity target and monitor tier`,
      expectedResolved,
      {
        database: actualResolved,
        manifest: manifestResolved,
      },
      sameJson(actualResolved, expectedResolved) &&
        sameJson(manifestResolved, expectedResolved),
      team.name,
      "Teacher monitoring resolves only Group.lastActivityAt (or Group.updatedAt fallback) and StageWork.updatedAt; this scenario keeps every StageWork.updatedAt earlier than the group target.",
    )

    const memberIds = new Set(
      group?.memberships.map((membership) => membership.userId) ?? [],
    )
    const activityTimes: Array<{ source: string; at: string }> = []
    const pushTime = (source: string, value: Date | null | undefined) => {
      if (value) activityTimes.push({ source, at: value.toISOString() })
    }
    if (group) {
      pushTime("Group.updatedAt", group.updatedAt)
      pushTime("Group.lastActivityAt", group.lastActivityAt)
      pushTime("Group.projectCompletedAt", group.projectCompletedAt)
    }
    for (const work of groupWorks) {
      const prefix = `StageWork[${work.stage.order}]`
      pushTime(`${prefix}.createdAt`, work.createdAt)
      pushTime(`${prefix}.updatedAt`, work.updatedAt)
      pushTime(`${prefix}.lastDraftSavedAt`, work.lastDraftSavedAt)
      pushTime(`${prefix}.publishedAt`, work.publishedAt)
      pushTime(`${prefix}.completedAt`, work.completedAt)
      for (const snapshot of work.snapshots) {
        pushTime(`${prefix}.snapshot.createdAt`, snapshot.createdAt)
      }
    }
    for (const post of state.discussions.filter(
      (candidate) => candidate.group?.id === group?.id,
    )) {
      pushTime("DiscussionPost.createdAt", post.createdAt)
      pushTime("DiscussionPost.updatedAt", post.updatedAt)
    }
    for (const work of state.stageWorks) {
      for (const comment of work.comments.filter(
        (candidate) => candidate.group?.id === group?.id,
      )) {
        pushTime("StageWorkComment.createdAt", comment.createdAt)
        pushTime("StageWorkComment.updatedAt", comment.updatedAt)
      }
      for (const like of work.likes.filter((candidate) =>
        memberIds.has(candidate.userId),
      )) {
        pushTime("StageWorkLike.createdAt", like.createdAt)
      }
    }
    for (const intervention of state.interventions.filter(
      (candidate) => candidate.group.id === group?.id,
    )) {
      pushTime("TeacherIntervention.createdAt", intervention.createdAt)
    }
    for (const notification of state.notifications.filter(
      (candidate) => candidate.groupId === group?.id,
    )) {
      pushTime("Notification.createdAt", notification.createdAt)
    }
    for (const upload of state.uploads.filter((candidate) =>
      memberIds.has(candidate.userId),
    )) {
      pushTime("Upload.createdAt", upload.createdAt)
    }
    const laterThanTarget = activityTimes.filter(
      (item) => new Date(item.at).getTime() > new Date(expectedLast).getTime(),
    )
    const realActivityAtTarget = activityTimes.some(
      (item) =>
        item.source.startsWith("DiscussionPost.") &&
        item.at === expectedLast,
    )
    add(
      `team-${team.number}-activity-time-bound`,
      `${team.name} has no activity later than its target and has a real discussion at the target`,
      { laterThanTarget: [], realActivityAtTarget: true },
      { laterThanTarget, realActivityAtTarget },
      laterThanTarget.length === 0 && realActivityAtTarget,
      team.name,
      "Cross-team comments are attributed by StageWorkComment.groupId and likes by the liker membership, so their timestamps constrain the source team rather than the reviewed team.",
    )
    const teamSnapshotCount = groupWorks.reduce(
      (sum, work) => sum + work.snapshots.length,
      0,
    )
    add(
      `team-${team.number}-snapshot-count`,
      `${team.name} snapshot count matches its save/publish/complete lifecycle`,
      team.expectedSnapshotCount,
      teamSnapshotCount,
      teamSnapshotCount === team.expectedSnapshotCount,
      team.name,
    )
    add(
      `team-${team.number}-state`,
      `${team.name} activity status fields match configuration`,
      {
        lastActivityAt: expectedLast,
        healthStatus: team.storedHealthStatus,
        projectCompletedAt: expectedCompleted,
      },
      group
        ? {
            lastActivityAt: group.lastActivityAt?.toISOString() ?? null,
            healthStatus: group.healthStatus,
            projectCompletedAt:
              group.projectCompletedAt?.toISOString() ?? null,
          }
        : null,
      Boolean(
        group &&
          group.lastActivityAt?.toISOString() === expectedLast &&
          group.healthStatus === team.storedHealthStatus &&
          (group.projectCompletedAt?.toISOString() ?? null) ===
            expectedCompleted,
      ),
      team.name,
    )
    add(
      `team-${team.number}-base-members`,
      `${team.name} membership count and immutable fields remain intact`,
      {
        memberCount: expectedTeamSize(team.number),
        maxMembers: 5,
        researchDirection: null,
      },
      group
        ? {
            memberCount: group.memberships.length,
            maxMembers: group.maxMembers,
            researchDirection: group.researchDirection,
          }
        : null,
      Boolean(
        group &&
          group.memberships.length === expectedTeamSize(team.number) &&
          group.maxMembers === 5 &&
          group.researchDirection === null,
      ),
      team.name,
    )
  }

  const expectedWorks = buildExpectedStageWorks(referenceTime)
  const actualWorkByKey = new Map(
    state.stageWorks.map((work) => [
      `${work.group.name}|${work.stage.order}`,
      work,
    ]),
  )
  const workMismatches: unknown[] = []
  for (const expected of expectedWorks) {
    const work = actualWorkByKey.get(
      `${expected.teamName}|${expected.stageOrder}`,
    )
    const actual = work
      ? {
          status: work.status,
          draftContent: work.draftContent,
          publicContent: work.publicContent,
          isPublished: work.isPublished,
          publishedAt: work.publishedAt?.toISOString() ?? null,
          completedAt: work.completedAt?.toISOString() ?? null,
          lastDraftSavedAt:
            work.lastDraftSavedAt?.toISOString() ?? null,
          createdAt: work.createdAt.toISOString(),
          updatedAt: work.updatedAt.toISOString(),
          attachmentUrl: work.attachmentUrl,
          attachmentName: work.attachmentName,
          snapshots: work.snapshots.map((snapshot, index) => ({
            action: expected.snapshots[index]?.action ?? "unexpected",
            content: snapshot.content,
            authorEmail: snapshot.createdBy.email,
            createdAt: snapshot.createdAt.toISOString(),
          })),
        }
      : null
    const expectedShape = {
      status: expected.status,
      draftContent: expected.draftContent,
      publicContent: expected.publicContent,
      isPublished: expected.isPublished,
      publishedAt: expected.publishedAt,
      completedAt: expected.completedAt,
      lastDraftSavedAt: expected.lastDraftSavedAt,
      createdAt: expected.createdAt,
      updatedAt: expected.updatedAt,
      attachmentUrl: expected.attachment?.url ?? null,
      attachmentName: expected.attachment?.filename ?? null,
      snapshots: expected.snapshots,
    }
    if (!sameJson(actual, expectedShape)) {
      workMismatches.push({
        team: expected.teamName,
        stage: expected.stageName,
        expected: expectedShape,
        actual,
      })
    }
  }
  add(
    "stage-work-count",
    "StageWork row count is exact",
    PBL_MAIN_ACTIVITY_EXPECTED_COUNTS.totalStageWorks,
    state.stageWorks.length,
    state.stageWorks.length ===
      PBL_MAIN_ACTIVITY_EXPECTED_COUNTS.totalStageWorks,
    "global",
  )
  add(
    "stage-work-shapes",
    "Every published result and internal draft exactly matches its configured state",
    [],
    workMismatches,
    workMismatches.length === 0 &&
      actualWorkByKey.size === expectedWorks.length,
    "global",
  )
  const expectedManifestStageWorks = expectedWorks.map((expected) => {
    const work = actualWorkByKey.get(
      `${expected.teamName}|${expected.stageOrder}`,
    )
    return work
      ? {
          id: work.id,
          teamNumber: expected.teamNumber,
          stageOrder: expected.stageOrder,
          status: work.status,
          isPublished: work.isPublished,
          snapshots: work.snapshots.map((snapshot, index) => ({
            id: snapshot.id,
            action: expected.snapshots[index]?.action ?? "unexpected",
            content: snapshot.content,
            createdById: snapshot.createdById,
            createdByEmail: snapshot.createdBy.email,
            createdAt: snapshot.createdAt.toISOString(),
          })),
        }
      : null
  })
  add(
    "manifest-stage-work-snapshot-lifecycle",
    "Manifest records every save, publish, and complete snapshot with action, content, creator, and chronological timestamp",
    expectedManifestStageWorks,
    activityManifest?.stageWorks ?? null,
    sameJson(
      activityManifest?.stageWorks ?? null,
      expectedManifestStageWorks,
    ),
    "manifest",
    "StageWorkSnapshot has no database action column, so action is the manifest's explicit interpretation of each chronologically ordered API operation.",
  )

  const publishedCount = state.stageWorks.filter(
    (work) => work.isPublished,
  ).length
  const draftCount = state.stageWorks.filter(
    (work) => !work.isPublished && Boolean(work.draftContent.trim()),
  ).length
  const snapshotCount = state.stageWorks.reduce(
    (sum, work) => sum + work.snapshots.length,
    0,
  )
  add(
    "published-and-draft-counts",
    "Published, draft, and snapshot totals are exact",
    {
      published: PBL_MAIN_ACTIVITY_EXPECTED_COUNTS.publishedStageWorks,
      drafts: PBL_MAIN_ACTIVITY_EXPECTED_COUNTS.draftStageWorks,
      snapshots: PBL_MAIN_ACTIVITY_EXPECTED_COUNTS.stageWorkSnapshots,
    },
    {
      published: publishedCount,
      drafts: draftCount,
      snapshots: snapshotCount,
    },
    publishedCount ===
      PBL_MAIN_ACTIVITY_EXPECTED_COUNTS.publishedStageWorks &&
      draftCount === PBL_MAIN_ACTIVITY_EXPECTED_COUNTS.draftStageWorks &&
      snapshotCount ===
        PBL_MAIN_ACTIVITY_EXPECTED_COUNTS.stageWorkSnapshots,
    "global",
  )
  add(
    "showcase-visibility",
    "Only published works have public content and all drafts remain team-only",
    true,
    state.stageWorks.every((work) =>
      work.isPublished
        ? Boolean(work.publicContent?.trim())
        : work.publicContent === null && work.publishedAt === null,
    ),
    state.stageWorks.every((work) =>
      work.isPublished
        ? Boolean(work.publicContent?.trim())
        : work.publicContent === null && work.publishedAt === null,
    ),
    "visibility",
  )

  const expectedDiscussions = buildExpectedDiscussions(referenceTime)
  const actualDiscussions = state.discussions
    .map((post) => ({
      teamName: post.group?.name ?? null,
      stageOrder: post.stage?.order ?? null,
      authorEmail: post.author.email,
      title: post.title,
      content: post.content,
      createdAt: post.createdAt.toISOString(),
      attachmentUrl: post.attachmentUrl,
      attachmentName: post.attachmentName,
    }))
    .sort((a, b) =>
      `${a.teamName}|${a.stageOrder}|${a.title}`.localeCompare(
        `${b.teamName}|${b.stageOrder}|${b.title}`,
      ),
    )
  const expectedDiscussionShapes = expectedDiscussions
    .map((post) => ({
      teamName: post.teamName,
      stageOrder: post.stageOrder,
      authorEmail: post.authorEmail,
      title: post.title,
      content: post.content,
      createdAt: post.createdAt,
      attachmentUrl: null,
      attachmentName: null,
    }))
    .sort((a, b) =>
      `${a.teamName}|${a.stageOrder}|${a.title}`.localeCompare(
        `${b.teamName}|${b.stageOrder}|${b.title}`,
      ),
    )
  add(
    "discussion-shapes",
    "All 56 internal discussions and their author distribution match configuration",
    expectedDiscussionShapes,
    actualDiscussions,
    sameJson(actualDiscussions, expectedDiscussionShapes),
    "discussion",
  )
  const manifestAuthorPlan = PBL_MAIN_ACTIVITY_TEAMS.map((team) => ({
    teamNumber: team.number,
    discussionAuthors: expectedDiscussions
      .filter((post) => post.teamNumber === team.number)
      .map((post) => post.authorEmail),
    snapshotAuthors: expectedWorks
      .filter((work) => work.teamNumber === team.number)
      .flatMap((work) =>
        work.snapshots.map((snapshot) => snapshot.authorEmail),
      ),
    peerReviewAuthors: buildExpectedPeerEdges(referenceTime)
      .filter((edge) => edge.sourceTeamNumber === team.number)
      .map((edge) => edge.authorEmail),
  }))
  const actualManifestAuthorPlan =
    activityManifest?.teams.map((team) => ({
      teamNumber: team.number,
      discussionAuthors: team.discussionAuthors,
      snapshotAuthors: team.snapshotAuthors,
      peerReviewAuthors: team.peerReviewAuthors,
    })) ?? []
  add(
    "manifest-author-plan",
    "Manifest records the deterministic discussion, snapshot editor, and peer-review authors",
    manifestAuthorPlan,
    actualManifestAuthorPlan,
    sameJson(actualManifestAuthorPlan, manifestAuthorPlan),
    "manifest",
  )
  add(
    "discussion-secondary-activity",
    "No discussion replies or discussion likes were added",
    {
      replies: 0,
      postLikes: 0,
      replyLikes: 0,
    },
    {
      replies: state.discussionReplies.length,
      postLikes: state.discussionPostLikes.length,
      replyLikes: state.discussionReplyLikes.length,
    },
    state.discussionReplies.length === 0 &&
      state.discussionPostLikes.length === 0 &&
      state.discussionReplyLikes.length === 0,
    "discussion",
  )

  const expectedEdges = buildExpectedPeerEdges(referenceTime)
  const allComments = state.stageWorks.flatMap((work) =>
    work.comments.map((comment) => ({ work, comment })),
  )
  const actualComments = allComments
    .map(({ work, comment }) => ({
      sourceTeamName: comment.group?.name ?? null,
      targetTeamName: work.group.name,
      targetStageOrder: work.stage.order,
      authorEmail: comment.author.email,
      parentId: comment.parentId,
      content: comment.content,
      createdAt: comment.createdAt.toISOString(),
      targetPublished: work.isPublished,
    }))
    .sort((a, b) =>
      `${a.sourceTeamName}|${a.targetTeamName}`.localeCompare(
        `${b.sourceTeamName}|${b.targetTeamName}`,
      ),
    )
  const expectedComments = expectedEdges
    .map((edge) => ({
      sourceTeamName: edge.sourceTeamName,
      targetTeamName: edge.targetTeamName,
      targetStageOrder: edge.targetStageOrder,
      authorEmail: edge.authorEmail,
      parentId: null,
      content: edge.content,
      createdAt: edge.createdAt,
      targetPublished: true,
    }))
    .sort((a, b) =>
      `${a.sourceTeamName}|${a.targetTeamName}`.localeCompare(
        `${b.sourceTeamName}|${b.targetTeamName}`,
      ),
    )
  add(
    "peer-comment-edges",
    "All peer comments match the fixed non-self review graph and target latest published work",
    expectedComments,
    actualComments,
    sameJson(actualComments, expectedComments),
    "peer-review",
  )

  const allWorkLikes = state.stageWorks.flatMap((work) =>
    work.likes.map((like) => ({ work, like })),
  )
  const actualLikes = allWorkLikes
    .map(({ work, like }) => ({
      targetTeamName: work.group.name,
      targetStageOrder: work.stage.order,
      userEmail: like.user.email,
      createdAt: like.createdAt.toISOString(),
      targetPublished: work.isPublished,
    }))
    .sort((a, b) =>
      `${a.userEmail}|${a.targetTeamName}`.localeCompare(
        `${b.userEmail}|${b.targetTeamName}`,
      ),
    )
  const expectedLikes = expectedEdges
    .map((edge) => ({
      targetTeamName: edge.targetTeamName,
      targetStageOrder: edge.targetStageOrder,
      userEmail: edge.likeUserEmail,
      createdAt: edge.createdAt,
      targetPublished: true,
    }))
    .sort((a, b) =>
      `${a.userEmail}|${a.targetTeamName}`.localeCompare(
        `${b.userEmail}|${b.targetTeamName}`,
      ),
    )
  add(
    "peer-like-edges",
    "All peer likes match the fixed graph and StageWorkLike uniqueness semantics",
    expectedLikes,
    actualLikes,
    sameJson(actualLikes, expectedLikes),
    "peer-review",
  )
  add(
    "no-self-review",
    "No comment or like comes from the target team",
    true,
    expectedEdges.every(
      (edge) => edge.sourceTeamNumber !== edge.targetTeamNumber,
    ) &&
      allComments.every(
        ({ work, comment }) =>
          comment.groupId !== null &&
          comment.groupId !== work.groupId,
      ) &&
      allWorkLikes.every(({ work, like }) => {
        const member = groups
          .find((group) => group.id === work.groupId)
          ?.memberships.some(
            (membership) => membership.userId === like.userId,
          )
        return !member
      }),
    expectedEdges.every(
      (edge) => edge.sourceTeamNumber !== edge.targetTeamNumber,
    ) &&
      allComments.every(
        ({ work, comment }) =>
          comment.groupId !== null &&
          comment.groupId !== work.groupId,
      ) &&
      allWorkLikes.every(({ work, like }) => {
        const member = groups
          .find((group) => group.id === work.groupId)
          ?.memberships.some(
            (membership) => membership.userId === like.userId,
          )
        return !member
      }),
    "peer-review",
  )
  add(
    "no-comment-likes",
    "No StageWorkCommentLike rows were added",
    0,
    state.stageWorkCommentLikes.length,
    state.stageWorkCommentLikes.length === 0,
    "peer-review",
  )
  const formalMemberIds = new Set(
    groups.flatMap((group) =>
      group.memberships.map((membership) => membership.userId),
    ),
  )
  const activityAuthorRows = [
    ...state.discussions.map((post) => ({
      kind: "discussion",
      userId: post.authorId,
      email: post.author.email,
    })),
    ...state.stageWorks.flatMap((work) =>
      work.snapshots.map((snapshot) => ({
        kind: "snapshot",
        userId: snapshot.createdById,
        email: snapshot.createdBy.email,
      })),
    ),
    ...allComments.map(({ comment }) => ({
      kind: "peer-comment",
      userId: comment.authorId,
      email: comment.author.email,
    })),
    ...allWorkLikes.map(({ like }) => ({
      kind: "peer-like",
      userId: like.userId,
      email: like.user.email,
    })),
  ]
  const invalidAuthors = activityAuthorRows.filter(
    (author) =>
      !formalMemberIds.has(author.userId) ||
      author.email === "pbl.student050@example.com",
  )
  add(
    "formal-member-authors",
    "Every student activity author is a formal member and student050 authors nothing",
    [],
    invalidAuthors,
    invalidAuthors.length === 0,
    "authors",
  )

  const expectedFeedback = buildExpectedFeedback(referenceTime)
  const actualFeedback = state.interventions
    .map((item) => ({
      teamName: item.group.name,
      stageOrder: item.stage?.order ?? null,
      kind: item.stageId ? "stage" : "team",
      teacherEmail: item.teacher.email,
      content: item.content,
      createdAt: item.createdAt.toISOString(),
      linkUrl: item.linkUrl,
      attachmentUrl: item.attachmentUrl,
      attachmentName: item.attachmentName,
    }))
    .sort((a, b) =>
      `${a.teamName}|${a.stageOrder ?? 99}`.localeCompare(
        `${b.teamName}|${b.stageOrder ?? 99}`,
      ),
    )
  const expectedFeedbackShapes = expectedFeedback
    .map((item) => ({
      teamName: item.teamName,
      stageOrder: item.stageOrder,
      kind: item.kind,
      teacherEmail: "pbl.teacher@example.com",
      content: item.content,
      createdAt: item.createdAt,
      linkUrl: null,
      attachmentUrl: null,
      attachmentName: null,
    }))
    .sort((a, b) =>
      `${a.teamName}|${a.stageOrder ?? 99}`.localeCompare(
        `${b.teamName}|${b.stageOrder ?? 99}`,
      ),
    )
  add(
    "feedback-shapes",
    "Thirty stage-specific and one Team06 team-level feedback records match configuration",
    expectedFeedbackShapes,
    actualFeedback,
    sameJson(actualFeedback, expectedFeedbackShapes),
    "feedback",
  )

  const team06 = groupByName.get("PBL Scenario Team 06")
  const team06Leader = team06?.memberships.find(
    (membership) => membership.isLeader,
  )
  const actualNotifications = state.notifications.map((notification) => ({
    userEmail: notification.user.email,
    type: notification.type,
    title: notification.title,
    message: notification.message,
    projectId: notification.projectId,
    groupId: notification.groupId,
    stageId: notification.stageId,
    interventionId: notification.interventionId,
    source: notification.source,
    createdAt: notification.createdAt.toISOString(),
    readAt: notification.readAt?.toISOString() ?? null,
    read: notification.readAt !== null,
  }))
  const expectedNotificationShapes = expectedFeedback.flatMap((feedback) => {
    const group = groupByName.get(feedback.teamName)
    const intervention = state.interventions.find(
      (candidate) =>
        candidate.group.name === feedback.teamName &&
        (candidate.stage?.order ?? null) === feedback.stageOrder &&
        candidate.content === feedback.content,
    )
    const stage =
      feedback.stageOrder === null
        ? null
        : project?.stages.find(
            (candidate) => candidate.order === feedback.stageOrder,
          )
    const leader = group?.memberships.find(
      (membership) => membership.isLeader,
    )
    return (
      group?.memberships.map((membership) => ({
        userEmail: membership.user.email,
        type: "TEACHER_INTERVENTION",
        title:
          feedback.kind === "stage"
            ? STAGE_FEEDBACK_NOTIFICATION.title
            : TEAM06_REMINDER.title,
        message: feedback.content,
        projectId: project?.id ?? null,
        groupId: group.id,
        stageId: stage?.id ?? null,
        interventionId: intervention?.id ?? null,
        source: [
          PBL_MAIN_COURSE.name,
          PBL_MAIN_PROJECT.name,
          feedback.stageName,
        ]
          .filter(Boolean)
          .join(" - "),
        createdAt: feedback.createdAt,
        readAt:
          feedback.kind === "team" &&
          membership.userId === leader?.userId
            ? null
            : new Date(
                new Date(feedback.createdAt).getTime() + 60_000,
              ).toISOString(),
      })) ?? []
    )
  })
  const notificationSortKey = (item: {
    groupId: string | null
    stageId: string | null
    interventionId: string | null
    userEmail: string
  }) =>
    `${item.groupId}|${item.stageId ?? "team"}|${item.interventionId}|${item.userEmail}`
  expectedNotificationShapes.sort((a, b) =>
    notificationSortKey(a).localeCompare(notificationSortKey(b)),
  )
  const strictActualNotificationShapes = actualNotifications
    .map(({ read: _read, ...notification }) => notification)
    .sort((a, b) =>
      notificationSortKey(a).localeCompare(notificationSortKey(b)),
    )
  add(
    "feedback-notification-shapes",
    "Every stage and team-level feedback creates one notification per formal team member with deterministic links, times, and read state",
    expectedNotificationShapes,
    strictActualNotificationShapes,
    sameJson(strictActualNotificationShapes, expectedNotificationShapes),
    "notifications",
  )
  const stageFeedbackNotifications = state.notifications.filter(
    (notification) =>
      notification.intervention &&
      notification.intervention.stageId !== null,
  )
  const teamLevelFeedbackNotifications = state.notifications.filter(
    (notification) =>
      notification.intervention &&
      notification.intervention.stageId === null,
  )
  add(
    "feedback-notification-counts",
    "Stage feedback creates 149 notifications and the Team06 team reminder creates five",
    {
      stageFeedbackNotifications:
        PBL_MAIN_ACTIVITY_EXPECTED_COUNTS.stageFeedbackNotifications,
      teamLevelFeedbackNotifications:
        PBL_MAIN_ACTIVITY_EXPECTED_COUNTS.teamLevelFeedbackNotifications,
      total: PBL_MAIN_ACTIVITY_EXPECTED_COUNTS.feedbackNotifications,
    },
    {
      stageFeedbackNotifications: stageFeedbackNotifications.length,
      teamLevelFeedbackNotifications:
        teamLevelFeedbackNotifications.length,
      total: state.notifications.length,
    },
    stageFeedbackNotifications.length ===
      PBL_MAIN_ACTIVITY_EXPECTED_COUNTS.stageFeedbackNotifications &&
      teamLevelFeedbackNotifications.length ===
        PBL_MAIN_ACTIVITY_EXPECTED_COUNTS.teamLevelFeedbackNotifications &&
      state.notifications.length ===
        PBL_MAIN_ACTIVITY_EXPECTED_COUNTS.feedbackNotifications,
    "notifications",
    "The real intervention API creates notifications for all selected/default group recipients for both stage-specific and team-level feedback.",
  )
  const unread = state.notifications.filter(
    (notification) => notification.readAt === null,
  )
  add(
    "team06-unread-notification",
    "Only the Team06 leader's feedback notification is unread",
    team06Leader?.user.email ?? null,
    unread.map((notification) => notification.user.email),
    unread.length === 1 &&
      unread[0].userId === team06Leader?.userId,
    "notifications",
  )

  const descriptors = buildActivityAttachments()
  const uploadByStorageKey = new Map(
    state.uploads.map((upload) => [upload.storageKey, upload]),
  )
  const uploadMismatches = descriptors.flatMap((descriptor) => {
    const upload = uploadByStorageKey.get(descriptor.storageKey)
    const expectedWork = expectedWorks.find(
      (work) =>
        work.teamNumber === descriptor.teamNumber &&
        work.stageOrder === descriptor.stageOrder,
    )
    const expectedOwner = expectedWork?.snapshots[0]?.authorEmail ?? null
    if (
      upload &&
      upload.originalName === descriptor.filename &&
      upload.mimeType === descriptor.mimeType &&
      upload.size === descriptor.size &&
      upload.url === descriptor.url &&
      upload.user.email === expectedOwner
    ) {
      return []
    }
    return [
      {
        storageKey: descriptor.storageKey,
        expectedOwner,
        actual: upload
          ? {
              originalName: upload.originalName,
              mimeType: upload.mimeType,
              size: upload.size,
              url: upload.url,
              owner: upload.user.email,
            }
          : null,
      },
    ]
  })
  add(
    "upload-records",
    "Thirty Upload records use the requested URL and upload-response fields",
    [],
    uploadMismatches,
    uploadMismatches.length === 0 &&
      state.uploads.length === descriptors.length,
    "attachments",
  )

  const fileInspection = await inspectAttachmentFiles()
  const unexpectedFiles = await unexpectedAttachmentEntries()
  const fileProblems = [
    ...fileInspection
      .filter((item) => item.status !== "matching")
      .map((item) => ({
        filename: item.descriptor.filename,
        status: item.status,
        reason: item.reason,
      })),
    ...unexpectedFiles.map((entry) => ({
      filename: entry.name,
      status: "unexpected" as const,
      reason: `Unexpected ${entry.kind} in the scenario attachment directory`,
    })),
  ]
  add(
    "attachment-files",
    "All attachment files exist with configured size and SHA-256",
    [],
    fileProblems,
    fileProblems.length === 0,
    "attachments",
  )

  const manifestAttachmentProblems = descriptors.flatMap((descriptor) => {
    const row = activityManifest?.attachments.find(
      (item) => item.storageKey === descriptor.storageKey,
    )
    return row &&
      row.sha256 === descriptor.sha256 &&
      row.size === descriptor.size &&
      row.url === descriptor.url
      ? []
      : [descriptor.storageKey]
  })
  add(
    "manifest-attachment-hashes",
    "Manifest records every attachment URL, size, and SHA-256",
    [],
    manifestAttachmentProblems,
    manifestAttachmentProblems.length === 0 &&
      activityManifest?.attachments.length === descriptors.length,
    "attachments",
  )

  if (baseManifest) {
    const preserved = await db.course.findMany({
      where: {
        id: {
          in: baseManifest.preservedExistingCourses.map(
            (course) => course.id,
          ),
        },
      },
      select: {
        id: true,
        name: true,
        teacherId: true,
        inviteCode: true,
      },
    })
    const byId = new Map(preserved.map((course) => [course.id, course]))
    const changed = baseManifest.preservedExistingCourses.filter(
      (expected) => {
        const actual = byId.get(expected.id)
        return (
          !actual ||
          actual.name !== expected.name ||
          actual.teacherId !== expected.teacherId ||
          actual.inviteCode !== expected.inviteCode
        )
      },
    )
    add(
      "preserved-existing-courses",
      "All pre-scenario courses remain unchanged",
      [],
      changed.map((course) => ({ id: course.id, name: course.name })),
      changed.length === 0,
      "base",
    )
  }

  const actualCounts = {
    publishedStageWorks: publishedCount,
    draftStageWorks: draftCount,
    totalStageWorks: state.stageWorks.length,
    stageWorkSnapshots: snapshotCount,
    discussionPosts: state.discussions.length,
    discussionReplies: state.discussionReplies.length,
    discussionPostLikes: state.discussionPostLikes.length,
    discussionReplyLikes: state.discussionReplyLikes.length,
    attachments: state.stageWorks.filter(
      (work) => work.attachmentUrl !== null,
    ).length,
    uploadRecords: state.uploads.length,
    peerReviewComments: allComments.length,
    peerReviewLikes: allWorkLikes.length,
    stageWorkCommentLikes: state.stageWorkCommentLikes.length,
    stageFeedback: state.interventions.filter(
      (item) => item.stageId !== null,
    ).length,
    teamLevelFeedback: state.interventions.filter(
      (item) => item.stageId === null,
    ).length,
    teacherInterventions: state.interventions.length,
    stageFeedbackNotifications: stageFeedbackNotifications.length,
    teamLevelFeedbackNotifications:
      teamLevelFeedbackNotifications.length,
    feedbackNotifications: state.notifications.length,
    unreadFeedbackNotifications: unread.length,
    completedTeams: groups.filter(
      (group) => group.projectCompletedAt !== null,
    ).length,
    inProgressTeams: groups.filter(
      (group) => group.healthStatus === "WATCH",
    ).length,
    atRiskTeams: groups.filter(
      (group) => group.healthStatus === "AT_RISK",
    ).length,
    completedStages: state.stageWorks.filter(
      (work) => work.status === "COMPLETED",
    ).length,
  }
  add(
    "global-counts",
    "Every global activity count exactly matches configuration",
    PBL_MAIN_ACTIVITY_EXPECTED_COUNTS,
    actualCounts,
    sameJson(actualCounts, PBL_MAIN_ACTIVITY_EXPECTED_COUNTS),
    "global",
  )

  const expectedAggregates = buildExpectedAggregates(referenceTime)
  add(
    "stage-rates",
    "Stage entry and completion percentages match monitor formulas",
    [
      { order: 1, entered: 100, completed: 100 },
      { order: 2, entered: 90, completed: 90 },
      { order: 3, entered: 80, completed: 80 },
      { order: 4, entered: 80, completed: 60 },
      { order: 5, entered: 60, completed: 40 },
    ],
    expectedAggregates.stageAggregates.map((stage) => ({
      order: stage.order,
      entered: stage.groupsEnteredPercent,
      completed: stage.completionPercent,
    })),
    sameJson(
      expectedAggregates.stageAggregates.map((stage) => ({
        order: stage.order,
        entered: stage.groupsEnteredPercent,
        completed: stage.completionPercent,
      })),
      [
        { order: 1, entered: 100, completed: 100 },
        { order: 2, entered: 90, completed: 90 },
        { order: 3, entered: 80, completed: 80 },
        { order: 4, entered: 80, completed: 60 },
        { order: 5, entered: 60, completed: 40 },
      ],
    ),
    "aggregates",
  )
  const monitorTierRank = (status: string) =>
    status === "danger" ? 0 : status === "warning" ? 1 : 2
  const riskQueueOrderingValid =
    expectedAggregates.teacherDashboard.riskQueue.every(
      (item, index, rows) => {
        if (index === 0) return true
        const previous = rows[index - 1]
        const previousTier = monitorTierRank(previous.priority)
        const currentTier = monitorTierRank(item.priority)
        return (
          previousTier < currentTier ||
          (previousTier === currentTier &&
            previous.lastUpdateDays >= item.lastUpdateDays)
        )
      },
    )
  add(
    "risk-queue-ordering-semantics",
    "Risk queue validates tier and floored inactive-day ordering without imposing a tie order",
    true,
    riskQueueOrderingValid,
    riskQueueOrderingValid,
    "aggregates",
    "Danger precedes warning, warning precedes normal, and floored inactive days descend within a tier. Equal tier/day rows may appear in any order.",
  )
  const contentScoreOrderingValid =
    expectedAggregates.showcaseAnalytics.contentLeaderboard.every(
      (item, index, rows) =>
        index === 0 || rows[index - 1].score >= item.score,
    )
  const studentScoreOrderingValid =
    expectedAggregates.showcaseAnalytics.studentLeaderboard.every(
      (item, index, rows) =>
        index === 0 || rows[index - 1].score >= item.score,
    )
  add(
    "leaderboard-ordering-semantics",
    "Content and student leaderboards validate descending scores without imposing a tie order",
    { contentScoreOrderingValid: true, studentScoreOrderingValid: true },
    { contentScoreOrderingValid, studentScoreOrderingValid },
    contentScoreOrderingValid && studentScoreOrderingValid,
    "aggregates",
    "Email and team/stage fallbacks produce reportRank only for deterministic CSV and paper output; they are not API pass conditions.",
  )
  const activeAndDangerTeams = expectedAggregates.teamAggregates
    .filter(
      (team) =>
        team.targetLastActiveHours <= 7 * 24 &&
        team.updateStatus === "danger",
    )
    .map((team) => team.number)
  const dashboardMetricSemantics = {
    activeTeamsWithinSevenDays:
      expectedAggregates.teacherDashboard.activeGroupsWithinSevenDays,
    teamsNeedingAttention:
      expectedAggregates.teacherDashboard.groupsNeedingAttention,
    projectCardActiveGroups:
      expectedAggregates.teacherDashboard.projectCardNormalGroups,
    totalGroups: expectedAggregates.teacherDashboard.totalGroups,
    activeAndNeedsAttentionTeamNumbers: activeAndDangerTeams,
    activeTeamsAreNotNormalTeams: true,
  }
  const expectedDashboardMetricSemantics = {
    activeTeamsWithinSevenDays: 10,
    teamsNeedingAttention: 2,
    projectCardActiveGroups: 4,
    totalGroups: 10,
    activeAndNeedsAttentionTeamNumbers: [9, 10],
    activeTeamsAreNotNormalTeams: true,
  }
  add(
    "teacher-dashboard-team-metric-semantics",
    "Teacher dashboard keeps seven-day activity, danger attention, and normal project-card groups as distinct metrics",
    expectedDashboardMetricSemantics,
    dashboardMetricSemantics,
    sameJson(
      dashboardMetricSemantics,
      expectedDashboardMetricSemantics,
    ),
    "aggregates",
    "Active teams are not normal teams. Seven-day activity and danger status may overlap; this scenario must never report active groups as 8.",
  )

  return checks
}

export function activityDriftReport(checks: ActivityCheck[]) {
  return {
    scenarioId: PBL_MAIN_SCENARIO_ID,
    status: "drift",
    message:
      "Activity data exists but does not exactly match the deterministic activity configuration. No database or attachment writes were attempted.",
    drift: failedChecks(checks),
  }
}

function requiredValue<T>(value: T | null | undefined, label: string): T {
  if (value === null || value === undefined) {
    throw new Error(`Missing required activity manifest value: ${label}`)
  }
  return value
}

export function buildActivityManifest(
  state: ActivityState,
  referenceTime: string,
  databaseAction: ActivityManifest["databaseAction"],
  baseManifest: ScenarioManifest,
): ActivityManifest {
  const project = requiredValue(state.base.project, "project")
  const expectedWorks = buildExpectedStageWorks(referenceTime)
  const expectedDiscussions = buildExpectedDiscussions(referenceTime)
  const expectedEdges = buildExpectedPeerEdges(referenceTime)
  const expectedFeedback = buildExpectedFeedback(referenceTime)
  const descriptors = buildActivityAttachments()
  const groupByName = new Map(
    project.groups.map((group) => [group.name, group]),
  )
  const workByKey = new Map(
    state.stageWorks.map((work) => [
      `${work.group.name}|${work.stage.order}`,
      work,
    ]),
  )

  return {
    scenarioId: PBL_MAIN_SCENARIO_ID,
    activityVersion: PBL_MAIN_ACTIVITY_VERSION,
    referenceTime,
    generatedAt: new Date().toISOString(),
    databaseAction,
    baseManifestScenarioId: baseManifest.scenarioId,
    project: {
      id: project.id,
      name: project.name,
      status: project.status,
    },
    teams: PBL_MAIN_ACTIVITY_TEAMS.map((team) => {
      const group = requiredValue(groupByName.get(team.name), team.name)
      const groupWorks = state.stageWorks.filter(
        (work) => work.group.id === group.id,
      )
      const resolvedActivity = resolveGroupActivityAt(group, groupWorks)
      const discussionAuthors = expectedDiscussions
        .filter((post) => post.teamNumber === team.number)
        .map((post) => post.authorEmail)
      const snapshotAuthors = expectedWorks
        .filter((work) => work.teamNumber === team.number)
        .flatMap((work) =>
          work.snapshots.map((snapshot) => snapshot.authorEmail),
        )
      const peerReviewAuthors = expectedEdges
        .filter((edge) => edge.sourceTeamNumber === team.number)
        .map((edge) => edge.authorEmail)
      return {
        id: group.id,
        number: team.number,
        name: team.name,
        topic: team.topic,
        target: team.target,
        configuredLastActivityAt: teamLastActivityAt(
          referenceTime,
          team,
        ).toISOString(),
        resolvedActivityAt:
          resolvedActivity.resolvedActivityAt.toISOString(),
        resolvedActivitySource:
          resolvedActivity.resolvedActivitySource,
        expectedMonitorStatus: updateStatusFromHours(
          team.target.targetLastActiveHours,
        ),
        healthStatus: group.healthStatus,
        projectCompletedAt:
          group.projectCompletedAt?.toISOString() ?? null,
        discussionAuthors,
        snapshotAuthors,
        peerReviewAuthors,
      }
    }),
    stageWorks: expectedWorks.map((expected) => {
      const work = requiredValue(
        workByKey.get(`${expected.teamName}|${expected.stageOrder}`),
        `${expected.teamName} stage ${expected.stageOrder}`,
      )
      return {
        id: work.id,
        teamNumber: expected.teamNumber,
        stageOrder: expected.stageOrder,
        status: work.status,
        isPublished: work.isPublished,
        snapshots: work.snapshots.map((snapshot, index) => ({
          id: snapshot.id,
          action: requiredValue(
            expected.snapshots[index]?.action,
            `${expected.teamName} stage ${expected.stageOrder} snapshot action ${index + 1}`,
          ),
          content: snapshot.content,
          createdById: snapshot.createdById,
          createdByEmail: snapshot.createdBy.email,
          createdAt: snapshot.createdAt.toISOString(),
        })),
      }
    }),
    discussions: expectedDiscussions.map((expected) => {
      const post = requiredValue(
        state.discussions.find(
          (candidate) =>
            candidate.group?.name === expected.teamName &&
            candidate.stage?.order === expected.stageOrder &&
            candidate.title === expected.title &&
            candidate.content === expected.content,
        ),
        expected.title,
      )
      return {
        id: post.id,
        teamNumber: expected.teamNumber,
        stageOrder: expected.stageOrder,
        authorEmail: expected.authorEmail,
      }
    }),
    peerReviewEdges: expectedEdges.map((expected) => {
      const targetWork = requiredValue(
        workByKey.get(
          `${expected.targetTeamName}|${expected.targetStageOrder}`,
        ),
        `peer target ${expected.targetTeamName}`,
      )
      const comment = requiredValue(
        targetWork.comments.find(
          (candidate) =>
            candidate.group?.name === expected.sourceTeamName &&
            candidate.author.email === expected.authorEmail &&
            candidate.content === expected.content,
        ),
        `peer comment edge ${expected.edgeNumber}`,
      )
      const like = requiredValue(
        targetWork.likes.find(
          (candidate) =>
            candidate.user.email === expected.likeUserEmail,
        ),
        `peer like edge ${expected.edgeNumber}`,
      )
      return {
        edgeNumber: expected.edgeNumber,
        commentId: comment.id,
        likeId: like.id,
        sourceTeamNumber: expected.sourceTeamNumber,
        targetTeamNumber: expected.targetTeamNumber,
        targetStageOrder: expected.targetStageOrder,
        authorEmail: expected.authorEmail,
        likeUserEmail: expected.likeUserEmail,
      }
    }),
    feedback: expectedFeedback.map((expected) => {
      const intervention = requiredValue(
        state.interventions.find(
          (candidate) =>
            candidate.group.name === expected.teamName &&
            (candidate.stage?.order ?? null) === expected.stageOrder &&
            candidate.content === expected.content,
        ),
        `${expected.teamName} feedback ${expected.stageOrder ?? "team"}`,
      )
      return {
        id: intervention.id,
        teamNumber: expected.teamNumber,
        stageOrder: expected.stageOrder,
        kind: expected.kind,
      }
    }),
    notifications: state.notifications.map((notification) => ({
      id: notification.id,
      userEmail: notification.user.email,
      interventionId: notification.interventionId,
      readAt: notification.readAt?.toISOString() ?? null,
    })),
    attachments: descriptors.map((descriptor) => {
      const upload = requiredValue(
        state.uploads.find(
          (candidate) =>
            candidate.storageKey === descriptor.storageKey,
        ),
        descriptor.storageKey,
      )
      return {
        uploadId: upload.id,
        teamNumber: descriptor.teamNumber,
        stageOrder: descriptor.stageOrder,
        storageKey: descriptor.storageKey,
        originalName: descriptor.filename,
        mimeType: descriptor.mimeType,
        url: descriptor.url,
        size: descriptor.size,
        sha256: descriptor.sha256,
      }
    }),
    expectedCounts: PBL_MAIN_ACTIVITY_EXPECTED_COUNTS,
    preservedExistingCourses: baseManifest.preservedExistingCourses,
  }
}

export async function loadActivityManifest(): Promise<ActivityManifest | null> {
  try {
    const content = await readFile(ACTIVITY_MANIFEST_PATH, "utf8")
    return JSON.parse(content) as ActivityManifest
  } catch (error) {
    const code =
      typeof error === "object" && error && "code" in error
        ? String(error.code)
        : null
    if (code === "ENOENT") return null
    throw error
  }
}

export function activityValidationMarkdown(
  generatedAt: string,
  checks: ActivityCheck[],
  expectedAggregates: ReturnType<typeof buildExpectedAggregates>,
) {
  const failures = failedChecks(checks)
  const lines = [
    "# PBL Main Activity Validation",
    "",
    `- Scenario: \`${PBL_MAIN_SCENARIO_ID}\``,
    `- Reference time: ${expectedAggregates.referenceTime}`,
    `- Generated: ${generatedAt}`,
    `- Result: ${failures.length === 0 ? "PASS" : "FAIL"}`,
    `- Checks: ${checks.length}`,
    `- Passed: ${checks.length - failures.length}`,
    `- Failed: ${failures.length}`,
    "",
    "## Teacher dashboard metric semantics",
    "",
    `- Active teams (resolved activity within seven days): ${expectedAggregates.teacherDashboard.activeGroupsWithinSevenDays}. This is not the number of normal teams.`,
    `- Teams needing attention (danger): ${expectedAggregates.teacherDashboard.groupsNeedingAttention}.`,
    `- Project card activeGroups (normal): ${expectedAggregates.teacherDashboard.projectCardNormalGroups}/${expectedAggregates.teacherDashboard.totalGroups}.`,
    "- Team09 and Team10 are both active within seven days and danger; the two statistics intentionally overlap.",
    "- The scenario must not describe active groups as 8.",
    "",
    "## Ordering semantics",
    "",
    "- Risk queue: danger before warning before normal; within a tier, floored inactive days descend; equal tier/day rows may appear in any order.",
    "- Content and student leaderboards: scores descend; equal-score rows may appear in any order.",
    "- Email and team/stage fallback order is report-only and is not an API pass condition.",
    "",
    "## Checks",
    "",
    "| Result | Scope | Rule |",
    "| --- | --- | --- |",
    ...checks.map(
      (check) =>
        `| ${check.passed ? "PASS" : "FAIL"} | ${check.scope ?? "general"} | ${check.label.replaceAll("|", "\\|")} |`,
    ),
    "",
    "## Team summary",
    "",
    "| Team | Completed | Published | Drafts | Snapshots | Discussions | Sent | Received | Feedback | Update |",
    "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |",
    ...expectedAggregates.teamAggregates.map(
      (team) =>
        `| ${team.name} | ${team.completedStages} | ${team.publishedStageWorks} | ${team.draftStageWorks} | ${team.snapshots} | ${team.discussionPosts} | ${team.peerReviewsSent} | ${team.peerReviewsReceived} | ${team.stageFeedback + team.teamLevelFeedback} | ${team.updateStatus} |`,
    ),
    "",
    "## Stage rates",
    "",
    "| Stage | Entered | Completed |",
    "| --- | ---: | ---: |",
    ...expectedAggregates.stageAggregates.map(
      (stage) =>
        `| ${stage.name} | ${stage.groupsEnteredPercent}% | ${stage.completionPercent}% |`,
    ),
  ]
  return lines.join("\n")
}
