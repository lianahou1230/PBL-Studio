import { GroupApplicationStatus } from "@prisma/client"
import { prisma } from "@/lib/db"
import { fail, ok } from "@/lib/http"
import { requireAuth } from "@/lib/auth"
import { activeCourseMembership } from "@/lib/active-course-member"
import { notifyStudent, STUDENT_TODO_TITLE } from "@/lib/student-notifications"

/** Team leader approves: applicant joins the team */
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
    return fail("Only the team leader can approve requests", 403)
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

  const application = await prisma.groupApplication.findFirst({
    where: {
      projectId,
      groupId: teamId,
      userId: applicantUserId,
      status: GroupApplicationStatus.PENDING,
    },
  })
  if (!application) {
    return fail("No pending request to approve", 404)
  }

  const existingInProject = await prisma.groupMembership.findUnique({
    where: {
      projectId_userId: { projectId, userId: applicantUserId },
    },
  })
  if (existingInProject) {
    await prisma.groupApplication.delete({ where: { id: application.id } })
    return fail("That student is already on another team", 409)
  }

  await prisma.$transaction([
    prisma.groupMembership.create({
      data: {
        groupId: teamId,
        projectId,
        userId: applicantUserId,
        isLeader: false,
      },
    }),
    prisma.groupApplication.delete({ where: { id: application.id } }),
    prisma.group.update({
      where: { id: teamId },
      data: { lastActivityAt: new Date() },
    }),
  ])

  await notifyStudent({
    userId: applicantUserId,
    type: "GROUP_APPLICATION_APPROVED",
    title: STUDENT_TODO_TITLE.applicationApproved,
    message: `You're on "${group.name}". Open the workspace to start collaborating.`,
    source: `${project.course.name} - ${project.name}`,
    projectId,
    groupId: teamId,
  })

  return ok({ approved: true })
}
