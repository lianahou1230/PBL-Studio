import { z } from "zod"
import { UserRole, NotificationType } from "@prisma/client"
import { prisma } from "@/lib/db"
import { fail, ok } from "@/lib/http"
import { requireAuth } from "@/lib/auth"
import { contentMentionsTeacher, notifyTeacher } from "@/lib/teacher-notifications"
import { notifyStudent } from "@/lib/student-notifications"
import { NOTIFICATION_TITLE } from "@/lib/ui-labels"

const schema = z.object({
  content: z.string().trim().min(1),
  asAiRole: z.enum(["pm", "pj", "tech"]).optional(),
  attachmentUrl: z.string().trim().optional(),
  attachmentName: z.string().trim().optional(),
})

export async function POST(request: Request, context: { params: Promise<{ postId: string }> }) {
  const user = await requireAuth()
  if (!user) {
    return fail("Not signed in", 401)
  }

  const body = await request.json().catch(() => null)
  const parsed = schema.safeParse(body)
  if (!parsed.success) {
    return fail("Invalid request parameters", 400)
  }

  const { postId } = await context.params
  const post = await prisma.discussionPost.findUnique({
    where: { id: postId },
    include: {
      author: { select: { id: true, name: true, role: true } },
      group: { select: { id: true, name: true } },
      project: {
        select: {
          id: true,
          name: true,
          course: {
            select: {
              id: true,
              name: true,
              teacherId: true,
              members: {
                where: { userId: user.id },
                select: { id: true },
              },
            },
          },
        },
      },
    },
  })
  if (!post) {
    return fail("Post not found", 404)
  }

  if (user.role === "TEACHER" && post.project.course.teacherId !== user.id) {
    return fail("You don't have permission to reply", 403)
  }
  if (user.role === "STUDENT" && post.project.course.members.length === 0) {
    return fail("You don't have permission to reply", 403)
  }

  const isAiReply = !!parsed.data.asAiRole

  const reply = await prisma.discussionReply.create({
    data: {
      postId,
      content: parsed.data.content,
      aiRole: parsed.data.asAiRole ?? null,
      attachmentUrl: parsed.data.attachmentUrl,
      attachmentName: parsed.data.attachmentName,
      authorId: user.id,
    },
  })

  if (post.groupId) {
    await prisma.group.update({
      where: { id: post.groupId },
      data: { lastActivityAt: new Date() },
    })
  }

  // Skip notifications for AI-authored replies
  if (!isAiReply && user.role === UserRole.STUDENT && post.groupId) {
    const source = `${post.project.course.name} - ${post.project.name}`
    const groupLabel = post.group?.name ?? "team"
    if (contentMentionsTeacher(parsed.data.content)) {
      await notifyTeacher({
        teacherId: post.project.course.teacherId,
        type: "TEACHER_MENTION",
        title: NOTIFICATION_TITLE.studentMention,
        message: `${user.name} mentioned you in a discussion reply on "${groupLabel}"`,
        source,
        projectId: post.project.id,
        groupId: post.groupId,
        stageId: post.stageId ?? undefined,
      })
    } else if (post.author.role === UserRole.TEACHER) {
      await notifyTeacher({
        teacherId: post.project.course.teacherId,
        type: "TEACHER_REPLY",
        title: "Student replied",
        message: `${user.name} replied to your discussion on "${groupLabel}"`,
        source,
        projectId: post.project.id,
        groupId: post.groupId,
        stageId: post.stageId ?? undefined,
      })
    }
  }

  if (post.author.id !== user.id && post.author.role === UserRole.STUDENT && post.projectId) {
    const source = `${post.project.course.name} - ${post.project.name}`
    await notifyStudent({
      userId: post.author.id,
      type: NotificationType.STUDENT_MESSAGE_REPLY,
      title: "New reply",
      message: `${user.name} replied to your discussion post`,
      source,
      projectId: post.project.id,
      groupId: post.groupId ?? undefined,
      stageId: post.stageId ?? undefined,
    })
  }

  return ok({ reply }, 201)
}
