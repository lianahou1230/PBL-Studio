import { UserRole } from "@prisma/client"
import { prisma } from "@/lib/db"
import { COLLAB_HEALTH_LABEL, type CollabHealthLabel } from "@/lib/ui-labels"

export type CollaborationMetrics = {
  discussionPosts30d: number
  discussionReplies30d: number
  draftSnapshots7d: number
  stageWorkComments30d: number
  interventions30d: number
  publishedStages: number
  completedStages: number
  inactiveMemberCount: number
  score: number
  label: CollabHealthLabel
}

const MS_7D = 7 * 86_400_000
const MS_30D = 30 * 86_400_000

function clamp(n: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, n))
}

export function scoreFromMetrics(
  m: Omit<CollaborationMetrics, "score" | "label">,
  updateStatus: "normal" | "warning" | "danger",
): number {
  let score = 0
  score += clamp(m.discussionPosts30d * 5, 0, 28)
  score += clamp(m.discussionReplies30d * 2, 0, 28)
  score += clamp(m.draftSnapshots7d * 2, 0, 24)
  score += clamp(m.stageWorkComments30d * 2, 0, 20)
  score += clamp(m.publishedStages * 6, 0, 24)
  score += clamp(m.completedStages * 4, 0, 20)

  if (updateStatus === "danger") score = Math.min(score, 26)
  else if (updateStatus === "warning") score = Math.min(score, 48)

  return Math.round(clamp(score, 0, 100))
}

export function labelFromScore(score: number): CollaborationMetrics["label"] {
  if (score >= 42) return COLLAB_HEALTH_LABEL.strong
  if (score >= 18) return COLLAB_HEALTH_LABEL.moderate
  return COLLAB_HEALTH_LABEL.weak
}

/** Aggregate collaboration counters shared by monitor and export. */
export async function fetchCollaborationMetricsByGroup(
  projectId: string,
  groupIds: string[],
): Promise<
  Record<
    string,
    Omit<CollaborationMetrics, "score" | "label"> & {
      publishedStages: number
      completedStages: number
    }
  >
> {
  const empty = (): Omit<CollaborationMetrics, "score" | "label"> & {
    publishedStages: number
    completedStages: number
  } => ({
    discussionPosts30d: 0,
    discussionReplies30d: 0,
    draftSnapshots7d: 0,
    stageWorkComments30d: 0,
    interventions30d: 0,
    publishedStages: 0,
    completedStages: 0,
    inactiveMemberCount: 0,
  })

  const out: Record<string, ReturnType<typeof empty>> = {}
  for (const id of groupIds) out[id] = empty()
  if (groupIds.length === 0) return out

  const now = Date.now()
  const since7 = new Date(now - MS_7D)
  const since30 = new Date(now - MS_30D)

  const [posts30, replies30, snaps7, comments30, inv30, works, memberships] = await Promise.all([
    prisma.discussionPost.findMany({
      where: {
        projectId,
        groupId: { in: groupIds },
        createdAt: { gte: since30 },
        author: { role: UserRole.STUDENT },
      },
      select: { groupId: true },
    }),
    prisma.discussionReply.findMany({
      where: {
        createdAt: { gte: since30 },
        author: { role: UserRole.STUDENT },
        post: { projectId, groupId: { in: groupIds } },
      },
      select: { post: { select: { groupId: true } } },
    }),
    prisma.stageWorkSnapshot.findMany({
      where: { createdAt: { gte: since7 }, stageWork: { projectId, groupId: { in: groupIds } } },
      select: { stageWork: { select: { groupId: true } } },
    }),
    prisma.stageWorkComment.findMany({
      where: {
        parentId: null,
        createdAt: { gte: since30 },
        author: { role: UserRole.STUDENT },
        stageWork: { projectId, groupId: { in: groupIds } },
      },
      select: { stageWork: { select: { groupId: true } } },
    }),
    prisma.teacherIntervention.groupBy({
      by: ["groupId"],
      where: { projectId, groupId: { in: groupIds }, createdAt: { gte: since30 } },
      _count: { id: true },
    }),
    prisma.stageWork.findMany({
      where: { projectId, groupId: { in: groupIds } },
      select: { groupId: true, isPublished: true, status: true },
    }),
    prisma.groupMembership.findMany({
      where: { projectId, groupId: { in: groupIds } },
      select: {
        groupId: true,
        user: { select: { lastActiveAt: true } },
      },
    }),
  ])

  for (const row of posts30) {
    const gid = row.groupId
    if (!gid || !out[gid]) continue
    out[gid].discussionPosts30d += 1
  }

  for (const row of replies30) {
    const gid = row.post.groupId
    if (!gid || !out[gid]) continue
    out[gid].discussionReplies30d += 1
  }

  for (const row of snaps7) {
    const gid = row.stageWork.groupId
    if (!out[gid]) continue
    out[gid].draftSnapshots7d += 1
  }

  for (const row of comments30) {
    const gid = row.stageWork.groupId
    if (!out[gid]) continue
    out[gid].stageWorkComments30d += 1
  }

  for (const row of inv30) {
    const gid = row.groupId
    if (!out[gid]) continue
    out[gid].interventions30d = row._count.id
  }

  for (const w of works) {
    if (!out[w.groupId]) continue
    if (w.isPublished) out[w.groupId].publishedStages += 1
    if (w.status === "COMPLETED") out[w.groupId].completedStages += 1
  }

  const inactiveThreshold = now - 3 * MS_7D
  for (const m of memberships) {
    const gid = m.groupId
    if (!out[gid]) continue
    const last = m.user.lastActiveAt?.getTime() ?? 0
    if (!last || last < inactiveThreshold) out[gid].inactiveMemberCount += 1
  }

  return out
}

export function buildFullHealth(
  metrics: Omit<CollaborationMetrics, "score" | "label"> & { publishedStages: number; completedStages: number },
  updateStatus: "normal" | "warning" | "danger",
): CollaborationMetrics {
  const score = scoreFromMetrics(metrics, updateStatus)
  return {
    ...metrics,
    score,
    label: labelFromScore(score),
  }
}
