import { prisma } from "@/lib/db"
import { fail, ok } from "@/lib/http"
import { requireAuth } from "@/lib/auth"
import { getAccessibleProject, getMyProjectMembership, toRelativeTime } from "@/lib/project-collab"

export async function GET(request: Request, context: { params: Promise<{ projectId: string }> }) {
  const user = await requireAuth()
  if (!user) return fail("Not signed in", 401)

  const { projectId } = await context.params
  const project = await getAccessibleProject(projectId, user)
  if (!project) return fail("Project not found or you don't have access", 404)

  const { searchParams } = new URL(request.url)
  const stageId = searchParams.get("stageId") || undefined
  const q = searchParams.get("q")?.trim()
  const sort = searchParams.get("sort") === "popular" ? "popular" : "latest"

  const membership = user.role === "STUDENT" ? await getMyProjectMembership(projectId, user.id) : null

  const works = await prisma.stageWork.findMany({
    where: {
      projectId,
      isPublished: true,
      ...(stageId ? { stageId } : {}),
      ...(q
        ? {
            OR: [
              { publicContent: { contains: q } },
              { group: { name: { contains: q } } },
              { stage: { name: { contains: q } } },
            ],
          }
        : {}),
    },
    include: {
      group: { select: { id: true, name: true } },
      stage: { select: { id: true, name: true, order: true } },
      likes: { where: { userId: user.id }, select: { id: true } },
      _count: { select: { likes: true, comments: true } },
    },
    orderBy: sort === "latest" ? { publishedAt: "desc" } : { publishedAt: "desc" },
  })

  const sorted = sort === "popular" ? [...works].sort((a, b) => b._count.likes - a._count.likes) : works

  return ok({
    stages: project.stages.map((stage) => ({ id: stage.id, name: stage.name })),
    myGroupId: membership?.groupId ?? null,
    items: sorted.map((work) => ({
      id: work.id,
      groupId: work.groupId,
      teamName: work.group.name,
      stageId: work.stageId,
      stageName: work.stage.name,
      blockTitle: `${work.stage.name} deliverable`,
      summary: (work.publicContent || "").replace(/\s+/g, " ").slice(0, 160),
      content: work.publicContent || "",
      attachmentUrl: work.attachmentUrl,
      attachmentName: work.attachmentName,
      likes: work._count.likes,
      comments: work._count.comments,
      isLiked: work.likes.length > 0,
      publishedAt: work.publishedAt?.toISOString() ?? null,
      time: toRelativeTime(work.publishedAt),
      isMine: membership?.groupId === work.groupId,
    })),
  })
}
