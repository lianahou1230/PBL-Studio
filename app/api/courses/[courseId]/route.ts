import { prisma } from "@/lib/db"
import { fail, ok } from "@/lib/http"
import { requireAuth } from "@/lib/auth"
import { activeCourseMembership } from "@/lib/active-course-member"
import { mapStudentProjectStatus } from "@/lib/student-project-status"
import { STUDENT_PROJECT_STATUS } from "@/lib/ui-labels"

export async function GET(_: Request, context: { params: Promise<{ courseId: string }> }) {
  const user = await requireAuth()
  if (!user) {
    return fail("Not signed in", 401)
  }

  const { courseId } = await context.params

  const where =
    user.role === "TEACHER"
      ? { id: courseId, teacherId: user.id }
      : { id: courseId, members: { some: activeCourseMembership(user.id) } }

  const course = await prisma.course.findFirst({
    where,
    include: {
      teacher: true,
      projects: {
        orderBy: { createdAt: "desc" },
      },
    },
  })

  if (!course) {
    return fail("Course not found or you don't have access", 404)
  }

  // Locals preserve narrowing inside nested helpers (TS does not retain checks across closures).
  const currentUser = user
  const currentCourse = course

  const studentMembershipsByProjectId =
    currentUser.role === "STUDENT"
      ? new Map(
          (
            await prisma.groupMembership.findMany({
              where: {
                userId: currentUser.id,
                projectId: { in: currentCourse.projects.map((project) => project.id) },
              },
              include: {
                group: { select: { projectCompletedAt: true } },
              },
            })
          ).map((membership) => [membership.projectId, membership]),
        )
      : null

  function mapProjectStatus(project: (typeof currentCourse.projects)[number]) {
    if (currentUser.role === "TEACHER") {
      return project.status === "IN_PROGRESS"
        ? STUDENT_PROJECT_STATUS.inProgress
        : project.status === "COMPLETED"
          ? STUDENT_PROJECT_STATUS.completed
          : STUDENT_PROJECT_STATUS.notStarted
    }
    const membership = studentMembershipsByProjectId?.get(project.id)
    return mapStudentProjectStatus({
      hasMembership: Boolean(membership),
      projectCompletedAt: membership?.group.projectCompletedAt,
    })
  }
  return ok({
    course: {
      id: currentCourse.id,
      name: currentCourse.name,
      teacher: currentCourse.teacher.name,
      description: currentCourse.description,
      startDate: currentCourse.startDate,
      endDate: currentCourse.endDate,
      projects: currentCourse.projects.map((project) => ({
        id: project.id,
        name: project.name,
        description: project.description,
        status: mapProjectStatus(project),
      })),
    },
  })
}
