import { StageWorkStatus, GroupApplicationStatus } from "@prisma/client"
import { prisma } from "@/lib/db"
import { fail, ok } from "@/lib/http"
import { requireAuth } from "@/lib/auth"
import { getAccessibleProject, getMyProjectMembership } from "@/lib/project-collab"

export async function POST(_: Request, context: { params: Promise<{ projectId: string }> }) {
  const user = await requireAuth()
  if (!user) return fail("Not signed in", 401)
  if (user.role !== "STUDENT") return fail("Only students can finish a project", 403)

  const { projectId } = await context.params
  const project = await getAccessibleProject(projectId, user)
  if (!project) return fail("Project not found or you don't have access", 404)

  const membership = await getMyProjectMembership(projectId, user.id)
  if (!membership) return fail("Join a team to mark the project complete", 403)

  const group = await prisma.group.findUnique({
    where: { id: membership.groupId },
    select: { id: true, projectCompletedAt: true },
  })
  if (!group) return fail("Team not found", 404)

  if (group.projectCompletedAt) {
    return ok({
      completed: true,
      projectCompletedAt: group.projectCompletedAt.toISOString(),
    })
  }

  if (project.stages.length === 0) {
    return fail("This project has no stages and can't be marked complete", 400)
  }

  const works = await prisma.stageWork.findMany({
    where: {
      groupId: group.id,
      projectId,
      stageId: { in: project.stages.map((stage) => stage.id) },
    },
    select: { stageId: true, status: true },
  })

  const allStagesCompleted = project.stages.every((stage) => {
    const work = works.find((item) => item.stageId === stage.id)
    return work?.status === StageWorkStatus.COMPLETED
  })

  if (!allStagesCompleted) {
    return fail("Finish all stages before marking the project complete", 400)
  }

  const completedAt = new Date()
  await prisma.$transaction([
    prisma.group.update({
      where: { id: group.id },
      data: {
        projectCompletedAt: completedAt,
        lastActivityAt: completedAt,
      },
    }),
    prisma.groupApplication.deleteMany({
      where: {
        groupId: group.id,
        status: GroupApplicationStatus.PENDING,
      },
    }),
  ])

  return ok({
    completed: true,
    projectCompletedAt: completedAt.toISOString(),
  })
}
