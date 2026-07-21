import { UserRole } from "@prisma/client"
import { prisma } from "@/lib/db"
import {
  breakdownScoreFromMetrics,
  labelFromScore,
  scoreFromMetrics,
  type CollabScoreInputs,
} from "@/lib/collab-score"
import type { CollabHealthLabel } from "@/lib/ui-labels"
import { MEMBER_INACTIVE_AFTER_MS } from "@/lib/user-activity"

export type CollaborationMetrics = CollabScoreInputs & {
  score: number
  label: CollabHealthLabel
}

export { breakdownScoreFromMetrics, labelFromScore, scoreFromMetrics }
export type { CollabScoreBreakdown, CollabScoreInputs } from "@/lib/collab-score"

const MS_7D = 7 * 86_400_000
const MS_30D = 30 * 86_400_000

/** Aggregate collaboration counters shared by monitor and export. */
export async function fetchCollaborationMetricsByGroup(
  projectId: string,
  groupIds: string[],
): Promise<Record<string, CollabScoreInputs>> {
  const empty = (): CollabScoreInputs => ({
    discussionPosts30d: 0,
    discussionReplies30d: 0,
    draftSnapshots7d: 0,
    stageWorkComments30d: 0,
    interventions30d: 0,
    publishedStages: 0,
    completedStages: 0,
    inactiveMemberCount: 0,
  })

  const out: Record<string, CollabScoreInputs> = {}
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

  const inactiveThreshold = now - MEMBER_INACTIVE_AFTER_MS
  for (const m of memberships) {
    const gid = m.groupId
    if (!out[gid]) continue
    const last = m.user.lastActiveAt?.getTime() ?? 0
    if (!last || last < inactiveThreshold) out[gid].inactiveMemberCount += 1
  }

  return out
}

export function buildFullHealth(
  metrics: CollabScoreInputs,
  updateStatus: "normal" | "warning" | "danger",
): CollaborationMetrics {
  const { score, label } = breakdownScoreFromMetrics(metrics, updateStatus)
  return {
    ...metrics,
    score,
    label,
  }
}
