import { prisma } from "@/lib/db"
import { fail, ok } from "@/lib/http"
import { requireAuth } from "@/lib/auth"

export async function POST(_: Request, context: { params: Promise<{ projectId: string }> }) {
  const user = await requireAuth()
  if (!user) {
    return fail("Not signed in", 401)
  }
  if (user.role !== "STUDENT") {
    return fail("Only students can leave a team", 403)
  }

  const { projectId } = await context.params
  const membership = await prisma.groupMembership.findUnique({
    where: {
      projectId_userId: {
        projectId,
        userId: user.id,
      },
    },
    include: {
      group: {
        include: {
          memberships: { select: { id: true } },
        },
      },
    },
  })

  if (!membership) {
    return fail("You're not on a team", 404)
  }

  if (membership.isLeader) {
    if (membership.group.memberships.length > 1) {
      return fail("Team leaders can't leave while other members are still on the team", 409)
    }

    await prisma.$transaction([
      prisma.groupApplication.deleteMany({
        where: { projectId, userId: user.id },
      }),
      prisma.group.delete({
        where: { id: membership.groupId },
      }),
    ])

    return ok({ message: "Team disbanded", groupDeleted: true })
  }

  await prisma.$transaction([
    prisma.groupMembership.delete({
      where: { id: membership.id },
    }),
    prisma.groupApplication.deleteMany({
      where: { projectId, userId: user.id },
    }),
  ])

  return ok({ message: "You left the team", groupDeleted: false })
}
