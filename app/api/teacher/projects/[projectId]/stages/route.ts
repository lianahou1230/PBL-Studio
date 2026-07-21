import { Prisma, UserRole } from "@prisma/client"
import { z } from "zod"
import { prisma } from "@/lib/db"
import { fail, ok } from "@/lib/http"
import { requireRole } from "@/lib/auth"

const selfCheckItemSchema = z.object({
  id: z.string().trim().min(1).max(64),
  label: z.string().trim().min(1).max(200),
})

const patchSchema = z.object({
  stages: z.array(
    z.object({
      id: z.string().min(1),
      guideText: z.string().nullable().optional(),
      exampleAssetUrl: z.string().nullable().optional(),
      aiTutorEnabled: z.boolean().optional(),
      /** Pass [] or null to clear this stage's self-check list */
      selfCheckItems: z.array(selfCheckItemSchema).max(12).nullable().optional(),
    }),
  ),
})

/** Instructor batch-updates project stage block settings */
export async function PATCH(request: Request, context: { params: Promise<{ projectId: string }> }) {
  const user = await requireRole(UserRole.TEACHER)
  if (!user) {
    return fail("Not signed in", 401)
  }
  if (user === "forbidden") {
    return fail("Only instructors can edit project stages", 403)
  }

  const { projectId } = await context.params
  const project = await prisma.project.findFirst({
    where: { id: projectId, course: { teacherId: user.id } },
    select: { id: true },
  })
  if (!project) {
    return fail("Project not found or you don't have access", 404)
  }

  const body = await request.json().catch(() => null)
  const parsed = patchSchema.safeParse(body)
  if (!parsed.success) {
    return fail("Invalid request parameters", 400)
  }

  for (const row of parsed.data.stages) {
    const stage = await prisma.projectStage.findFirst({
      where: { id: row.id, projectId },
      select: { id: true },
    })
    if (!stage) continue
    const data: Prisma.ProjectStageUpdateInput = {
      ...(row.guideText !== undefined ? { guideText: row.guideText } : {}),
      ...(row.exampleAssetUrl !== undefined ? { exampleAssetUrl: row.exampleAssetUrl } : {}),
      ...(row.aiTutorEnabled !== undefined ? { aiTutorEnabled: row.aiTutorEnabled } : {}),
    }
    if (row.selfCheckItems !== undefined) {
      data.selfCheckItems =
        row.selfCheckItems && row.selfCheckItems.length > 0 ? row.selfCheckItems : Prisma.DbNull
    }

    await prisma.projectStage.update({
      where: { id: row.id },
      data,
    })
  }

  const stages = await prisma.projectStage.findMany({
    where: { projectId },
    orderBy: { order: "asc" },
  })

  return ok({ stages })
}
