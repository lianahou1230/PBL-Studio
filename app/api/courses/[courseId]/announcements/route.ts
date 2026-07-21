import { prisma } from "@/lib/db"
import { fail, ok } from "@/lib/http"
import { requireAuth } from "@/lib/auth"
import { activeCourseMembership } from "@/lib/active-course-member"

export async function GET(_: Request, context: { params: Promise<{ courseId: string }> }) {
  const user = await requireAuth()
  if (!user) {
    return fail("Not signed in", 401)
  }

  const { courseId } = await context.params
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

  const announcements = await prisma.announcement.findMany({
    where: { courseId },
    orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
  })

  const readRows = await prisma.announcementRead.findMany({
    where: {
      userId: user.id,
      announcementId: { in: announcements.map((item) => item.id) },
    },
    select: { announcementId: true },
  })
  const readSet = new Set(readRows.map((row) => row.announcementId))

  return ok({
    announcements: announcements.map((announcement) => ({
      id: announcement.id,
      title: announcement.title,
      content: announcement.content,
      isPinned: announcement.isPinned,
      time: announcement.createdAt.toLocaleString("zh-CN"),
      isRead: readSet.has(announcement.id),
    })),
  })
}
