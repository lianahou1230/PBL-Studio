/**
 * Canonical English labels for university engineering PBL classrooms.
 * Prefer these constants for domain strings that cross API ↔ UI boundaries.
 */

export const STUDENT_PROJECT_STATUS = {
  notStarted: "Not started",
  inProgress: "In progress",
  completed: "Completed",
} as const

export type StudentProjectDisplayStatus =
  (typeof STUDENT_PROJECT_STATUS)[keyof typeof STUDENT_PROJECT_STATUS]

/** Accept legacy Chinese status values from older data / caches. */
export function normalizeStudentProjectStatus(value: string | null | undefined): StudentProjectDisplayStatus | null {
  if (!value) return null
  if (value === STUDENT_PROJECT_STATUS.notStarted || value === "未开始") return STUDENT_PROJECT_STATUS.notStarted
  if (value === STUDENT_PROJECT_STATUS.inProgress || value === "进行中") return STUDENT_PROJECT_STATUS.inProgress
  if (value === STUDENT_PROJECT_STATUS.completed || value === "已完成") return STUDENT_PROJECT_STATUS.completed
  return null
}

export const COLLAB_HEALTH_LABEL = {
  strong: "Strong",
  moderate: "Moderate",
  weak: "Weak",
} as const

export type CollabHealthLabel = (typeof COLLAB_HEALTH_LABEL)[keyof typeof COLLAB_HEALTH_LABEL]

export function normalizeCollabHealthLabel(value: string): CollabHealthLabel {
  if (value === COLLAB_HEALTH_LABEL.strong || value === "活跃") return COLLAB_HEALTH_LABEL.strong
  if (value === COLLAB_HEALTH_LABEL.moderate || value === "一般") return COLLAB_HEALTH_LABEL.moderate
  return COLLAB_HEALTH_LABEL.weak
}

export const NOTIFICATION_TITLE = {
  instructorReminder: "Instructor reminder",
  instructorFeedback: "Instructor feedback",
  studentMention: "Mentioned you",
  crossGroupInteraction: "New peer comment",
  applicationApproved: "Team join approved",
  applicationRejected: "Team join declined",
} as const

/** Match both new English and legacy titles. */
export function isInstructorReminderTitle(title: string) {
  return title === NOTIFICATION_TITLE.instructorReminder || title === "教师提醒"
}

export function isApplicationApprovedTitle(title: string) {
  return (
    title === NOTIFICATION_TITLE.applicationApproved ||
    title === "Join request approved" ||
    title === "加入申请已通过"
  )
}

export function isApplicationRejectedTitle(title: string) {
  return (
    title === NOTIFICATION_TITLE.applicationRejected ||
    title === "Join request declined" ||
    title === "加入申请未通过"
  )
}

export function isStudentMentionTitle(title: string) {
  return (
    title === NOTIFICATION_TITLE.studentMention ||
    title === "Student @Instructor" ||
    title === "学生@老师"
  )
}
