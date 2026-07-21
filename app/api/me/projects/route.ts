import { prisma } from "@/lib/db"
import { fail, ok } from "@/lib/http"
import { requireAuth } from "@/lib/auth"
import { formatRelativeUpdateTime } from "@/lib/project-collab"
import { resolveGroupLastActivityAt, summarizeGroupProgress } from "@/lib/teacher-control"
import { mapStudentProjectStatus } from "@/lib/student-project-status"
import { STUDENT_PROJECT_STATUS, type StudentProjectDisplayStatus } from "@/lib/ui-labels"

export async function GET() {
  const user = await requireAuth()
  if (!user) {
    return fail("Not signed in", 401)
  }

  let projects
  if (user.role === "TEACHER") {
    projects = await prisma.project.findMany({
      where: { course: { teacherId: user.id } },
      include: { course: true },
      orderBy: { createdAt: "desc" },
    })
  } else {
    const memberships = await prisma.groupMembership.findMany({
      where: {
        userId: user.id,
        project: {
          course: {
            members: {
              some: { userId: user.id, leftAt: null },
            },
          },
        },
      },
      include: {
        project: {
          include: {
            course: true,
            stages: { orderBy: { order: "asc" } },
          },
        },
        group: {
          include: {
            stageWorks: {
              select: {
                stageId: true,
                status: true,
                draftContent: true,
                updatedAt: true,
                completedAt: true,
              },
            },
          },
        },
      },
      orderBy: { joinedAt: "desc" },
    })

    return ok({
      projects: memberships.map((membership) => {
        const progress = summarizeGroupProgress(membership.project.stages, membership.group.stageWorks)
        const lastActivityAt = resolveGroupLastActivityAt(membership.group, membership.group.stageWorks)
        return {
          id: membership.project.id,
          name: membership.project.name,
          description: membership.project.description,
          courseId: membership.project.courseId,
          courseName: membership.project.course.name,
          groupName: membership.group.name,
          currentStage: membership.group.projectCompletedAt
            ? STUDENT_PROJECT_STATUS.completed
            : progress.currentStage,
          updatedAtText: formatRelativeUpdateTime(lastActivityAt),
          studentStatus: mapStudentProjectStatus({
            hasMembership: true,
            projectCompletedAt: membership.group.projectCompletedAt,
          }),
        }
      }),
    })
  }

  return ok({
    projects: projects.map((project) => ({
      id: project.id,
      name: project.name,
      description: project.description,
      status: project.status,
      courseId: project.courseId,
      courseName: project.course.name,
      groupName: null as string | null,
      currentStage: null as string | null,
      updatedAtText: null as string | null,
      studentStatus: null as StudentProjectDisplayStatus | null,
    })),
  })
}
