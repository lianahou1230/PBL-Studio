import { UserRole } from "@prisma/client"
import { prisma } from "@/lib/db"
import { fail, ok } from "@/lib/http"
import { requireAuth } from "@/lib/auth"

export async function POST(_: Request, context: { params: Promise<{ courseId: string }> }) {
  const user = await requireAuth()
  if (!user) {
    return fail("Not signed in", 401)
  }
  if (user.role !== UserRole.STUDENT) {
    return fail("Only students can leave a course", 403)
  }

  const { courseId } = await context.params
  const membership = await prisma.courseMember.findUnique({
    where: {
      userId_courseId: {
        userId: user.id,
        courseId,
      },
    },
  })

  if (!membership || membership.leftAt) {
    return fail("You're not enrolled in this course or have already left", 404)
  }

  const projectIds = (
    await prisma.project.findMany({
      where: { courseId },
      select: { id: true },
    })
  ).map((project) => project.id)

  await prisma.$transaction([
    prisma.courseMember.update({
      where: { id: membership.id },
      data: { leftAt: new Date() },
    }),
    ...(projectIds.length > 0
      ? [
          prisma.groupMembership.deleteMany({
            where: { userId: user.id, projectId: { in: projectIds } },
          }),
          prisma.groupApplication.deleteMany({
            where: { userId: user.id, projectId: { in: projectIds } },
          }),
        ]
      : []),
  ])

  return ok({ left: true })
}
