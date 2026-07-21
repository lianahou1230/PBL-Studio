import { UserRole } from "@prisma/client"
import { z } from "zod"
import { prisma } from "@/lib/db"
import { allocateUniqueInviteCode } from "@/lib/invite-code-server"
import { fail, ok } from "@/lib/http"
import { requireRole } from "@/lib/auth"

const schema = z.object({
  name: z.string().trim().min(1),
  description: z.string().trim().min(1),
  startDate: z.string().trim().min(1),
  endDate: z.string().trim().min(1),
})

export async function GET() {
  const user = await requireRole(UserRole.TEACHER)
  if (!user) {
    return fail("Not signed in", 401)
  }
  if (user === "forbidden") {
    return fail("Instructors only", 403)
  }

  const courses = await prisma.course.findMany({
    where: { teacherId: user.id },
    orderBy: { createdAt: "desc" },
    include: {
      _count: {
        select: {
          members: {
            where: { leftAt: null },
          },
          projects: true,
        },
      },
    },
  })

  return ok({
    courses: courses.map((course) => ({
      id: course.id,
      name: course.name,
      inviteCode: course.inviteCode,
      studentCount: course._count.members,
      projectCount: course._count.projects,
    })),
  })
}

export async function POST(request: Request) {
  const user = await requireRole(UserRole.TEACHER)
  if (!user) {
    return fail("Not signed in", 401)
  }
  if (user === "forbidden") {
    return fail("Only instructors can create courses", 403)
  }

  const body = await request.json().catch(() => null)
  const parsed = schema.safeParse(body)
  if (!parsed.success) {
    return fail("Invalid request parameters", 400)
  }

  const startDate = new Date(parsed.data.startDate)
  const endDate = new Date(parsed.data.endDate)
  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
    return fail("Invalid course date format", 400)
  }
  if (startDate > endDate) {
    return fail("Start date cannot be after end date", 400)
  }

  const inviteCode = await allocateUniqueInviteCode("COURSE", async (code) => {
    const existing = await prisma.course.findUnique({ where: { inviteCode: code }, select: { id: true } })
    return Boolean(existing)
  })
  const course = await prisma.course.create({
    data: {
      name: parsed.data.name,
      description: parsed.data.description,
      inviteCode,
      teacherId: user.id,
      startDate,
      endDate,
    },
  })

  return ok({
    course: {
      id: course.id,
      name: course.name,
      inviteCode: course.inviteCode,
    },
  }, 201)
}
