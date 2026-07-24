import { prisma } from "@/lib/db"
import { fail, ok } from "@/lib/http"
import { requireAuth } from "@/lib/auth"
import {
  excludeLegacyTeacherGuidePosts,
  getAccessibleProject,
  getMyProjectMembership,
  stageStatusFromWork,
  toRelativeTime,
} from "@/lib/project-collab"
import { parseSelfCheckItems, parseSelfCheckState } from "@/lib/self-check"

export async function GET(_: Request, context: { params: Promise<{ projectId: string }> }) {
  const user = await requireAuth()
  if (!user) return fail("Not signed in", 401)

  const { projectId } = await context.params
  const project = await getAccessibleProject(projectId, user)
  if (!project) return fail("Project not found or you don't have access", 404)

  const membership = user.role === "STUDENT" ? await getMyProjectMembership(projectId, user.id) : null
  if (user.role === "STUDENT" && !membership) {
    return fail("Join a team to open the workspace", 403)
  }

  const group = membership?.group
  if (!group) return fail("Student team workspace not available", 403)

  const works = await Promise.all(
    project.stages.map((stage) =>
      prisma.stageWork.upsert({
        where: {
          groupId_stageId: {
            groupId: group.id,
            stageId: stage.id,
          },
        },
        create: {
          projectId,
          groupId: group.id,
          stageId: stage.id,
        },
        update: {},
        include: {
          likes: {
            where: { userId: user.id },
            select: { id: true },
          },
          _count: {
            select: {
              likes: true,
              comments: true,
              snapshots: true,
            },
          },
        },
      }),
    ),
  )

  const posts = await prisma.discussionPost.findMany({
    where: {
      projectId,
      groupId: group.id,
      ...excludeLegacyTeacherGuidePosts(),
    },
    include: {
      author: { select: { id: true, name: true, role: true } },
      stage: { select: { id: true, name: true } },
      likes: {
        where: { userId: user.id },
        select: { id: true },
      },
      replies: {
        include: {
          author: { select: { id: true, name: true, role: true } },
          likes: {
            where: { userId: user.id },
            select: { id: true },
          },
          _count: { select: { likes: true } },
        },
        orderBy: { createdAt: "asc" },
      },
      _count: { select: { likes: true, replies: true } },
    },
    orderBy: { createdAt: "desc" },
  })

  const interventions = await prisma.teacherIntervention.findMany({
    where: { projectId, groupId: group.id },
    include: {
      teacher: { select: { name: true } },
      stage: { select: { id: true, name: true } },
    },
    orderBy: { createdAt: "desc" },
  })

  return ok({
    project: {
      id: project.id,
      name: project.name,
      description: project.description,
      courseName: project.course.name,
    },
    team: {
      id: group.id,
      name: group.name,
      projectCompletedAt: group.projectCompletedAt?.toISOString() ?? null,
      isProjectCompleted: Boolean(group.projectCompletedAt),
      members: group.memberships.map((member, index) => ({
        id: member.userId,
        name: member.user.name,
        isLeader: member.isLeader || index === 0,
      })),
    },
    stages: project.stages.map((stage) => {
      const work = works.find((item) => item.stageId === stage.id)
      return {
        id: stage.id,
        name: stage.name,
        description: stage.description,
        guideText: stage.guideText,
        exampleAssetUrl: stage.exampleAssetUrl,
        aiTutorEnabled: stage.aiTutorEnabled,
        order: stage.order,
        selfCheckItems: parseSelfCheckItems(stage.selfCheckItems),
        work: work
          ? {
              id: work.id,
              status: stageStatusFromWork(work),
              draftContent: work.draftContent,
              publicContent: work.publicContent,
              attachmentUrl: work.attachmentUrl,
              attachmentName: work.attachmentName,
              isPublished: work.isPublished,
              publishedAt: work.publishedAt?.toISOString() ?? null,
              completedAt: work.completedAt?.toISOString() ?? null,
              updatedAt: work.updatedAt.toISOString(),
              lastSavedText: toRelativeTime(work.lastDraftSavedAt),
              likes: work._count.likes,
              comments: work._count.comments,
              snapshots: work._count.snapshots,
              isLiked: work.likes.length > 0,
              selfCheck: parseSelfCheckState(work.selfCheckJson),
            }
          : null,
      }
    }),
    discussions: posts.map((post) => ({
      id: post.id,
      stageId: post.stageId,
      author: post.author.name,
      authorRole: post.author.role,
      content: post.content,
      attachmentUrl: post.attachmentUrl,
      attachmentName: post.attachmentName,
      time: toRelativeTime(post.createdAt),
      likes: post._count.likes,
      isLiked: post.likes.length > 0,
      replies: post.replies.map((reply) => ({
        id: reply.id,
        author: reply.author.name,
        authorRole: reply.author.role,
        aiRole: reply.aiRole ?? null,
        content: reply.content,
        attachmentUrl: reply.attachmentUrl,
        attachmentName: reply.attachmentName,
        time: toRelativeTime(reply.createdAt),
        likes: reply._count.likes,
        isLiked: reply.likes.length > 0,
      })),
    })),
    interventions: interventions.map((item) => ({
      id: item.id,
      stageId: item.stageId,
      stageName: item.stage?.name ?? null,
      teacher: item.teacher.name,
      content: item.content,
      time: toRelativeTime(item.createdAt),
      attachmentUrl: item.attachmentUrl,
      attachmentName: item.attachmentName,
      linkUrl: item.linkUrl,
    })),
  })
}
