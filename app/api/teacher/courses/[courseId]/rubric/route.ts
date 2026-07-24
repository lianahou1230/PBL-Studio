import { UserRole } from "@prisma/client"
import { z } from "zod"
import { prisma } from "@/lib/db"
import { fail, ok } from "@/lib/http"
import { requireRole } from "@/lib/auth"

const schema = z.object({
  name: z.string().trim().min(1).max(100),
  criteria: z.string().trim().min(1),
})

export async function GET(_: Request, context: { params: Promise<{ courseId: string }> }) {
  const user = await requireRole(UserRole.TEACHER)
  if (!user || user === "forbidden") return fail("Unauthorized", 403)

  const { courseId } = await context.params
  const rubric = await prisma.thinkingRubric.findUnique({ where: { courseId } })
  return ok({ rubric })
}

export async function PUT(request: Request, context: { params: Promise<{ courseId: string }> }) {
  const user = await requireRole(UserRole.TEACHER)
  if (!user || user === "forbidden") return fail("Unauthorized", 403)

  const { courseId } = await context.params
  const body = await request.json().catch(() => null)
  const parsed = schema.safeParse(body)
  if (!parsed.success) return fail("Invalid request", 400)

  const course = await prisma.course.findFirst({
    where: { id: courseId, teacherId: user.id },
    select: { id: true },
  })
  if (!course) return fail("Course not found", 404)

  const rubric = await prisma.thinkingRubric.upsert({
    where: { courseId },
    create: { courseId, name: parsed.data.name, criteria: parsed.data.criteria },
    update: { name: parsed.data.name, criteria: parsed.data.criteria },
  })

  return ok({ rubric })
}
