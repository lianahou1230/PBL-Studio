import { UserRole } from "@prisma/client"
import { fail, ok } from "@/lib/http"
import { requireRole } from "@/lib/auth"
import { getGroupUpdateStatus, getTeacherGroup, resolveGroupLastActivityAt, summarizeGroupProgress } from "@/lib/teacher-control"
import { toRelativeTime } from "@/lib/project-collab"
import {
  getProjectMembersDerivedLastActive,
  isMemberInactive,
  resolveMemberLastActive,
} from "@/lib/user-activity"

export async function GET(_: Request, context: { params: Promise<{ groupId: string }> }) {
  const user = await requireRole(UserRole.TEACHER)
  if (user === "forbidden") return fail("You don't have permission", 403)
  if (!user) return fail("Not signed in", 401)

  const { groupId } = await context.params
  const group = await getTeacherGroup(groupId, user.id)
  if (!group) return fail("Team not found or you don't have access", 404)

  const progress = summarizeGroupProgress(group.project.stages, group.stageWorks)
  const lastActivityAt = resolveGroupLastActivityAt(group, group.stageWorks)
  const status = getGroupUpdateStatus(lastActivityAt)
  const worksByStage = new Map(group.stageWorks.map((work) => [work.stageId, work]))
  const memberIds = group.memberships.map((membership) => membership.userId)
  const derivedLastActive = await getProjectMembersDerivedLastActive(group.projectId, memberIds)

  return ok({
    group: {
      id: group.id,
      name: group.name,
      projectId: group.projectId,
      projectName: group.project.name,
      courseName: group.project.course.name,
      lastActivityAt: lastActivityAt?.toISOString() ?? null,
      updateStatus: status.status,
      updateStatusLabel: status.label,
      members: group.memberships.map((membership, index) => {
        const lastActiveAt = resolveMemberLastActive(
          membership.user.lastActiveAt,
          derivedLastActive.get(membership.userId),
        )
        return {
          id: membership.userId,
          name: membership.user.name,
          email: membership.user.email,
          isLeader: membership.isLeader || index === 0,
          lastActive: toRelativeTime(lastActiveAt),
          isInactive: isMemberInactive(lastActiveAt),
        }
      }),
      summary: {
        completedTasks: progress.completed,
        totalTasks: progress.total,
        progressPercent: progress.progressPercent,
        currentStage: progress.currentStage,
        keyProgress: group.stageWorks
          .filter((work) => work.draftContent.trim() || work.isPublished)
          .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
          .slice(0, 3)
          .map((work) => `${work.stage.name}: deliverable updated`),
        risks: [
          ...(status.status === "danger" ? ["No team updates in over 3 days — consider sending feedback"] : []),
          ...(group.memberships.some((membership) =>
            isMemberInactive(
              resolveMemberLastActive(
                membership.user.lastActiveAt,
                derivedLastActive.get(membership.userId),
              ),
            ),
          )
            ? ["One or more members inactive for 3+ days"]
            : []),
        ],
        suggestions:
          status.status === "danger"
            ? "Send feedback with clear next steps and a deadline."
            : "Progress looks manageable. Keep an eye on deliverable quality and peer comments.",
      },
      stages: group.project.stages.map((stage) => {
        const work = worksByStage.get(stage.id)
        return {
          id: stage.id,
          name: stage.name,
          order: stage.order,
          stageWorkId: work?.id ?? null,
          status: work?.status ?? "NOT_STARTED",
          draftContent: work?.draftContent ?? "",
          publicContent: work?.publicContent ?? null,
          attachmentUrl: work?.attachmentUrl ?? null,
          attachmentName: work?.attachmentName ?? null,
          isPublished: work?.isPublished ?? false,
          updatedAt: work?.updatedAt.toISOString() ?? null,
          likes: work?._count.likes ?? 0,
          comments: work?._count.comments ?? 0,
        }
      }),
      discussions: group.posts.map((post) => ({
        id: post.id,
        stageId: post.stageId,
        stageName: post.stage?.name ?? null,
        author: post.author.name,
        authorRole: post.author.role,
        content: post.content,
        attachmentUrl: post.attachmentUrl,
        attachmentName: post.attachmentName,
        time: toRelativeTime(post.createdAt),
        likes: post._count.likes,
        isLiked: post.likes.length > 0,
        replies: post.replies.map((reply) => ({
          id: reply.id,
          author: reply.author.name,
          authorRole: reply.author.role,
          aiRole: reply.aiRole ?? null,
          content: reply.content,
          attachmentUrl: reply.attachmentUrl,
          attachmentName: reply.attachmentName,
          time: toRelativeTime(reply.createdAt),
          likes: reply._count.likes,
          isLiked: reply.likes.length > 0,
        })),
      })),
      interventions: group.interventions.map((item) => ({
        id: item.id,
        stageId: item.stageId,
        stageName: item.stage?.name ?? null,
        teacher: item.teacher.name,
        content: item.content,
        time: toRelativeTime(item.createdAt),
        attachmentUrl: item.attachmentUrl,
        attachmentName: item.attachmentName,
        linkUrl: item.linkUrl,
      })),
      crossGroupInteractions: group.stageWorks
        .flatMap((work) =>
          work.comments.map((comment) => ({
            id: comment.id,
            stageWorkId: work.id,
            stageId: work.stageId,
            stageName: work.stage.name,
            author: comment.author.name,
            authorRole: comment.author.role,
            groupName: comment.group?.name ?? "",
            content: comment.content,
            attachmentUrl: comment.attachmentUrl,
            attachmentName: comment.attachmentName,
            createdAt: comment.createdAt,
            likes: comment._count.likes,
            isLiked: comment.likes.length > 0,
            replies: comment.replies.map((reply) => ({
              id: reply.id,
              author: reply.author.name,
              authorRole: reply.author.role,
              groupName: reply.group?.name ?? "",
              content: reply.content,
              attachmentUrl: reply.attachmentUrl,
              attachmentName: reply.attachmentName,
              time: toRelativeTime(reply.createdAt),
              likes: reply._count.likes,
              isLiked: reply.likes.length > 0,
            })),
          })),
        )
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .map(({ createdAt, ...item }) => ({
          ...item,
          time: toRelativeTime(createdAt),
        })),
    },
  })
}
