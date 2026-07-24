import { UserRole } from "@prisma/client"
import { prisma } from "@/lib/db"
import { fail, ok } from "@/lib/http"
import { requireRole } from "@/lib/auth"
import { getGroupUpdateStatus, resolveGroupLastActivityAt } from "@/lib/teacher-control"
import { toRelativeTime } from "@/lib/project-collab"

function groupActivityAt(group: {
  lastActivityAt: Date | null
  stageWorks: Array<{ updatedAt: Date }>
}) {
  return resolveGroupLastActivityAt(group, group.stageWorks)
}

export async function GET() {
  const user = await requireRole(UserRole.TEACHER)
  if (user === "forbidden") return fail("You don't have permission", 403)
  if (!user) return fail("Not signed in", 401)

  const courses = await prisma.course.findMany({
    where: { teacherId: user.id },
    include: {
      members: { where: { leftAt: null }, select: { id: true } },
      projects: {
        include: {
          groups: {
            include: {
              stageWorks: true,
            },
          },
        },
      },
    },
    orderBy: { createdAt: "desc" },
  })

  const projects = courses.flatMap((course) =>
    course.projects.map((project) => ({
      ...project,
      courseName: course.name,
    })),
  )
  const groups = projects.flatMap((project) =>
    project.groups.map((group) => ({
      ...group,
      projectName: project.name,
      courseName: project.courseName,
      projectId: project.id,
    })),
  )

  const activeGroups = groups.filter((group) => {
    const at = groupActivityAt(group)
    if (!at) return false
    const days = (Date.now() - at.getTime()) / 86_400_000
    return days <= 7
  })
  const dangerGroups = groups.filter((group) => getGroupUpdateStatus(groupActivityAt(group)).status === "danger")

  const publishedWorks = await prisma.stageWork.findMany({
    where: { project: { course: { teacherId: user.id } }, isPublished: true },
    include: {
      stage: { select: { id: true, name: true } },
      group: { select: { id: true, name: true } },
      _count: { select: { likes: true, comments: true } },
    },
  })

  const popularStage = Object.entries(
    publishedWorks.reduce<Record<string, { name: string; score: number }>>((acc, work) => {
      const current = acc[work.stageId] ?? { name: work.stage.name, score: 0 }
      current.score += work._count.likes + work._count.comments
      acc[work.stageId] = current
      return acc
    }, {}),
  )
    .map(([, value]) => value)
    .sort((a, b) => b.score - a.score)[0]

  const studentActivity = await prisma.user.findMany({
    where: {
      role: UserRole.STUDENT,
      groupMemberships: { some: { project: { course: { teacherId: user.id } } } },
    },
    include: {
      _count: { select: { posts: true, replies: true, stageComments: true, stageWorkLikes: true } },
      groupMemberships: {
        where: { project: { course: { teacherId: user.id } } },
        include: { group: { select: { name: true } } },
        take: 1,
      },
    },
  })
  const mostActiveStudent = studentActivity
    .map((student) => ({
      name: student.name,
      groupName: student.groupMemberships[0]?.group.name ?? "",
      score: student._count.posts + student._count.replies + student._count.stageComments + student._count.stageWorkLikes,
    }))
    .sort((a, b) => b.score - a.score)[0]

  const riskQueue = groups
    .map((group) => {
      const activityAt = groupActivityAt(group)
      const update = getGroupUpdateStatus(activityAt)
      if (update.status === "normal") return null
      const prefix = update.status === "danger" ? "Needs attention" : "Quiet"
      return {
        id: `risk-${group.id}`,
        type: "system" as const,
        message: `"${group.projectName}" ${group.name}: ${prefix} (${update.label})`,
        time: activityAt ? toRelativeTime(activityAt) : "No updates yet",
        priority: update.status === "danger" ? ("danger" as const) : ("warning" as const),
        projectId: group.projectId,
        groupId: group.id,
        projectName: group.projectName,
        groupName: group.name,
        updateStatusLabel: update.label,
        lastUpdateDays: update.lastUpdateDays,
      }
    })
    .filter((row): row is NonNullable<typeof row> => row !== null)
    .sort((a, b) => {
      const rank = (p: "danger" | "warning") => (p === "danger" ? 0 : 1)
      const byPriority = rank(a.priority) - rank(b.priority)
      if (byPriority !== 0) return byPriority
      const score = (d: number | null) => (d === null ? 999 : d)
      return score(b.lastUpdateDays) - score(a.lastUpdateDays)
    })
    .slice(0, 100)

  const alerts = riskQueue.filter((item) => item.priority === "danger").slice(0, 5)

  const unreadNotifications = await prisma.notification.findMany({
    where: {
      userId: user.id,
      readAt: null,
      type: { in: ["TEACHER_MENTION", "TEACHER_REPLY"] },
      groupId: { not: null },
      projectId: { not: null },
    },
    orderBy: { createdAt: "desc" },
    take: 50,
  })

  const groupNameById = new Map(groups.map((group) => [group.id, group.name]))
  const projectNameById = new Map(groups.map((group) => [group.projectId, group.projectName]))

  const pendingReminders = unreadNotifications
    .filter((item) => item.groupId && item.projectId)
    .map((item) => {
      const type = item.type === "TEACHER_MENTION" ? ("mention" as const) : ("reply" as const)
      return {
        id: item.id,
        type,
        title: item.title,
        message: item.message,
        time: toRelativeTime(item.createdAt),
        projectId: item.projectId!,
        groupId: item.groupId!,
        projectName: projectNameById.get(item.projectId!) ?? item.source ?? "",
        groupName: groupNameById.get(item.groupId!) ?? "",
        source: item.source,
      }
    })

  return ok({
    stats: [
      { label: "Total courses", value: `${courses.length}`, kind: "courses" },
      { label: "Total projects", value: `${projects.length}`, kind: "projects" },
      { label: "Active teams", value: `${activeGroups.length}`, kind: "activeGroups" },
      { label: "Teams needing attention", value: `${dangerGroups.length}`, kind: "dangerGroups" },
    ],
    analyticsPreview: {
      popularStageName: popularStage?.name ?? "No data yet",
      mostActiveStudent: mostActiveStudent
        ? `${mostActiveStudent.name}${mostActiveStudent.groupName ? ` (${mostActiveStudent.groupName})` : ""}`
        : "No data yet",
    },
    alerts,
    pendingReminders,
    riskQueue,
    courses: courses.map((course) => ({
      id: course.id,
      name: course.name,
      projectCount: course.projects.length,
      studentCount: course.members.length,
    })),
    projects: projects.map((project) => ({
      id: project.id,
      name: project.name,
      courseName: project.courseName,
      totalGroups: project.groups.length,
      activeGroups: project.groups.filter(
        (group) => getGroupUpdateStatus(groupActivityAt(group)).status === "normal",
      ).length,
    })),
  })
}
