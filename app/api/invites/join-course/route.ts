import { z } from "zod"
import { prisma } from "@/lib/db"
import { normalizeInviteCodeInput } from "@/lib/invite-code"
import { fail, ok } from "@/lib/http"
import { requireAuth } from "@/lib/auth"

const schema = z.object({
  inviteCode: z
    .string()
    .transform(normalizeInviteCodeInput)
    .refine((s) => s.length > 0, { message: "Course code is required" }),
})

export async function POST(request: Request) {
  const user = await requireAuth()
  if (!user) {
    return fail("Not signed in", 401)
  }
  if (user.role !== "STUDENT") {
    return fail("Only students can join a course", 403)
  }

  const body = await request.json().catch(() => null)
  const parsed = schema.safeParse(body)
  if (!parsed.success) {
    return fail("Course code is required", 400)
  }

  const course = await prisma.course.findUnique({
    where: { inviteCode: parsed.data.inviteCode },
  })
  if (!course) {
    return fail("Course code not found. Check the code from your instructor — letter case matters.", 404)
  }

  await prisma.courseMember.upsert({
    where: {
      userId_courseId: {
        userId: user.id,
        courseId: course.id,
      },
    },
    update: { leftAt: null },
    create: {
      userId: user.id,
      courseId: course.id,
    },
  })

  return ok({
    course: {
      id: course.id,
      name: course.name,
    },
  })
}
