import { z } from "zod"
import { GroupApplicationStatus, GroupHealthStatus } from "@prisma/client"
import { prisma } from "@/lib/db"
import { fail, ok } from "@/lib/http"
import { requireAuth } from "@/lib/auth"
import { activeCourseMembership } from "@/lib/active-course-member"

const createSchema = z.object({
  name: z.string().trim().min(1),
  researchDirection: z.string().trim().max(200).optional(),
  maxMembers: z.number().int().min(2).max(20).optional(),
})

function computeGroupHealth(lastActivityAt: Date | null): GroupHealthStatus {
  // Match teacher update-status semantics: null activity is not "healthy via updatedAt".
  if (!lastActivityAt) return GroupHealthStatus.AT_RISK
  const days = (Date.now() - lastActivityAt.getTime()) / 86_400_000
  if (days <= 3) return GroupHealthStatus.HEALTHY
  if (days <= 14) return GroupHealthStatus.WATCH
  return GroupHealthStatus.AT_RISK
}

export async function GET(_: Request, context: { params: Promise<{ projectId: string }> }) {
  const user = await requireAuth()
  if (!user) {
    return fail("Not signed in", 401)
  }

  const { projectId } = await context.params
  const project = await prisma.project.findFirst({
    where: { id: projectId, course: { members: { some: activeCourseMembership(user.id) } } },
    select: { id: true },
  })
  if (!project) {
    return fail("Project not found or you don't have access", 404)
  }

  const groups = await prisma.group.findMany({
    where: { projectId },
    include: {
      memberships: {
        include: {
          user: {
            select: { id: true, name: true },
          },
        },
        orderBy: { joinedAt: "asc" },
      },
    },
    orderBy: { createdAt: "asc" },
  })

  const joinedMembership = await prisma.groupMembership.findUnique({
    where: {
      projectId_userId: {
        projectId,
        userId: user.id,
      },
    },
    select: { groupId: true, isLeader: true },
  })

  const myApplications =
    user.role === "STUDENT"
      ? await prisma.groupApplication.findMany({
          where: { projectId, userId: user.id },
          select: { groupId: true, status: true },
        })
      : []
  const appByGroup = new Map(myApplications.map((a) => [a.groupId, a.status]))

  const teamsPayload = []
  for (const group of groups) {
    let userStatus: "joined" | "none" | "pending" | "rejected" = "none"
    if (joinedMembership?.groupId === group.id) {
      userStatus = "joined"
    } else if (user.role === "STUDENT") {
      const st = appByGroup.get(group.id)
      if (st === GroupApplicationStatus.PENDING) userStatus = "pending"
      else if (st === GroupApplicationStatus.REJECTED) userStatus = "rejected"
    }
    const health = computeGroupHealth(group.lastActivityAt)

    let pendingApplications: { userId: string; name: string }[] = []
    if (user.role === "STUDENT") {
      const myMembership = group.memberships.find((m) => m.userId === user.id)
      const first = group.memberships[0]
      const imLeader = !!(
        myMembership &&
        (myMembership.isLeader || (first && first.userId === myMembership.userId))
      )
      if (imLeader) {
        const apps = await prisma.groupApplication.findMany({
          where: { groupId: group.id, status: GroupApplicationStatus.PENDING },
          include: { user: { select: { id: true, name: true } } },
        })
        pendingApplications = apps.map((a) => ({ userId: a.userId, name: a.user.name }))
      }
    }

    teamsPayload.push({
      id: group.id,
      name: group.name,
      researchDirection: group.researchDirection ?? null,
      maxMembers: group.maxMembers,
      memberCount: group.memberships.length,
      members: group.memberships.map((membership, index) => ({
        name: membership.user.name,
        isLeader: index === 0 || membership.isLeader,
      })),
      userStatus,
      isProjectCompleted: Boolean(group.projectCompletedAt),
      healthStatus: health.toLowerCase(),
      lastActivityAt: group.lastActivityAt?.toISOString() ?? null,
      pendingApplications,
    })
  }

  return ok({
    teams: teamsPayload,
    joinedTeamId: joinedMembership?.groupId ?? null,
    joinedAsLeader: joinedMembership?.isLeader ?? false,
  })
}

export async function POST(request: Request, context: { params: Promise<{ projectId: string }> }) {
  const user = await requireAuth()
  if (!user) {
    return fail("Not signed in", 401)
  }
  if (user.role !== "STUDENT") {
    return fail("Only students can create teams", 403)
  }

  const { projectId } = await context.params
  const project = await prisma.project.findFirst({
    where: { id: projectId, course: { members: { some: activeCourseMembership(user.id) } } },
    select: { id: true },
  })
  if (!project) {
    return fail("Project not found or you don't have access", 404)
  }

  const existingMembership = await prisma.groupMembership.findUnique({
    where: {
      projectId_userId: {
        projectId,
        userId: user.id,
      },
    },
    select: { id: true },
  })
  if (existingMembership) {
    return fail("You're already on a team in this project", 409)
  }

  const body = await request.json().catch(() => null)
  const parsed = createSchema.safeParse(body)
  if (!parsed.success) {
    return fail("Invalid request parameters", 400)
  }

  const researchDirection = parsed.data.researchDirection?.trim() || null

  const group = await prisma.group.create({
    data: {
      projectId,
      name: parsed.data.name,
      researchDirection,
      maxMembers: parsed.data.maxMembers ?? 5,
      lastActivityAt: new Date(),
      memberships: {
        create: {
          userId: user.id,
          projectId,
          isLeader: true,
        },
      },
    },
  })

  return ok({ team: group }, 201)
}
