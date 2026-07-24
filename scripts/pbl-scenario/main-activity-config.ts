import {
  PBL_MAIN_STAGES,
  PBL_MAIN_TEAMS,
  type TeamTarget,
} from "./main-config"

export const PBL_MAIN_ACTIVITY_VERSION = 1
export const PBL_MAIN_ACTIVITY_UPLOAD_PREFIX = "pbl-main-v1/"
export const PBL_MAIN_ACTIVITY_UPLOAD_DIRECTORY = "public/uploads/pbl-main-v1"

export type StoredGroupHealth = "HEALTHY" | "WATCH" | "AT_RISK"

export type TeamActivityPlan = {
  number: number
  name: string
  topic: string
  target: TeamTarget
  completedStageOrders: readonly number[]
  draftStageOrder: number | null
  expectedSnapshotCount: number
  discussionCountsByStage: Readonly<Record<number, number>>
  attachmentStageOrders: readonly number[]
  feedbackStageOrders: readonly number[]
  teamLevelFeedbackCount: number
  storedHealthStatus: StoredGroupHealth
  projectCompleted: boolean
}

const TEAM_TOPICS = [
  "Energy-aware classroom scheduling",
  "Smart waste sorting",
  "Campus water leak detection",
  "Low-carbon campus mobility",
  "Study-space occupancy monitoring",
  "Accessible campus navigation",
  "Laboratory energy monitoring",
  "Food-waste reduction",
  "Campus noise monitoring",
  "Bicycle parking safety",
] as const

const COMPLETED_STAGE_ORDERS: readonly (readonly number[])[] = [
  [1, 2, 3, 4, 5],
  [1, 2, 3, 4, 5],
  [1, 2, 3, 4, 5],
  [1, 2, 3, 4, 5],
  [1, 2, 3],
  [1, 2, 3],
  [1, 2, 3, 4],
  [1, 2, 3, 4],
  [1],
  [1, 2],
]

const DRAFT_STAGE_ORDERS: readonly (number | null)[] = [
  null,
  null,
  null,
  null,
  4,
  4,
  5,
  5,
  null,
  null,
]

const DISCUSSION_COUNTS: readonly Readonly<Record<number, number>>[] = [
  { 1: 2, 2: 2, 3: 2, 4: 2, 5: 2 },
  { 1: 2, 2: 2, 3: 2, 4: 2, 5: 2 },
  { 1: 2, 2: 2, 3: 2, 4: 2, 5: 2 },
  { 1: 2, 2: 2, 3: 2, 4: 2, 5: 2 },
  { 1: 1, 2: 1, 3: 1 },
  { 1: 1, 2: 1, 3: 1 },
  { 1: 1, 2: 1, 3: 1, 4: 1 },
  { 1: 1, 2: 1, 3: 1, 4: 1 },
  { 1: 1 },
  { 1: 1 },
]

const ATTACHMENT_STAGE_ORDERS: readonly (readonly number[])[] = [
  [1, 2, 3, 4, 5],
  [1, 2, 3, 4, 5],
  [1, 2, 3, 4, 5],
  [1, 2, 3, 4, 5],
  [1, 3],
  [1, 3],
  [2, 4],
  [2, 4],
  [1],
  [1],
]

const FEEDBACK_STAGE_ORDERS: readonly (readonly number[])[] = [
  [1, 2, 3, 4, 5],
  [1, 2, 3, 4, 5],
  [1, 2, 3, 4, 5],
  [1, 2, 3, 4, 5],
  [1, 3],
  [1, 3],
  [1, 4],
  [1, 4],
  [1],
  [2],
]

const STORED_HEALTH: readonly StoredGroupHealth[] = [
  "HEALTHY",
  "HEALTHY",
  "HEALTHY",
  "HEALTHY",
  "WATCH",
  "WATCH",
  "WATCH",
  "WATCH",
  "AT_RISK",
  "AT_RISK",
]

export const PBL_MAIN_ACTIVITY_TEAMS: readonly TeamActivityPlan[] =
  PBL_MAIN_TEAMS.map((team, index) => ({
    number: team.number,
    name: team.name,
    topic: TEAM_TOPICS[index],
    target: team.target,
    completedStageOrders: COMPLETED_STAGE_ORDERS[index],
    draftStageOrder: DRAFT_STAGE_ORDERS[index],
    expectedSnapshotCount:
      COMPLETED_STAGE_ORDERS[index].length * 3 +
      (DRAFT_STAGE_ORDERS[index] === null ? 0 : 1),
    discussionCountsByStage: DISCUSSION_COUNTS[index],
    attachmentStageOrders: ATTACHMENT_STAGE_ORDERS[index],
    feedbackStageOrders: FEEDBACK_STAGE_ORDERS[index],
    teamLevelFeedbackCount: team.number === 6 ? 1 : 0,
    storedHealthStatus: STORED_HEALTH[index],
    projectCompleted: team.number <= 4,
  }))

export type PeerReviewEdgePlan = {
  edgeNumber: number
  sourceTeamNumber: number
  targetTeamNumber: number
  sourceMemberIndex: number
}

const PEER_TARGETS: Readonly<Record<number, readonly number[]>> = {
  1: [2, 5, 9],
  2: [3, 6, 10],
  3: [4, 7, 5],
  4: [1, 8, 6],
  5: [1, 6],
  6: [2, 7],
  7: [3, 8],
  8: [4, 5],
  9: [],
  10: [],
}

const PEER_AUTHOR_INDEXES: Readonly<Record<number, readonly number[]>> = {
  1: [1, 1, 1],
  2: [1, 1, 2],
  3: [1, 2, 3],
  4: [1, 2, 3],
  5: [1, 2],
  6: [1, 2],
  7: [1, 2],
  8: [1, 2],
  9: [],
  10: [],
}

export const PBL_MAIN_PEER_REVIEW_EDGES: readonly PeerReviewEdgePlan[] =
  PBL_MAIN_ACTIVITY_TEAMS.flatMap((sourceTeam) =>
    (PEER_TARGETS[sourceTeam.number] ?? []).map((targetTeamNumber, index) => ({
      edgeNumber: 0,
      sourceTeamNumber: sourceTeam.number,
      targetTeamNumber,
      sourceMemberIndex:
        PEER_AUTHOR_INDEXES[sourceTeam.number]?.[index] ?? 1,
    })),
  ).map((edge, index) => ({ ...edge, edgeNumber: index + 1 }))

export const PBL_MAIN_ACTIVITY_EXPECTED_COUNTS = {
  publishedStageWorks: 37,
  draftStageWorks: 4,
  totalStageWorks: 41,
  stageWorkSnapshots: 115,
  discussionPosts: 56,
  discussionReplies: 0,
  discussionPostLikes: 0,
  discussionReplyLikes: 0,
  attachments: 30,
  uploadRecords: 30,
  peerReviewComments: 20,
  peerReviewLikes: 20,
  stageWorkCommentLikes: 0,
  stageFeedback: 30,
  teamLevelFeedback: 1,
  teacherInterventions: 31,
  stageFeedbackNotifications: 149,
  teamLevelFeedbackNotifications: 5,
  feedbackNotifications: 154,
  unreadFeedbackNotifications: 1,
  completedTeams: 4,
  inProgressTeams: 4,
  atRiskTeams: 2,
  completedStages: 37,
} as const

export const TEAM06_REMINDER = {
  title: "Instructor reminder",
  kind: "reminder",
} as const

export const STAGE_FEEDBACK_NOTIFICATION = {
  title: "Instructor feedback",
  kind: "intervention",
} as const

export function activityTeamByNumber(number: number) {
  const team = PBL_MAIN_ACTIVITY_TEAMS.find((candidate) => candidate.number === number)
  if (!team) throw new Error(`Unknown activity team number: ${number}`)
  return team
}

export function stageByOrder(order: number) {
  const stage = PBL_MAIN_STAGES.find((candidate) => candidate.order === order)
  if (!stage) throw new Error(`Unknown stage order: ${order}`)
  return stage
}

export function latestPublishedStageOrder(team: TeamActivityPlan) {
  return Math.max(...team.completedStageOrders)
}

export function discussionAuthorMemberIndex(
  team: TeamActivityPlan,
  discussionIndex: number,
) {
  if (team.number <= 4) return discussionIndex % 5
  if (team.number <= 8) return discussionIndex % 3
  return 0
}

export function snapshotAuthorMemberIndex(
  team: TeamActivityPlan,
  stageOrder: number,
) {
  if (team.number <= 4) return (stageOrder - 1) % 5
  if (team.number <= 8) return (stageOrder - 1) % 3
  return 0
}
