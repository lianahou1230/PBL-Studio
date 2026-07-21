import { prisma } from "@/lib/db"
import { fail, ok } from "@/lib/http"
import { requireAuth } from "@/lib/auth"

export async function POST(_: Request, context: { params: Promise<{ replyId: string }> }) {
  const user = await requireAuth()
  if (!user) return fail("Not signed in", 401)

  const { replyId } = await context.params
  const reply = await prisma.discussionReply.findUnique({
    where: { id: replyId },
    include: {
      post: {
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
      },
    },
  })
  if (!reply) return fail("Reply not found", 404)
  if (user.role === "TEACHER" && reply.post.project.course.teacherId !== user.id) return fail("You don't have permission", 403)
  if (user.role === "STUDENT" && reply.post.project.course.members.length === 0) return fail("You don't have permission", 403)

  const existing = await prisma.discussionReplyLike.findUnique({
    where: { replyId_userId: { replyId, userId: user.id } },
  })
  if (existing) {
    await prisma.discussionReplyLike.delete({ where: { id: existing.id } })
  } else {
    await prisma.discussionReplyLike.create({ data: { replyId, userId: user.id } })
  }

  const likes = await prisma.discussionReplyLike.count({ where: { replyId } })
  return ok({ liked: !existing, likes })
}
