import { GroupApplicationStatus } from "@prisma/client"
import { prisma } from "@/lib/db"
import { fail, ok } from "@/lib/http"
import { requireAuth } from "@/lib/auth"
import { activeCourseMembership } from "@/lib/active-course-member"
import { notifyStudent, STUDENT_TODO_TITLE } from "@/lib/student-notifications"

/** Team leader declines a join request */
export async function POST(
  _: Request,
  context: { params: Promise<{ projectId: string; teamId: string; applicantUserId: string }> },
) {
  const user = await requireAuth()
  if (!user) {
    return fail("Not signed in", 401)
  }
  if (user.role !== "STUDENT") {
    return fail("Only students can review join requests", 403)
  }

  const { projectId, teamId, applicantUserId } = await context.params

  const project = await prisma.project.findFirst({
    where: {
      id: projectId,
      course: { members: { some: activeCourseMembership(user.id) } },
    },
    select: {
      id: true,
      name: true,
      course: { select: { name: true } },
    },
  })
  if (!project) {
    return fail("Project not found or you don't have access", 404)
  }

  const leaderMembership = await prisma.groupMembership.findFirst({
    where: { projectId, groupId: teamId, userId: user.id, isLeader: true },
  })
  const fallbackLeader = await prisma.groupMembership.findFirst({
    where: { projectId, groupId: teamId },
    orderBy: { joinedAt: "asc" },
  })
  const isLeader = leaderMembership || fallbackLeader?.userId === user.id
  if (!isLeader) {
    return fail("Only the team leader can review requests", 403)
  }

  const group = await prisma.group.findFirst({
    where: { id: teamId, projectId },
    select: { id: true, name: true },
  })
  if (!group) {
    return fail("Team not found", 404)
  }

  const updated = await prisma.groupApplication.updateMany({
    where: {
      projectId,
      groupId: teamId,
      userId: applicantUserId,
      status: GroupApplicationStatus.PENDING,
    },
    data: { status: GroupApplicationStatus.REJECTED },
  })

  if (updated.count === 0) {
    return fail("No pending request to review", 404)
  }

  await prisma.group.update({
    where: { id: teamId },
    data: { lastActivityAt: new Date() },
  })

  await notifyStudent({
    userId: applicantUserId,
    type: "GROUP_APPLICATION_REJECTED",
    title: STUDENT_TODO_TITLE.applicationRejected,
    message: `"${group.name}" declined your request. Try another team.`,
    source: `${project.course.name} - ${project.name}`,
    projectId,
    groupId: teamId,
  })

  return ok({ rejected: true })
}
