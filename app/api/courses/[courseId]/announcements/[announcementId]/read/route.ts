import { prisma } from "@/lib/db"
import { fail, ok } from "@/lib/http"
import { requireAuth } from "@/lib/auth"
import { activeCourseMembership } from "@/lib/active-course-member"

export async function POST(
  _: Request,
  context: { params: Promise<{ courseId: string; announcementId: string }> },
) {
  const user = await requireAuth()
  if (!user) {
    return fail("Not signed in", 401)
  }

  const { courseId, announcementId } = await context.params

  const accessibleCourse = await prisma.course.findFirst({
    where:
      user.role === "TEACHER"
        ? { id: courseId, teacherId: user.id }
        : { id: courseId, members: { some: activeCourseMembership(user.id) } },
    select: { id: true },
  })
  if (!accessibleCourse) {
    return fail("Course not found or you don't have access", 404)
  }

  const announcement = await prisma.announcement.findFirst({
    where: { id: announcementId, courseId },
    select: { id: true },
  })
  if (!announcement) {
    return fail("Announcement not found", 404)
  }

  await prisma.announcementRead.upsert({
    where: {
      userId_announcementId: {
        userId: user.id,
        announcementId,
      },
    },
    update: { readAt: new Date() },
    create: {
      userId: user.id,
      announcementId,
    },
  })

  return ok({ read: true })
}
