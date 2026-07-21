import { STUDENT_PROJECT_STATUS, type StudentProjectDisplayStatus } from "@/lib/ui-labels"

export type { StudentProjectDisplayStatus }

export function mapStudentProjectStatus(input: {
  hasMembership: boolean
  projectCompletedAt: Date | null | undefined
}): StudentProjectDisplayStatus {
  if (!input.hasMembership) return STUDENT_PROJECT_STATUS.notStarted
  if (input.projectCompletedAt) return STUDENT_PROJECT_STATUS.completed
  return STUDENT_PROJECT_STATUS.inProgress
}
