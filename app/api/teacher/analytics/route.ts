import { UserRole } from "@prisma/client"
import { prisma } from "@/lib/db"
import { fail, ok } from "@/lib/http"
import { requireRole } from "@/lib/auth"

export async function GET(request: Request) {
  const user = await requireRole(UserRole.TEACHER)
  if (user === "forbidden") return fail("You don't have permission", 403)
  if (!user) return fail("Not signed in", 401)

  const { searchParams } = new URL(request.url)
  const courseId = searchParams.get("courseId") || undefined
  const projectId = searchParams.get("projectId") || undefined
  const stageId = searchParams.get("stageId") || undefined

  const projectWhere = {
    course: {
      teacherId: user.id,
      ...(courseId ? { id: courseId } : {}),
    },
    ...(projectId ? { id: projectId } : {}),
  }

  const stageWorkWhere = {
    isPublished: true,
    project: projectWhere,
    ...(stageId ? { stageId } : {}),
  }

  const [courses, projects, works, students] = await Promise.all([
    prisma.course.findMany({
      where: { teacherId: user.id },
      select: { id: true, name: true },
      orderBy: { createdAt: "desc" },
    }),
    prisma.project.findMany({
      where: { course: { teacherId: user.id, ...(courseId ? { id: courseId } : {}) } },
      select: {
        id: true,
        name: true,
        courseId: true,
        stages: { select: { id: true, name: true, order: true }, orderBy: { order: "asc" } },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.stageWork.findMany({
      where: stageWorkWhere,
      include: {
        project: { select: { id: true, name: true, course: { select: { id: true, name: true } } } },
        group: { select: { id: true, name: true } },
        stage: { select: { id: true, name: true } },
        _count: { select: { likes: true, comments: true } },
      },
    }),
    prisma.user.findMany({
      where: {
        role: UserRole.STUDENT,
        groupMemberships: { some: { project: projectWhere } },
      },
      include: {
        _count: { select: { posts: true, replies: true, stageComments: true, stageWorkLikes: true, stageCommentLikes: true } },
        groupMemberships: {
          where: { project: projectWhere },
          include: { group: { select: { id: true, name: true } } },
        },
      },
    }),
  ])

  const studentIds = students.map((student) => student.id)
  const [commentLikeRows, postLikeRows, replyLikeRows, groupWorkLikeRows] = await Promise.all([
    studentIds.length > 0
      ? prisma.stageWorkComment.findMany({
          where: { authorId: { in: studentIds }, stageWork: stageWorkWhere },
          select: { authorId: true, _count: { select: { likes: true } } },
        })
      : Promise.resolve([]),
    studentIds.length > 0
      ? prisma.discussionPost.findMany({
          where: {
            authorId: { in: studentIds },
            project: projectWhere,
            ...(stageId ? { stageId } : {}),
          },
          select: { authorId: true, _count: { select: { likes: true } } },
        })
      : Promise.resolve([]),
    studentIds.length > 0
      ? prisma.discussionReply.findMany({
          where: {
            authorId: { in: studentIds },
            post: {
              project: projectWhere,
              ...(stageId ? { stageId } : {}),
            },
          },
          select: { authorId: true, _count: { select: { likes: true } } },
        })
      : Promise.resolve([]),
    prisma.stageWork.findMany({
      where: stageWorkWhere,
      select: { groupId: true, _count: { select: { likes: true } } },
    }),
  ])

  const likesReceivedByAuthor = sumLikesByAuthor([...commentLikeRows, ...postLikeRows, ...replyLikeRows])
  const likesByGroupId = new Map<string, number>()
  for (const work of groupWorkLikeRows) {
    likesByGroupId.set(work.groupId, (likesByGroupId.get(work.groupId) ?? 0) + work._count.likes)
  }

  const getLikesReceived = (student: (typeof students)[number]) => {
    let total = likesReceivedByAuthor.get(student.id) ?? 0
    const countedGroups = new Set<string>()
    for (const membership of student.groupMemberships) {
      const groupId = membership.group.id
      if (countedGroups.has(groupId)) continue
      countedGroups.add(groupId)
      total += likesByGroupId.get(groupId) ?? 0
    }
    return total
  }

  const totalLikes = works.reduce((sum, work) => sum + work._count.likes, 0)
  const totalComments = works.reduce((sum, work) => sum + work._count.comments, 0)

  const contentLeaderboard = works
    .map((work) => ({
      id: work.id,
      course: work.project.course.name,
      project: work.project.name,
      group: work.group.name,
      groupId: work.groupId,
      phase: work.stage.name,
      likes: work._count.likes,
      comments: work._count.comments,
      score: work._count.likes + work._count.comments,
    }))
    .sort((a, b) => b.score - a.score)
    .map((item, index) => ({ ...item, rank: index + 1 }))

  const studentLeaderboard = students
    .map((student) => {
      const comments = student._count.stageComments
      const replies = student._count.replies
      const likesGiven = student._count.stageWorkLikes + student._count.stageCommentLikes
      const likes = getLikesReceived(student)
      return {
        id: student.id,
        name: student.name,
        group: student.groupMemberships[0]?.group.name ?? "No team",
        groupId: student.groupMemberships[0]?.group.id ?? "",
        comments,
        replies,
        likesGiven,
        likes,
        score: comments + replies + likesGiven + likes,
      }
    })
    .sort((a, b) => b.score - a.score)
    .map((item, index) => ({ ...item, rank: index + 1 }))

  return ok({
    filters: {
      courses,
      projects: projects.map((project) => ({ id: project.id, name: project.name, courseId: project.courseId })),
      stages: projects.flatMap((project) => project.stages).filter((stage, index, all) => all.findIndex((item) => item.id === stage.id) === index),
    },
    overview: {
      publishedCount: works.length,
      totalLikes,
      totalComments,
      activeStudents: studentLeaderboard.filter((student) => student.score > 0).length,
    },
    contentLeaderboard,
    studentLeaderboard,
  })
}

function sumLikesByAuthor(rows: Array<{ authorId: string; _count: { likes: number } }>) {
  const map = new Map<string, number>()
  for (const row of rows) {
    map.set(row.authorId, (map.get(row.authorId) ?? 0) + row._count.likes)
  }
  return map
}
