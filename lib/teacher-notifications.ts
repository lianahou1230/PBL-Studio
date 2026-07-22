import type { NotificationType } from "@prisma/client"
import { prisma } from "@/lib/db"

const MENTION_PATTERN = /@Instructor|@老师/

export function contentMentionsTeacher(content: string) {
  return MENTION_PATTERN.test(content)
}

type NotifyTeacherInput = {
  teacherId: string
  type: Extract<NotificationType, "TEACHER_MENTION" | "TEACHER_REPLY">
  title: string
  message: string
  source?: string
  projectId: string
  groupId: string
  stageId?: string
}

export async function notifyTeacher(input: NotifyTeacherInput) {
  await prisma.notification.create({
    data: {
      userId: input.teacherId,
      type: input.type,
      title: input.title,
      message: input.message,
      source: input.source,
      projectId: input.projectId,
      groupId: input.groupId,
      stageId: input.stageId,
    },
  })
}
