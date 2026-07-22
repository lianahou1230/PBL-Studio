import { UserRole } from "@prisma/client"
import { prisma } from "@/lib/db"
import { fail, ok } from "@/lib/http"
import { requireRole } from "@/lib/auth"

export async function POST(_: Request, context: { params: Promise<{ notificationId: string }> }) {
  const user = await requireRole(UserRole.TEACHER)
  if (user === "forbidden") return fail("You don't have permission", 403)
  if (!user) return fail("Not signed in", 401)

  const { notificationId } = await context.params
  const notification = await prisma.notification.findFirst({
    where: {
      id: notificationId,
      userId: user.id,
      type: { in: ["TEACHER_MENTION", "TEACHER_REPLY"] },
    },
    select: { id: true, readAt: true },
  })
  if (!notification) return fail("Reminder not found", 404)

  if (!notification.readAt) {
    await prisma.notification.update({
      where: { id: notificationId },
      data: { readAt: new Date() },
    })
  }

  return ok({ read: true })
}
