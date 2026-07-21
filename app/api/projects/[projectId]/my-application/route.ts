import { GroupApplicationStatus } from "@prisma/client"
import { prisma } from "@/lib/db"
import { fail, ok } from "@/lib/http"
import { requireAuth } from "@/lib/auth"
import { activeCourseMembership } from "@/lib/active-course-member"

/** Student cancels a team join application */
export async function DELETE(_: Request, context: { params: Promise<{ projectId: string }> }) {
  const user = await requireAuth()
  if (!user) {
    return fail("Not signed in", 401)
  }
  if (user.role !== "STUDENT") {
    return fail("Only students can withdraw a join request", 403)
  }

  const { projectId } = await context.params
  const project = await prisma.project.findFirst({
    where: {
      id: projectId,
      course: { members: { some: activeCourseMembership(user.id) } },
    },
    select: { id: true },
  })
  if (!project) {
    return fail("Project not found or you don't have access", 404)
  }

  const deleted = await prisma.groupApplication.deleteMany({
    where: {
      projectId,
      userId: user.id,
      status: GroupApplicationStatus.PENDING,
    },
  })

  if (deleted.count === 0) {
    return fail("No join request to withdraw", 404)
  }

  return ok({ cancelled: true })
}
