import { UserRole } from "@prisma/client"
import { z } from "zod"
import { prisma } from "@/lib/db"
import { fail, ok } from "@/lib/http"
import { requireRole } from "@/lib/auth"

const schema = z.object({
  isPinned: z.boolean(),
})

export async function PATCH(
  request: Request,
  context: { params: Promise<{ courseId: string; announcementId: string }> },
) {
  const user = await requireRole(UserRole.TEACHER)
  if (!user) return fail("Not signed in", 401)
  if (user === "forbidden") return fail("Only instructors can edit announcements", 403)

  const { courseId, announcementId } = await context.params
  const course = await prisma.course.findFirst({
    where: { id: courseId, teacherId: user.id },
    select: { id: true },
  })
  if (!course) return fail("Course not found or you don't have access", 404)

  const body = await request.json().catch(() => null)
  const parsed = schema.safeParse(body)
  if (!parsed.success) return fail("Invalid request parameters", 400)

  const existing = await prisma.announcement.findFirst({
    where: { id: announcementId, courseId },
    select: { id: true },
  })
  if (!existing) return fail("Announcement not found", 404)

  const announcement = await prisma.announcement.update({
    where: { id: announcementId },
    data: { isPinned: parsed.data.isPinned },
    select: { id: true, isPinned: true },
  })

  return ok({ announcement })
}
