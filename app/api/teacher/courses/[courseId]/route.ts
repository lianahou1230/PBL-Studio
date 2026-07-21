import { UserRole } from "@prisma/client"
import { prisma } from "@/lib/db"
import { fail, ok } from "@/lib/http"
import { requireRole } from "@/lib/auth"

export async function GET(_: Request, context: { params: Promise<{ courseId: string }> }) {
  const user = await requireRole(UserRole.TEACHER)
  if (!user) {
    return fail("Not signed in", 401)
  }
  if (user === "forbidden") {
    return fail("Instructors only", 403)
  }

  const { courseId } = await context.params
  const course = await prisma.course.findFirst({
    where: {
      id: courseId,
      teacherId: user.id,
    },
    include: {
      projects: {
        orderBy: { createdAt: "desc" },
        include: {
          stages: { orderBy: { order: "asc" } },
          _count: { select: { groups: true } },
        },
      },
      members: {
        where: { leftAt: null },
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
        },
      },
      announcements: {
        orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
      },
    },
  })

  if (!course) {
    return fail("Course not found", 404)
  }

  return ok({
    course: {
      id: course.id,
      name: course.name,
      description: course.description,
      inviteCode: course.inviteCode,
      startDate: course.startDate,
      endDate: course.endDate,
      teacherName: user.name,
      studentCount: course.members.length,
      students: course.members.map((member) => ({
        id: member.user.id,
        name: member.user.name,
        email: member.user.email,
        joinedAt: member.joinedAt,
      })),
      projects: course.projects.map((p) => ({
        id: p.id,
        name: p.name,
        description: p.description,
        status: p.status,
        groupCount: p._count.groups,
        stages: p.stages,
      })),
      announcements: course.announcements,
    },
  })
}
