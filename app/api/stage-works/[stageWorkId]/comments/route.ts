import { z } from "zod"
import { UserRole, NotificationType } from "@prisma/client"
import { prisma } from "@/lib/db"
import { fail, ok } from "@/lib/http"
import { requireAuth } from "@/lib/auth"
import { getAccessibleProject, getMyProjectMembership } from "@/lib/project-collab"
import { notifyGroupMembers, notifyStudent } from "@/lib/student-notifications"
import { contentMentionsTeacher, notifyTeacher } from "@/lib/teacher-notifications"
import { NOTIFICATION_TITLE } from "@/lib/ui-labels"

const schema = z.object({
  content: z.string().trim().min(1),
  parentId: z.string().optional(),
  attachmentUrl: z.string().trim().optional(),
  attachmentName: z.string().trim().optional(),
})

export async function POST(request: Request, context: { params: Promise<{ stageWorkId: string }> }) {
  const user = await requireAuth()
  if (!user) return fail("Not signed in", 401)

  const body = await request.json().catch(() => null)
  const parsed = schema.safeParse(body)
  if (!parsed.success) return fail("Invalid request parameters", 400)

  const { stageWorkId } = await context.params
  const work = await prisma.stageWork.findUnique({
    where: { id: stageWorkId },
    select: {
      id: true,
      projectId: true,
      groupId: true,
      stageId: true,
      isPublished: true,
      group: { select: { id: true, name: true } },
      stage: { select: { id: true, name: true } },
      project: {
        select: {
          id: true,
          name: true,
          course: { select: { id: true, name: true, teacherId: true } },
        },
      },
    },
  })
  if (!work || !work.isPublished) return fail("Showcase item not found", 404)

  const project = await getAccessibleProject(work.projectId, user)
  if (!project) return fail("You don't have permission to comment here", 403)

  let groupId: string | undefined
  if (user.role === "STUDENT") {
    const membership = await getMyProjectMembership(work.projectId, user.id)
    if (!membership) return fail("Join a team before leaving peer comments", 403)
    groupId = membership.groupId
  }

  let parentComment: {
    id: string
    groupId: string | null
    author: { id: string; role: UserRole; name: string }
  } | null = null
  if (parsed.data.parentId) {
    parentComment = await prisma.stageWorkComment.findFirst({
      where: { id: parsed.data.parentId, stageWorkId, parentId: null },
      select: {
        id: true,
        groupId: true,
        author: { select: { id: true, role: true, name: true } },
      },
    })
    if (!parentComment) return fail("Comment not found", 404)
  }

  if (user.role === UserRole.STUDENT && groupId === work.groupId) {
    if (!parsed.data.parentId) {
      return fail("You can't comment on your own team's work. Browse the showcase to join another team's discussion.", 403)
    }
    const canReply =
      parentComment!.author.role === UserRole.TEACHER ||
      (parentComment!.groupId !== null && parentComment!.groupId !== work.groupId)
    if (!canReply) {
      return fail("You can only reply to comments from other teams or your instructor", 403)
    }
  }

  const comment = await prisma.stageWorkComment.create({
    data: {
      stageWorkId,
      authorId: user.id,
      groupId,
      parentId: parsed.data.parentId,
      content: parsed.data.content,
      attachmentUrl: parsed.data.attachmentUrl,
      attachmentName: parsed.data.attachmentName,
    },
  })

  if (groupId) {
    await prisma.group.update({ where: { id: groupId }, data: { lastActivityAt: new Date() } })
  }

  const source = `${work.project.course.name} - ${work.project.name}`
  const stageLabel = work.stage.name

  if (user.role === UserRole.STUDENT) {
    const commenterGroup = groupId
      ? await prisma.group.findUnique({ where: { id: groupId }, select: { name: true } })
      : null
    const targetGroupId = groupId ?? work.groupId
    const groupLabel = commenterGroup?.name ?? work.group.name
    const mentioned = contentMentionsTeacher(parsed.data.content)
    const repliedToTeacher = parentComment?.author.role === UserRole.TEACHER

    if (mentioned) {
      await notifyTeacher({
        teacherId: work.project.course.teacherId,
        type: "TEACHER_MENTION",
        title: NOTIFICATION_TITLE.studentMention,
        message: `${user.name} mentioned you in a peer comment on "${groupLabel}"`,
        source,
        projectId: work.projectId,
        groupId: targetGroupId,
        stageId: work.stageId,
      })
    } else if (repliedToTeacher) {
      await notifyTeacher({
        teacherId: work.project.course.teacherId,
        type: "TEACHER_REPLY",
        title: "Student replied",
        message: `${user.name} replied to your comment on "${work.group.name}"`,
        source,
        projectId: work.projectId,
        groupId: work.groupId,
        stageId: work.stageId,
      })
    }
  }

  if (parentComment) {
    if (parentComment.author.id !== user.id && parentComment.author.role === UserRole.STUDENT) {
      await notifyStudent({
        userId: parentComment.author.id,
        type: NotificationType.STUDENT_MESSAGE_REPLY,
        title: "New reply",
        message: `${user.name} replied to your comment on "${work.group.name}"`,
        source,
        projectId: work.projectId,
        groupId: work.groupId,
        stageId: work.stageId,
      })
    }
  } else {
    const isCrossGroup = user.role === UserRole.TEACHER || groupId !== work.groupId
    if (isCrossGroup) {
      const fromLabel =
        user.role === UserRole.TEACHER
          ? "Instructor"
          : (await prisma.group.findUnique({ where: { id: groupId! }, select: { name: true } }))?.name ??
            "Another team"
      await notifyGroupMembers({
        groupId: work.groupId,
        projectId: work.projectId,
        stageId: work.stageId,
        excludeUserId: user.id,
        title: NOTIFICATION_TITLE.crossGroupInteraction,
        message: `${fromLabel} commented on your team's "${stageLabel}" work`,
        source,
      })
    }
  }

  return ok({ comment }, 201)
}
