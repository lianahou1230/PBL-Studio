import { prisma } from "@/lib/db"
import { fail, ok } from "@/lib/http"
import { requireAuth } from "@/lib/auth"
import { getAccessibleProject } from "@/lib/project-collab"

export async function POST(_: Request, context: { params: Promise<{ stageWorkId: string }> }) {
  const user = await requireAuth()
  if (!user) return fail("Not signed in", 401)

  const { stageWorkId } = await context.params
  const work = await prisma.stageWork.findUnique({
    where: { id: stageWorkId },
    select: { id: true, projectId: true, isPublished: true },
  })
  if (!work || !work.isPublished) return fail("Showcase item not found", 404)

  const project = await getAccessibleProject(work.projectId, user)
  if (!project) return fail("You don't have permission", 403)

  const existing = await prisma.stageWorkLike.findUnique({
    where: { stageWorkId_userId: { stageWorkId, userId: user.id } },
  })
  if (existing) {
    await prisma.stageWorkLike.delete({ where: { id: existing.id } })
  } else {
    await prisma.stageWorkLike.create({ data: { stageWorkId, userId: user.id } })
  }

  const likes = await prisma.stageWorkLike.count({ where: { stageWorkId } })
  return ok({ liked: !existing, likes })
}
