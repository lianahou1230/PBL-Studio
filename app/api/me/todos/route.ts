import { GroupApplicationStatus } from "@prisma/client"
import { prisma } from "@/lib/db"
import { fail, ok } from "@/lib/http"
import { requireAuth } from "@/lib/auth"
import { activeCourseMembership } from "@/lib/active-course-member"
import { toRelativeTime } from "@/lib/project-collab"
import {
  isApplicationApprovedTitle,
  isApplicationRejectedTitle,
  isInstructorReminderTitle,
} from "@/lib/ui-labels"

function mapTodoType(
  notificationType: string,
  title?: string,
): "feedback" | "reply" | "cross_group" | "reminder" | "team" | "announcement" {
  if (
    (title && (isApplicationRejectedTitle(title) || isApplicationApprovedTitle(title))) ||
    notificationType === "GROUP_APPLICATION_PENDING" ||
    notificationType === "GROUP_APPLICATION_REJECTED" ||
    notificationType === "GROUP_APPLICATION_APPROVED"
  ) {
    return "team"
  }
  if (notificationType === "TEACHER_INTERVENTION") {
    return title && isInstructorReminderTitle(title) ? "reminder" : "feedback"
  }
  if (notificationType === "STUDENT_MESSAGE_REPLY") return "reply"
  if (notificationType === "CROSS_GROUP_COMMENT") return "cross_group"
  if (notificationType === "COURSE_ANNOUNCEMENT") return "announcement"
  return "reminder"
}

type TodoItem = {
  id: string
  message: string
  detail: string
  type: ReturnType<typeof mapTodoType>
  notificationType: string
  source: string | null
  projectId: string | null
  courseId: string | null
  groupId: string | null
  stageId: string | null
  time: string
  attachmentUrl: string | null
  attachmentName: string | null
  linkUrl: string | null
  /** Sticky todos: click navigates but item stays until the underlying action is done */
  stickyUntilResolved?: boolean
}

export async function GET() {
  const user = await requireAuth()
  if (!user) return fail("Not signed in", 401)

  const notifications = await prisma.notification.findMany({
    where: { userId: user.id, readAt: null },
    orderBy: { createdAt: "desc" },
    take: 20,
    include: {
      intervention: {
        select: {
          attachmentUrl: true,
          attachmentName: true,
          linkUrl: true,
        },
      },
    },
  })

  const projectIds = [
    ...new Set(notifications.map((item) => item.projectId).filter((id): id is string => Boolean(id))),
  ]
  const projects =
    projectIds.length > 0
      ? await prisma.project.findMany({
          where: { id: { in: projectIds } },
          select: { id: true, courseId: true },
        })
      : []
  const courseIdByProjectId = new Map(projects.map((project) => [project.id, project.courseId]))

  const todos: TodoItem[] = notifications.map((item) => {
    const uiType = mapTodoType(item.type, item.title)
    const notificationType = isApplicationRejectedTitle(item.title)
      ? "GROUP_APPLICATION_REJECTED"
      : isApplicationApprovedTitle(item.title)
        ? "GROUP_APPLICATION_APPROVED"
        : item.type
    return {
      id: item.id,
      message: item.title,
      detail: item.message,
      type: uiType,
      notificationType,
      source: item.source,
      projectId: item.projectId,
      courseId: item.projectId ? (courseIdByProjectId.get(item.projectId) ?? null) : null,
      groupId: item.groupId,
      stageId: item.stageId,
      time: toRelativeTime(item.createdAt),
      attachmentUrl: item.intervention?.attachmentUrl ?? null,
      attachmentName: item.intervention?.attachmentName ?? null,
      linkUrl: item.intervention?.linkUrl ?? null,
    }
  })

  if (user.role === "STUDENT") {
    const memberships = await prisma.groupMembership.findMany({
      where: { userId: user.id },
      include: {
        group: {
          select: {
            id: true,
            name: true,
            projectId: true,
            projectCompletedAt: true,
            memberships: {
              orderBy: { joinedAt: "asc" },
              select: { userId: true, isLeader: true },
              take: 1,
            },
            project: {
              select: {
                id: true,
                name: true,
                courseId: true,
                course: { select: { name: true } },
              },
            },
            applications: {
              where: { status: GroupApplicationStatus.PENDING },
              select: { id: true },
            },
          },
        },
      },
    })

    for (const membership of memberships) {
      const group = membership.group
      if (group.projectCompletedAt) continue
      const firstMemberId = group.memberships[0]?.userId
      const isLeader = membership.isLeader || firstMemberId === user.id
      if (!isLeader) continue
      const pendingCount = group.applications.length
      if (pendingCount <= 0) continue

      todos.push({
        id: `synthetic:group-pending:${group.id}`,
        message: "Pending join requests",
        detail: `"${group.name}" has ${pendingCount} pending join request${pendingCount === 1 ? "" : "s"}. Review when you can.`,
        type: "team",
        notificationType: "GROUP_APPLICATION_PENDING",
        source: `${group.project.course.name} - ${group.project.name}`,
        projectId: group.projectId,
        courseId: group.project.courseId,
        groupId: group.id,
        stageId: null,
        time: "",
        attachmentUrl: null,
        attachmentName: null,
        linkUrl: null,
        stickyUntilResolved: true,
      })
    }

    const courseMemberships = await prisma.courseMember.findMany({
      where: activeCourseMembership(user.id),
      select: {
        courseId: true,
        course: {
          select: {
            id: true,
            name: true,
            announcements: {
              orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
              select: {
                id: true,
                title: true,
                createdAt: true,
                reads: {
                  where: { userId: user.id },
                  select: { id: true },
                },
              },
            },
          },
        },
      },
    })

    let unreadAnnouncementCount = 0
    for (const membership of courseMemberships) {
      for (const announcement of membership.course.announcements) {
        if (announcement.reads.length > 0) continue
        if (unreadAnnouncementCount >= 10) break
        todos.push({
          id: `synthetic:announcement:${announcement.id}`,
          message: "New course announcement",
          detail: announcement.title,
          type: "announcement",
          notificationType: "COURSE_ANNOUNCEMENT",
          source: membership.course.name,
          projectId: null,
          courseId: membership.course.id,
          groupId: null,
          stageId: null,
          time: toRelativeTime(announcement.createdAt),
          attachmentUrl: null,
          attachmentName: null,
          linkUrl: null,
        })
        unreadAnnouncementCount += 1
      }
      if (unreadAnnouncementCount >= 10) break
    }
  }

  todos.sort((a, b) => {
    // sticky / notifications without time last among equals; prefer items with newer relative meaning via insertion
    if (a.stickyUntilResolved && !b.stickyUntilResolved) return -1
    if (!a.stickyUntilResolved && b.stickyUntilResolved) return 1
    return 0
  })

  return ok({ todos: todos.slice(0, 30) })
}
