import { UserRole } from "@prisma/client"
import { requireRole } from "@/lib/auth"
import { buildFullHealth, fetchCollaborationMetricsByGroup } from "@/lib/collab-health"
import { fail } from "@/lib/http"
import { getGroupUpdateStatus, getTeacherProject, resolveGroupLastActivityAt, summarizeGroupProgress } from "@/lib/teacher-control"

function csvEscape(value: string | number | null | undefined): string {
  const s = value === null || value === undefined ? "" : String(value)
  const t = s.replace(/"/g, '""')
  if (/[",\n\r]/.test(t)) return `"${t}"`
  return t
}

function asciiFilename(name: string) {
  const base = name
    .replace(/[\r\n"/\\?*:|<>]+/g, "_")
    .replace(/[^\x20-\x7E]+/g, "_")
    .slice(0, 48)
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "")
  return base || "project"
}

export async function GET(_: Request, context: { params: Promise<{ projectId: string }> }) {
  const user = await requireRole(UserRole.TEACHER)
  if (user === "forbidden") return fail("You don't have permission", 403)
  if (!user) return fail("Not signed in", 401)

  const { projectId } = await context.params
  const project = await getTeacherProject(projectId, user.id)
  if (!project) return fail("Project not found or you don't have access", 404)

  const groupIds = project.groups.map((g) => g.id)
  const metricsByGroup = await fetchCollaborationMetricsByGroup(projectId, groupIds)

  const header = [
    "Course name",
    "Project name",
    "Team name",
    "Member count",
    "Members",
    "Current stage",
    "Progress percent",
    "Completed stages",
    "Total stages",
    "Update status",
    "Collaboration score",
    "Collaboration rating",
    "Student discussion posts (30d)",
    "Student discussion replies (30d)",
    "Draft snapshots (7d)",
    "Showcase peer comments (30d)",
    "Instructor feedback (30d)",
    "Published stage blocks",
    "Completed stage blocks",
    "Inactive members",
  ]

  const lines: string[] = [header.map(csvEscape).join(",")]

  for (const group of project.groups) {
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
    const members = group.memberships.map((m) => m.user.name).join("; ")
    lines.push(
      [
        project.course.name,
        project.name,
        group.name,
        group.memberships.length,
        members,
        progress.currentStage,
        progress.progressPercent,
        progress.completed,
        progress.total,
        update.label,
        health.score,
        health.label,
        health.discussionPosts30d,
        health.discussionReplies30d,
        health.draftSnapshots7d,
        health.stageWorkComments30d,
        health.interventions30d,
        health.publishedStages,
        health.completedStages,
        health.inactiveMemberCount,
      ]
        .map(csvEscape)
        .join(","),
    )
  }

  const csvBody = `\uFEFF${lines.join("\n")}`
  const fname = `PBL_${asciiFilename(project.name)}_${new Date().toISOString().slice(0, 10)}.csv`

  return new Response(csvBody, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${fname}"`,
    },
  })
}
