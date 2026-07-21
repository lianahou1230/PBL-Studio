import { prisma } from "@/lib/db"
import { fail, ok } from "@/lib/http"
import { requireAuth } from "@/lib/auth"
import { getAccessibleProject, getMyProjectMembership, toRelativeTime } from "@/lib/project-collab"

export async function GET(_: Request, context: { params: Promise<{ stageWorkId: string }> }) {
  const user = await requireAuth()
  if (!user) return fail("Not signed in", 401)

  const { stageWorkId } = await context.params
  const work = await prisma.stageWork.findUnique({
    where: { id: stageWorkId },
    include: {
      project: { select: { id: true } },
      group: { select: { id: true, name: true } },
      stage: { select: { id: true, name: true, guideText: true } },
      likes: { where: { userId: user.id }, select: { id: true } },
      comments: {
        where: { parentId: null },
        include: {
          author: { select: { id: true, name: true, role: true } },
          group: { select: { id: true, name: true } },
          likes: { where: { userId: user.id }, select: { id: true } },
          replies: {
            include: {
              author: { select: { id: true, name: true, role: true } },
              group: { select: { id: true, name: true } },
              likes: { where: { userId: user.id }, select: { id: true } },
              _count: { select: { likes: true } },
            },
            orderBy: { createdAt: "asc" },
          },
          _count: { select: { likes: true, replies: true } },
        },
        orderBy: { createdAt: "desc" },
      },
      _count: { select: { likes: true, comments: true } },
    },
  })
  if (!work || !work.isPublished) return fail("Showcase item not found", 404)

  const project = await getAccessibleProject(work.project.id, user)
  if (!project) return fail("You don't have permission to view this work", 403)

  const membership = user.role === "STUDENT" ? await getMyProjectMembership(work.project.id, user.id) : null

  return ok({
    item: {
      id: work.id,
      projectId: work.projectId,
      groupId: work.groupId,
      teamName: work.group.name,
      stageId: work.stageId,
      stageName: work.stage.name,
      title: `${work.stage.name} deliverable`,
      content: work.publicContent || "",
      attachmentUrl: work.attachmentUrl,
      attachmentName: work.attachmentName,
      guideText: work.stage.guideText,
      likes: work._count.likes,
      comments: work._count.comments,
      isLiked: work.likes.length > 0,
      isMine: membership?.groupId === work.groupId,
      publishedAt: work.publishedAt?.toISOString() ?? null,
      time: toRelativeTime(work.publishedAt),
      interactions: work.comments.map((comment) => ({
        id: comment.id,
        groupId: comment.group?.id ?? null,
        author: comment.author.name,
        authorRole: comment.author.role,
        groupName: comment.group?.name ?? "",
        content: comment.content,
        attachmentUrl: comment.attachmentUrl,
        attachmentName: comment.attachmentName,
        time: toRelativeTime(comment.createdAt),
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
    },
  })
}
