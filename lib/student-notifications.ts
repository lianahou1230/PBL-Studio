import { NotificationType } from "@prisma/client"
import { prisma } from "@/lib/db"

import { NOTIFICATION_TITLE } from "@/lib/ui-labels"

/** Student team/interaction notices; type is a stable enum, title carries semantics. */
export const STUDENT_TODO_TITLE = {
  applicationRejected: NOTIFICATION_TITLE.applicationRejected,
  applicationApproved: NOTIFICATION_TITLE.applicationApproved,
} as const

type NotifyStudentInput = {
  userId: string
  type: NotificationType | string
  title: string
  message: string
  source?: string
  projectId: string
  groupId?: string
  stageId?: string
}

export async function notifyStudent(input: NotifyStudentInput) {
  const resolvedType =
    input.type === "GROUP_APPLICATION_REJECTED" ||
    input.type === "GROUP_APPLICATION_APPROVED" ||
    input.title === STUDENT_TODO_TITLE.applicationRejected ||
    input.title === STUDENT_TODO_TITLE.applicationApproved
      ? NotificationType.SYSTEM_ALERT
      : (input.type as NotificationType)

  try {
    await prisma.notification.create({
      data: {
        userId: input.userId,
        type: resolvedType,
        title: input.title,
        message: input.message,
        source: input.source,
        projectId: input.projectId,
        groupId: input.groupId,
        stageId: input.stageId,
      },
    })
    return true
  } catch (error) {
    console.error("[notifyStudent] failed:", error)
    return false
  }
}

export async function notifyGroupMembers(input: {
  groupId: string
  projectId: string
  stageId?: string
  excludeUserId?: string
  title: string
  message: string
  source?: string
}) {
  try {
    const members = await prisma.groupMembership.findMany({
      where: {
        groupId: input.groupId,
        ...(input.excludeUserId ? { userId: { not: input.excludeUserId } } : {}),
      },
      select: { userId: true },
    })
    if (members.length === 0) return

    await prisma.notification.createMany({
      data: members.map((member) => ({
        userId: member.userId,
        type: NotificationType.CROSS_GROUP_COMMENT,
        title: input.title,
        message: input.message,
        source: input.source,
        projectId: input.projectId,
        groupId: input.groupId,
        stageId: input.stageId,
      })),
    })
  } catch (error) {
    console.error("[notifyGroupMembers] failed:", error)
  }
}
