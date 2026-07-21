import { z } from "zod"
import { UserRole } from "@prisma/client"
import { prisma } from "@/lib/db"
import { activeCourseMembership } from "@/lib/active-course-member"
import { fail, ok } from "@/lib/http"
import { requireAuth } from "@/lib/auth"
import { contentMentionsTeacher, notifyTeacher } from "@/lib/teacher-notifications"
import { NOTIFICATION_TITLE } from "@/lib/ui-labels"

const createSchema = z.object({
  content: z.string().trim().min(1),
  title: z.string().trim().optional(),
  groupId: z.string().optional(),
  stageId: z.string().optional(),
  attachmentUrl: z.string().trim().optional(),
  attachmentName: z.string().trim().optional(),
})

export async function GET(_: Request, context: { params: Promise<{ projectId: string }> }) {
  const user = await requireAuth()
  if (!user) {
    return fail("Not signed in", 401)
  }

  const { projectId } = await context.params
  const project = await prisma.project.findFirst({
    where:
      user.role === "TEACHER"
        ? { id: projectId, course: { teacherId: user.id } }
        : { id: projectId, course: { members: { some: activeCourseMembership(user.id) } } },
    select: { id: true },
  })
  if (!project) {
    return fail("Project not found or you don't have access", 404)
  }

  const posts = await prisma.discussionPost.findMany({
    where: { projectId },
    include: {
      author: {
        select: { id: true, name: true, role: true },
      },
      replies: {
        include: {
          author: {
            select: { id: true, name: true, role: true },
          },
        },
        orderBy: { createdAt: "asc" },
      },
    },
    orderBy: { createdAt: "desc" },
  })

  return ok({ posts })
}

export async function POST(request: Request, context: { params: Promise<{ projectId: string }> }) {
  const user = await requireAuth()
  if (!user) {
    return fail("Not signed in", 401)
  }

  const body = await request.json().catch(() => null)
  const parsed = createSchema.safeParse(body)
  if (!parsed.success) {
    return fail("Invalid request parameters", 400)
  }

  const { projectId } = await context.params
  const project = await prisma.project.findFirst({
    where:
      user.role === "TEACHER"
        ? { id: projectId, course: { teacherId: user.id } }
        : { id: projectId, course: { members: { some: activeCourseMembership(user.id) } } },
    select: {
      id: true,
      name: true,
      course: { select: { id: true, name: true, teacherId: true } },
    },
  })
  if (!project) {
    return fail("Project not found or you don't have access", 404)
  }

  let validGroupId: string | undefined
  let groupName: string | undefined
  if (parsed.data.groupId) {
    const group = await prisma.group.findFirst({
      where: { id: parsed.data.groupId, projectId },
      select: { id: true, name: true },
    })
    if (!group) {
      return fail("Team not found in this project", 400)
    }
    groupName = group.name

    if (user.role === "TEACHER") {
      validGroupId = parsed.data.groupId
    } else {
      const membership = await prisma.groupMembership.findUnique({
        where: {
          projectId_userId: {
            projectId,
            userId: user.id,
          },
        },
        select: { groupId: true },
      })
      if (!membership || membership.groupId !== parsed.data.groupId) {
        return fail("You're not on this team and can't post on its behalf", 403)
      }
      validGroupId = parsed.data.groupId
    }
  }

  let validStageId: string | undefined
  if (parsed.data.stageId) {
    const stage = await prisma.projectStage.findFirst({
      where: { id: parsed.data.stageId, projectId },
      select: { id: true },
    })
    if (!stage) {
      return fail("Stage not found in this project", 400)
    }
    validStageId = stage.id
  }

  const post = await prisma.discussionPost.create({
    data: {
      projectId,
      groupId: validGroupId,
      stageId: validStageId,
      title: parsed.data.title,
      content: parsed.data.content,
      attachmentUrl: parsed.data.attachmentUrl,
      attachmentName: parsed.data.attachmentName,
      authorId: user.id,
    },
  })

  if (validGroupId) {
    await prisma.group.update({
      where: { id: validGroupId },
      data: { lastActivityAt: new Date() },
    })
  }

  if (user.role === UserRole.STUDENT && validGroupId && contentMentionsTeacher(parsed.data.content)) {
    await notifyTeacher({
      teacherId: project.course.teacherId,
      type: "TEACHER_MENTION",
      title: NOTIFICATION_TITLE.studentMention,
      message: `${user.name} mentioned you in a discussion on "${groupName ?? "team"}"`,
      source: `${project.course.name} - ${project.name}`,
      projectId,
      groupId: validGroupId,
      stageId: validStageId,
    })
  }

  return ok({ post }, 201)
}
