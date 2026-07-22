import { UserRole } from "@prisma/client"
import { z } from "zod"
import { prisma } from "@/lib/db"
import { fail, ok } from "@/lib/http"
import { requireRole } from "@/lib/auth"
import { getTeacherGroup } from "@/lib/teacher-control"
import { NOTIFICATION_TITLE } from "@/lib/ui-labels"

const schema = z.object({
  content: z.string().trim().min(1),
  kind: z.enum(["reminder", "intervention"]).optional().default("intervention"),
  stageId: z.string().optional(),
  recipientUserIds: z.array(z.string()).optional(),
  linkUrl: z.string().trim().optional(),
  attachmentUrl: z.string().trim().optional(),
  attachmentName: z.string().trim().optional(),
})

export async function POST(request: Request, context: { params: Promise<{ groupId: string }> }) {
  const user = await requireRole(UserRole.TEACHER)
  if (user === "forbidden") return fail("You don't have permission", 403)
  if (!user) return fail("Not signed in", 401)

  const body = await request.json().catch(() => null)
  const parsed = schema.safeParse(body)
  if (!parsed.success) return fail("Invalid request parameters", 400)

  const { groupId } = await context.params
  const group = await getTeacherGroup(groupId, user.id)
  if (!group) return fail("Team not found or you don't have access", 404)

  const stageId = parsed.data.stageId || undefined
  if (stageId && !group.project.stages.some((stage) => stage.id === stageId)) {
    return fail("Stage not found in this project", 400)
  }

  const allMemberIds = group.memberships.map((membership) => membership.userId)
  const recipientIds =
    parsed.data.recipientUserIds && parsed.data.recipientUserIds.length > 0
      ? parsed.data.recipientUserIds.filter((id) => allMemberIds.includes(id))
      : allMemberIds
  if (recipientIds.length === 0) return fail("No team members to notify", 400)

  const stageName = group.project.stages.find((stage) => stage.id === stageId)?.name
  const notificationTitle =
    parsed.data.kind === "reminder"
      ? NOTIFICATION_TITLE.instructorReminder
      : NOTIFICATION_TITLE.instructorFeedback
  const intervention = await prisma.teacherIntervention.create({
    data: {
      projectId: group.projectId,
      groupId,
      stageId,
      teacherId: user.id,
      content: parsed.data.content,
      linkUrl: parsed.data.linkUrl,
      attachmentUrl: parsed.data.attachmentUrl,
      attachmentName: parsed.data.attachmentName,
      notifications: {
        create: recipientIds.map((userId) => ({
          userId,
          type: "TEACHER_INTERVENTION",
          title: notificationTitle,
          message: parsed.data.content,
          source: `${group.project.course.name} - ${group.project.name}${stageName ? ` - ${stageName}` : ""}`,
          projectId: group.projectId,
          groupId,
          stageId,
        })),
      },
    },
  })

  return ok({ intervention: { id: intervention.id } }, 201)
}
