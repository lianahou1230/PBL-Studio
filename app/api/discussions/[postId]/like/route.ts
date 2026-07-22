import { prisma } from "@/lib/db"
import { fail, ok } from "@/lib/http"
import { requireAuth } from "@/lib/auth"

export async function POST(_: Request, context: { params: Promise<{ postId: string }> }) {
  const user = await requireAuth()
  if (!user) return fail("Not signed in", 401)

  const { postId } = await context.params
  const post = await prisma.discussionPost.findUnique({
    where: { id: postId },
    include: {
      project: {
        select: {
          course: {
            select: {
              teacherId: true,
              members: { where: { userId: user.id, leftAt: null }, select: { id: true } },
            },
          },
        },
      },
    },
  })
  if (!post) return fail("Discussion not found", 404)
  if (user.role === "TEACHER" && post.project.course.teacherId !== user.id) return fail("You don't have permission", 403)
  if (user.role === "STUDENT" && post.project.course.members.length === 0) return fail("You don't have permission", 403)

  const existing = await prisma.discussionPostLike.findUnique({
    where: { postId_userId: { postId, userId: user.id } },
  })
  if (existing) {
    await prisma.discussionPostLike.delete({ where: { id: existing.id } })
  } else {
    await prisma.discussionPostLike.create({ data: { postId, userId: user.id } })
  }

  const likes = await prisma.discussionPostLike.count({ where: { postId } })
  return ok({ liked: !existing, likes })
}
