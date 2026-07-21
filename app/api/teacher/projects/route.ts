import { UserRole } from "@prisma/client"
import { z } from "zod"
import { prisma } from "@/lib/db"
import { fail, ok } from "@/lib/http"
import { requireRole } from "@/lib/auth"
import { DEFAULT_PROJECT_STAGES_DATA } from "@/lib/default-project-stages"

const schema = z.object({
  courseId: z.string().min(1),
  name: z.string().trim().min(1),
  description: z.string().trim().min(1),
  startDate: z.string().trim().min(1),
  endDate: z.string().trim().min(1),
  maxGroupSize: z.number().int().min(1).max(20),
  stages: z
    .array(
      z.object({
        name: z.string().trim().min(1),
        description: z.string().trim().optional(),
        guideText: z.string().trim().optional(),
        exampleAssetUrl: z.string().trim().optional(),
        aiTutorEnabled: z.boolean().optional(),
      }),
    )
    .min(1),
})

export async function GET() {
  const user = await requireRole(UserRole.TEACHER)
  if (!user) {
    return fail("Not signed in", 401)
  }
  if (user === "forbidden") {
    return fail("Instructors only", 403)
  }

  const projects = await prisma.project.findMany({
    where: { course: { teacherId: user.id } },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      status: true,
      course: {
        select: {
          id: true,
          name: true,
        },
      },
      _count: {
        select: {
          groups: true,
        },
      },
    },
  })

  return ok({
    projects: projects.map((project) => ({
      id: project.id,
      name: project.name,
      status: project.status,
      courseId: project.course.id,
      courseName: project.course.name,
      totalGroups: project._count.groups,
    })),
  })
}

export async function POST(request: Request) {
  const user = await requireRole(UserRole.TEACHER)
  if (!user) {
    return fail("Not signed in", 401)
  }
  if (user === "forbidden") {
    return fail("Only instructors can create projects", 403)
  }

  const body = await request.json().catch(() => null)
  const parsed = schema.safeParse(body)
  if (!parsed.success) {
    return fail("Invalid request parameters", 400)
  }

  const startDate = new Date(parsed.data.startDate)
  const endDate = new Date(parsed.data.endDate)
  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
    return fail("Invalid project date format", 400)
  }
  if (startDate > endDate) {
    return fail("Start date cannot be after end date", 400)
  }

  const course = await prisma.course.findFirst({
    where: {
      id: parsed.data.courseId,
      teacherId: user.id,
    },
  })
  if (!course) {
    return fail("Course not found or you don't have access", 404)
  }

  const project = await prisma.project.create({
    data: {
      courseId: parsed.data.courseId,
      name: parsed.data.name,
      description: parsed.data.description,
      startDate,
      endDate,
      maxGroupSize: parsed.data.maxGroupSize,
      status: "NOT_STARTED",
      stages: {
        createMany: {
          data:
            parsed.data.stages.length > 0
              ? parsed.data.stages.map((s, idx) => ({
                  name: s.name,
                  description: s.description || null,
                  order: idx + 1,
                  guideText: s.guideText || null,
                  exampleAssetUrl: s.exampleAssetUrl || null,
                  aiTutorEnabled: s.aiTutorEnabled ?? true,
                }))
              : DEFAULT_PROJECT_STAGES_DATA.map((s) => ({
                  name: s.name,
                  description: s.description,
                  order: s.order,
                  guideText: s.guideText,
                  aiTutorEnabled: s.aiTutorEnabled,
                })),
        },
      },
    },
  })

  return ok({
    project: {
      id: project.id,
      name: project.name,
    },
  }, 201)
}
