import type { SessionUser } from "@/lib/auth"
import { activeCourseMembership } from "@/lib/active-course-member"
import { prisma } from "@/lib/db"

export async function getAccessibleProject(projectId: string, user: SessionUser) {
  return prisma.project.findFirst({
    where:
      user.role === "TEACHER"
        ? { id: projectId, course: { teacherId: user.id } }
        : { id: projectId, course: { members: { some: activeCourseMembership(user.id) } } },
    include: {
      course: {
        select: {
          id: true,
          name: true,
          teacherId: true,
        },
      },
      stages: {
        orderBy: { order: "asc" },
      },
    },
  })
}

export async function getMyProjectMembership(projectId: string, userId: string) {
  return prisma.groupMembership.findUnique({
    where: {
      projectId_userId: {
        projectId,
        userId,
      },
    },
    include: {
      group: {
        include: {
          memberships: {
            include: {
              user: {
                select: { id: true, name: true, avatarUrl: true },
              },
            },
            orderBy: { joinedAt: "asc" },
          },
        },
      },
    },
  })
}

export function stageStatusFromWork(work: { status: string; draftContent: string; isPublished: boolean }) {
  if (work.status === "COMPLETED") return "completed"
  if (work.status === "IN_PROGRESS" || work.draftContent.trim() || work.isPublished) return "in_progress"
  return "not_started"
}

export function toRelativeTime(value: Date | string | null | undefined) {
  if (!value) return ""
  const date = typeof value === "string" ? new Date(value) : value
  const seconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000))
  if (seconds < 60) return "just now"
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  return `${days}d ago`
}

export function formatRelativeUpdateTime(value: Date | string | null | undefined) {
  const relative = toRelativeTime(value)
  return relative ? `Updated ${relative}` : "No updates yet"
}

/** Legacy intervention-synced posts used these titles. Must be NULL-safe: `NOT { title }` excludes NULL in SQL. */
export const LEGACY_TEACHER_GUIDE_POST_TITLE = "Instructor guidance"
export const LEGACY_TEACHER_GUIDE_POST_TITLE_ZH = "教师指导"

export function excludeLegacyTeacherGuidePosts() {
  return {
    OR: [
      { title: null },
      {
        AND: [
          { title: { not: LEGACY_TEACHER_GUIDE_POST_TITLE } },
          { title: { not: LEGACY_TEACHER_GUIDE_POST_TITLE_ZH } },
        ],
      },
    ],
  }
}
