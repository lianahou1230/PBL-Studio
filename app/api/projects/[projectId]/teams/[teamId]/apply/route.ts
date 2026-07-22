import { prisma } from "@/lib/db"
import { fail, ok } from "@/lib/http"
import { requireAuth } from "@/lib/auth"
import { activeCourseMembership } from "@/lib/active-course-member"

export async function POST(
  _: Request,
  context: { params: Promise<{ projectId: string; teamId: string }> },
) {
  const user = await requireAuth()
  if (!user) {
    return fail("Not signed in", 401)
  }
  if (user.role !== "STUDENT") {
    return fail("Only students can apply to join a team", 403)
  }

  const { teamId, projectId } = await context.params
  const project = await prisma.project.findFirst({
    where: { id: projectId, course: { members: { some: activeCourseMembership(user.id) } } },
    select: { id: true },
  })
  if (!project) {
    return fail("Project not found or you don't have access", 404)
  }

  const group = await prisma.group.findFirst({
    where: { id: teamId, projectId },
    include: { memberships: true },
  })
  if (!group) {
    return fail("Team not found", 404)
  }

  if (group.memberships.length >= group.maxMembers) {
    return fail("This team is full", 409)
  }

  if (group.projectCompletedAt) {
    return fail("This team has finished the project and is no longer accepting members", 409)
  }

  const existingMembership = await prisma.groupMembership.findUnique({
    where: {
      projectId_userId: {
        projectId,
        userId: user.id,
      },
    },
    select: { id: true },
  })
  if (existingMembership) {
    return fail("You're already on a team in this project", 409)
  }

  await prisma.group.update({
    where: { id: teamId },
    data: { lastActivityAt: new Date() },
  })

  const application = await prisma.groupApplication.upsert({
    where: {
      projectId_userId: {
        projectId,
        userId: user.id,
      },
    },
    update: {
      groupId: teamId,
      status: "PENDING",
    },
    create: {
      groupId: teamId,
      projectId,
      userId: user.id,
      status: "PENDING",
    },
  })

  return ok({ application })
}
