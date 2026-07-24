import { prisma } from "@/lib/db"
import { excludeLegacyTeacherGuidePosts } from "@/lib/project-collab"

export type GroupUpdateStatus = "normal" | "warning" | "danger"

export function daysSince(value: Date | null | undefined) {
  if (!value) return null
  return Math.floor(Math.max(0, Date.now() - value.getTime()) / 86_400_000)
}

export function getGroupUpdateStatus(value: Date | null | undefined): {
  status: GroupUpdateStatus
  lastUpdateDays: number | null
  label: string
} {
  const days = daysSince(value)
  if (days === null) return { status: "danger", lastUpdateDays: null, label: "No updates yet" }
  if (days <= 1) return { status: "normal", lastUpdateDays: days, label: "On track (≤1 day)" }
  if (days <= 3) return { status: "warning", lastUpdateDays: days, label: "Quiet (2–3 days)" }
  return { status: "danger", lastUpdateDays: days, label: "Needs attention (>3 days)" }
}

export async function getTeacherProject(projectId: string, teacherId: string) {
  return prisma.project.findFirst({
    where: { id: projectId, course: { teacherId } },
    include: {
      course: { select: { id: true, name: true } },
      stages: { orderBy: { order: "asc" } },
      groups: {
        include: {
          memberships: {
            include: { user: { select: { id: true, name: true, email: true, lastActiveAt: true } } },
            orderBy: { joinedAt: "asc" },
          },
          stageWorks: {
            include: {
              stage: { select: { id: true, name: true, order: true } },
              _count: { select: { comments: true, likes: true } },
            },
          },
        },
        orderBy: { createdAt: "asc" },
      },
    },
  })
}

export async function getTeacherGroup(groupId: string, teacherId: string) {
  return prisma.group.findFirst({
    where: { id: groupId, project: { course: { teacherId } } },
    include: {
      project: {
        include: {
          course: { select: { id: true, name: true } },
          stages: { orderBy: { order: "asc" } },
        },
      },
      memberships: {
        include: { user: { select: { id: true, name: true, email: true, avatarUrl: true, lastActiveAt: true } } },
        orderBy: { joinedAt: "asc" },
      },
      stageWorks: {
        include: {
          stage: { select: { id: true, name: true, order: true, guideText: true } },
          likes: true,
          comments: {
            include: {
              author: { select: { id: true, name: true, role: true } },
              group: { select: { id: true, name: true } },
              likes: { where: { userId: teacherId }, select: { id: true } },
              replies: {
                include: {
                  author: { select: { id: true, name: true, role: true } },
                  group: { select: { id: true, name: true } },
                  likes: { where: { userId: teacherId }, select: { id: true } },
                  _count: { select: { likes: true } },
                },
                orderBy: { createdAt: "asc" },
              },
              _count: { select: { likes: true } },
            },
            where: { parentId: null },
            orderBy: { createdAt: "desc" },
          },
          _count: { select: { comments: true, likes: true } },
        },
      },
      posts: {
        where: excludeLegacyTeacherGuidePosts(),
        include: {
          author: { select: { id: true, name: true, role: true } },
          stage: { select: { id: true, name: true } },
          likes: {
            where: { userId: teacherId },
            select: { id: true },
          },
          replies: {
            include: {
              author: { select: { id: true, name: true, role: true } },
              likes: {
                where: { userId: teacherId },
                select: { id: true },
              },
              _count: { select: { likes: true } },
            },
            orderBy: { createdAt: "asc" },
          },
          _count: { select: { likes: true, replies: true } },
        },
        orderBy: { createdAt: "desc" },
      },
      interventions: {
        include: { stage: { select: { id: true, name: true } }, teacher: { select: { id: true, name: true } } },
        orderBy: { createdAt: "desc" },
      },
    },
  })
}

/**
 * Resolve the latest *student/work* activity timestamp for update-status traffic lights.
 * Do not fall back to Group.updatedAt — row create/touch is not process activity
 * (DEF-B06-001: null lastActivityAt + no stage works must remain "No updates yet").
 */
export function resolveGroupLastActivityAt(
  group: { lastActivityAt: Date | null },
  stageWorks: Array<{ updatedAt: Date }> = [],
): Date | null {
  let latest: Date | null = group.lastActivityAt ?? null
  for (const work of stageWorks) {
    if (!latest || work.updatedAt > latest) latest = work.updatedAt
  }
  return latest
}

export function summarizeGroupProgress(stages: Array<{ id: string; name: string; order: number }>, works: Array<{ stageId: string; status: string; draftContent: string; updatedAt: Date; completedAt: Date | null }>) {
  const worksByStageId = new Map(works.map((work) => [work.stageId, work]))
  const orderedStages = [...stages].sort((a, b) => a.order - b.order)

  const isWorkStarted = (work: { status: string; draftContent: string } | undefined) => {
    if (!work) return false
    return work.status === "IN_PROGRESS" || work.status === "COMPLETED" || Boolean(work.draftContent.trim())
  }

  const completed = orderedStages.filter((stage) => worksByStageId.get(stage.id)?.status === "COMPLETED").length
  const hasStarted = orderedStages.some((stage) => isWorkStarted(worksByStageId.get(stage.id)))

  // Current stage = first incomplete stage by order; else "Not started"; if all done, last stage name
  let currentStage = "Not started"
  if (hasStarted) {
    const activeStage =
      orderedStages.find((stage) => worksByStageId.get(stage.id)?.status !== "COMPLETED") ??
      orderedStages[orderedStages.length - 1]
    currentStage = activeStage?.name ?? "Not started"
  }

  return {
    completed,
    total: orderedStages.length,
    progressPercent: orderedStages.length ? Math.round((completed / orderedStages.length) * 100) : 0,
    currentStage,
  }
}
