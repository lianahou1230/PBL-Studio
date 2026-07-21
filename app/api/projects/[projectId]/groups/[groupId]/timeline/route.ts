import { UserRole } from "@prisma/client"
import { prisma } from "@/lib/db"
import { fail, ok } from "@/lib/http"
import { requireAuth } from "@/lib/auth"

type TimelineEventDto = {
  id: string
  at: string
  kind: "snapshot" | "publish" | "complete" | "discussion" | "intervention" | "comment"
  title: string
  detail?: string
  stageName: string | null
  actor: string | null
}

export async function GET(_: Request, context: { params: Promise<{ projectId: string; groupId: string }> }) {
  const user = await requireAuth()
  if (!user) return fail("Not signed in", 401)

  const { projectId, groupId } = await context.params

  const group = await prisma.group.findFirst({
    where: { id: groupId, projectId },
    include: {
      project: { include: { course: { select: { teacherId: true } } } },
      memberships: { where: { userId: user.id }, select: { id: true } },
    },
  })
  if (!group) return fail("Team not found", 404)

  const isTeacher = user.role === UserRole.TEACHER && group.project.course.teacherId === user.id
  const isMember = user.role === UserRole.STUDENT && group.memberships.length > 0
  if (!isTeacher && !isMember) return fail("You don't have permission to view this timeline", 403)

  const [snapshots, interventions, posts, comments, works] = await Promise.all([
    prisma.stageWorkSnapshot.findMany({
      where: { stageWork: { groupId } },
      orderBy: { createdAt: "desc" },
      take: 80,
      include: {
        createdBy: { select: { name: true } },
        stageWork: { include: { stage: { select: { name: true } } } },
      },
    }),
    prisma.teacherIntervention.findMany({
      where: { groupId },
      orderBy: { createdAt: "desc" },
      take: 40,
      include: { teacher: { select: { name: true } }, stage: { select: { name: true } } },
    }),
    prisma.discussionPost.findMany({
      where: { projectId, groupId },
      orderBy: { createdAt: "desc" },
      take: 40,
      include: { author: { select: { name: true } }, stage: { select: { name: true } } },
    }),
    prisma.stageWorkComment.findMany({
      where: { stageWork: { groupId }, parentId: null },
      orderBy: { createdAt: "desc" },
      take: 40,
      include: {
        author: { select: { name: true } },
        stageWork: { include: { stage: { select: { name: true } } } },
      },
    }),
    prisma.stageWork.findMany({
      where: { groupId },
      include: { stage: { select: { name: true } } },
    }),
  ])

  const events: TimelineEventDto[] = []

  for (const snap of snapshots) {
    const preview = snap.content.trim().slice(0, 120)
    events.push({
      id: `snap-${snap.id}`,
      at: snap.createdAt.toISOString(),
      kind: "snapshot",
      title: "Draft saved",
      detail: preview ? `${preview}${snap.content.trim().length > 120 ? "…" : ""}` : undefined,
      stageName: snap.stageWork.stage.name,
      actor: snap.createdBy.name,
    })
  }

  for (const row of works) {
    if (row.isPublished && row.publishedAt) {
      events.push({
        id: `pub-${row.id}`,
        at: row.publishedAt.toISOString(),
        kind: "publish",
        title: "Published to showcase",
        stageName: row.stage.name,
        actor: null,
      })
    }
    if (row.status === "COMPLETED" && row.completedAt) {
      events.push({
        id: `done-${row.id}`,
        at: row.completedAt.toISOString(),
        kind: "complete",
        title: "Stage completed",
        stageName: row.stage.name,
        actor: null,
      })
    }
  }

  for (const inv of interventions) {
    events.push({
      id: `inv-${inv.id}`,
      at: inv.createdAt.toISOString(),
      kind: "intervention",
      title: "Instructor feedback",
      detail: inv.content.trim().slice(0, 200),
      stageName: inv.stage?.name ?? null,
      actor: inv.teacher.name,
    })
  }

  for (const post of posts) {
    events.push({
      id: `post-${post.id}`,
      at: post.createdAt.toISOString(),
      kind: "discussion",
      title: post.title?.trim() ? `Discussion: ${post.title}` : "Team discussion",
      detail: post.content.trim().slice(0, 160),
      stageName: post.stage?.name ?? null,
      actor: post.author.name,
    })
  }

  for (const c of comments) {
    events.push({
      id: `cmt-${c.id}`,
      at: c.createdAt.toISOString(),
      kind: "comment",
      title: "Peer comment",
      detail: c.content.trim().slice(0, 160),
      stageName: c.stageWork.stage.name,
      actor: c.author.name,
    })
  }

  events.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())

  return ok({ events: events.slice(0, 150) })
}
