import { prisma } from "@/lib/db"

const TOUCH_INTERVAL_MS = 5 * 60 * 1000

export async function touchUserLastActive(userId: string) {
  const threshold = new Date(Date.now() - TOUCH_INTERVAL_MS)
  await prisma.user.updateMany({
    where: {
      id: userId,
      OR: [{ lastActiveAt: null }, { lastActiveAt: { lt: threshold } }],
    },
    data: { lastActiveAt: new Date() },
  })
}

function mergeLatest(map: Map<string, Date>, userId: string, at: Date) {
  const prev = map.get(userId)
  if (!prev || at > prev) {
    map.set(userId, at)
  }
}

export async function getProjectMembersDerivedLastActive(
  projectId: string,
  memberIds: string[],
): Promise<Map<string, Date>> {
  const result = new Map<string, Date>()
  if (memberIds.length === 0) return result

  const idFilter = { in: memberIds }

  const [posts, replies, comments, snapshots, workLikes, commentLikes, postLikes, replyLikes] =
    await Promise.all([
      prisma.discussionPost.findMany({
        where: { projectId, authorId: idFilter },
        select: { authorId: true, createdAt: true, updatedAt: true },
      }),
      prisma.discussionReply.findMany({
        where: { authorId: idFilter, post: { projectId } },
        select: { authorId: true, createdAt: true },
      }),
      prisma.stageWorkComment.findMany({
        where: { authorId: idFilter, stageWork: { projectId } },
        select: { authorId: true, createdAt: true, updatedAt: true },
      }),
      prisma.stageWorkSnapshot.findMany({
        where: { createdById: idFilter, stageWork: { projectId } },
        select: { createdById: true, createdAt: true },
      }),
      prisma.stageWorkLike.findMany({
        where: { userId: idFilter, stageWork: { projectId } },
        select: { userId: true, createdAt: true },
      }),
      prisma.stageWorkCommentLike.findMany({
        where: { userId: idFilter, comment: { stageWork: { projectId } } },
        select: { userId: true, createdAt: true },
      }),
      prisma.discussionPostLike.findMany({
        where: { userId: idFilter, post: { projectId } },
        select: { userId: true, createdAt: true },
      }),
      prisma.discussionReplyLike.findMany({
        where: { userId: idFilter, reply: { post: { projectId } } },
        select: { userId: true, createdAt: true },
      }),
    ])

  for (const post of posts) {
    mergeLatest(result, post.authorId, post.createdAt)
    if (post.updatedAt > post.createdAt) mergeLatest(result, post.authorId, post.updatedAt)
  }
  for (const reply of replies) {
    mergeLatest(result, reply.authorId, reply.createdAt)
  }
  for (const comment of comments) {
    mergeLatest(result, comment.authorId, comment.createdAt)
    if (comment.updatedAt > comment.createdAt) mergeLatest(result, comment.authorId, comment.updatedAt)
  }
  for (const snapshot of snapshots) {
    mergeLatest(result, snapshot.createdById, snapshot.createdAt)
  }
  for (const like of workLikes) {
    mergeLatest(result, like.userId, like.createdAt)
  }
  for (const like of commentLikes) {
    mergeLatest(result, like.userId, like.createdAt)
  }
  for (const like of postLikes) {
    mergeLatest(result, like.userId, like.createdAt)
  }
  for (const like of replyLikes) {
    mergeLatest(result, like.userId, like.createdAt)
  }

  return result
}

export function resolveMemberLastActive(stored: Date | null | undefined, derived: Date | undefined) {
  if (stored && derived) return stored > derived ? stored : derived
  return stored ?? derived ?? null
}

const INACTIVE_THRESHOLD_MS = 3 * 86_400_000

/** Members with no activity for more than this window are counted inactive (3 days). */
export const MEMBER_INACTIVE_AFTER_MS = INACTIVE_THRESHOLD_MS

export function isMemberInactive(lastActive: Date | null) {
  if (!lastActive) return true
  return Date.now() - lastActive.getTime() > INACTIVE_THRESHOLD_MS
}
