import { prisma } from "@/lib/db"
import { fail, ok } from "@/lib/http"
import { requireAuth } from "@/lib/auth"
import { getAccessibleProject } from "@/lib/project-collab"

export async function POST(_: Request, context: { params: Promise<{ commentId: string }> }) {
  const user = await requireAuth()
  if (!user) return fail("Not signed in", 401)

  const { commentId } = await context.params
  const comment = await prisma.stageWorkComment.findUnique({
    where: { id: commentId },
    include: {
      stageWork: { select: { projectId: true, isPublished: true } },
    },
  })
  if (!comment || !comment.stageWork.isPublished) return fail("Comment not found", 404)

  const project = await getAccessibleProject(comment.stageWork.projectId, user)
  if (!project) return fail("You don't have permission", 403)

  const existing = await prisma.stageWorkCommentLike.findUnique({
    where: { commentId_userId: { commentId, userId: user.id } },
  })
  if (existing) {
    await prisma.stageWorkCommentLike.delete({ where: { id: existing.id } })
  } else {
    await prisma.stageWorkCommentLike.create({ data: { commentId, userId: user.id } })
  }

  const likes = await prisma.stageWorkCommentLike.count({ where: { commentId } })
  return ok({ liked: !existing, likes })
}
