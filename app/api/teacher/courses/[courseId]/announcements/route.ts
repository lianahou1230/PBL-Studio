import { UserRole } from "@prisma/client"
import { z } from "zod"
import { prisma } from "@/lib/db"
import { fail, ok } from "@/lib/http"
import { requireRole } from "@/lib/auth"

const schema = z.object({
  title: z.string().trim().min(1),
  content: z.string().trim().min(1),
  isPinned: z.boolean().optional(),
})

export async function POST(request: Request, context: { params: Promise<{ courseId: string }> }) {
  const user = await requireRole(UserRole.TEACHER)
  if (!user) {
    return fail("Not signed in", 401)
  }
  if (user === "forbidden") {
    return fail("Only instructors can post announcements", 403)
  }

  const { courseId } = await context.params
  const course = await prisma.course.findFirst({
    where: { id: courseId, teacherId: user.id },
  })
  if (!course) {
    return fail("Course not found or you don't have access", 404)
  }

  const body = await request.json().catch(() => null)
  const parsed = schema.safeParse(body)
  if (!parsed.success) {
    return fail("Invalid request parameters", 400)
  }

  const announcement = await prisma.announcement.create({
    data: {
      courseId,
      authorId: user.id,
      title: parsed.data.title,
      content: parsed.data.content,
      isPinned: parsed.data.isPinned ?? false,
    },
  })

  return ok({ announcement }, 201)
}
