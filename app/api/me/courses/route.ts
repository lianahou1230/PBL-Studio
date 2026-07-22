import { prisma } from "@/lib/db"
import { fail, ok } from "@/lib/http"
import { requireAuth } from "@/lib/auth"

export async function GET() {
  const user = await requireAuth()
  if (!user) {
    return fail("Not signed in", 401)
  }

  if (user.role === "TEACHER") {
    const courses = await prisma.course.findMany({
      where: { teacherId: user.id },
      orderBy: { createdAt: "desc" },
    })
    return ok({
      courses: courses.map((course) => ({
        id: course.id,
        name: course.name,
        teacher: user.name,
      })),
    })
  }

  const memberships = await prisma.courseMember.findMany({
    where: { userId: user.id, leftAt: null },
    include: {
      course: {
        include: {
          teacher: true,
        },
      },
    },
    orderBy: { joinedAt: "desc" },
  })

  return ok({
    courses: memberships.map((membership) => ({
      id: membership.course.id,
      name: membership.course.name,
      teacher: membership.course.teacher.name,
    })),
  })
}
