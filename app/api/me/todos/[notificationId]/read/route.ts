import { prisma } from "@/lib/db"
import { fail, ok } from "@/lib/http"
import { requireAuth } from "@/lib/auth"
import { activeCourseMembership } from "@/lib/active-course-member"

export async function POST(_: Request, context: { params: Promise<{ notificationId: string }> }) {
  const user = await requireAuth()
  if (!user) return fail("Not signed in", 401)

  const { notificationId } = await context.params

  if (notificationId.startsWith("synthetic:group-pending:")) {
    // Sticky todo: stays until the underlying action is done; click navigates without dismissing
    return ok({ read: true, sticky: true })
  }

  if (notificationId.startsWith("synthetic:announcement:")) {
    const announcementId = notificationId.slice("synthetic:announcement:".length)
    const announcement = await prisma.announcement.findFirst({
      where: {
        id: announcementId,
        course: {
          OR: [
            { teacherId: user.id },
            { members: { some: activeCourseMembership(user.id) } },
          ],
        },
      },
      select: { id: true },
    })
    if (!announcement) return fail("Announcement not found", 404)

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

  const notification = await prisma.notification.findFirst({
    where: { id: notificationId, userId: user.id },
    select: { id: true, readAt: true },
  })
  if (!notification) return fail("To-do not found", 404)

  if (!notification.readAt) {
    await prisma.notification.update({
      where: { id: notification.id },
      data: { readAt: new Date() },
    })
  }

  return ok({ read: true })
}
