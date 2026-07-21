import { UserRole } from "@prisma/client"
import { buildFullHealth, fetchCollaborationMetricsByGroup } from "@/lib/collab-health"
import { fail, ok } from "@/lib/http"
import { requireRole } from "@/lib/auth"
import { getGroupUpdateStatus, getTeacherProject, resolveGroupLastActivityAt, summarizeGroupProgress } from "@/lib/teacher-control"

export async function GET(_: Request, context: { params: Promise<{ projectId: string }> }) {
  const user = await requireRole(UserRole.TEACHER)
  if (user === "forbidden") return fail("You don't have permission", 403)
  if (!user) return fail("Not signed in", 401)

  const { projectId } = await context.params
  const project = await getTeacherProject(projectId, user.id)
  if (!project) return fail("Project not found or you don't have access", 404)

  const totalGroups = project.groups.length
  const stages = project.stages.map((stage) => {
    const stageWorks = project.groups.flatMap((group) => group.stageWorks.filter((work) => work.stageId === stage.id))
    const entered = stageWorks.filter((work) => work.draftContent.trim() || work.status !== "NOT_STARTED" || work.isPublished).length
    const completed = stageWorks.filter((work) => work.status === "COMPLETED").length
    return {
      id: stage.id,
      name: stage.name,
      groupsEnteredPercent: totalGroups ? Math.round((entered / totalGroups) * 100) : 0,
      // Completion is among teams that have entered this stage (not all project teams).
      completionPercent: entered ? Math.round((completed / entered) * 100) : 0,
      isActive: entered > 0,
    }
  })

  const groupIds = project.groups.map((g) => g.id)
  const metricsByGroup = await fetchCollaborationMetricsByGroup(projectId, groupIds)

  const groups = project.groups.map((group) => {
    const progress = summarizeGroupProgress(project.stages, group.stageWorks)
    const activityAt = resolveGroupLastActivityAt(group, group.stageWorks)
    const update = getGroupUpdateStatus(activityAt)
    const raw = metricsByGroup[group.id]
    const health = buildFullHealth(
      raw ?? {
        discussionPosts30d: 0,
        discussionReplies30d: 0,
        draftSnapshots7d: 0,
        stageWorkComments30d: 0,
        interventions30d: 0,
        publishedStages: 0,
        completedStages: 0,
        inactiveMemberCount: 0,
      },
      update.status,
    )
    return {
      id: group.id,
      name: group.name,
      currentStage: progress.currentStage,
      progressPercent: progress.progressPercent,
      completedStages: progress.completed,
      totalStages: progress.total,
      updateStatus: update.status,
      updateStatusLabel: update.label,
      lastUpdateDays: update.lastUpdateDays,
      memberCount: group.memberships.length,
      members: group.memberships.map((membership, index) => ({
        id: membership.userId,
        name: membership.user.name,
        isLeader: membership.isLeader || index === 0,
      })),
      health,
    }
  })

  return ok({
    project: {
      id: project.id,
      name: project.name,
      courseName: project.course.name,
    },
    stages,
    groups,
  })
}
