import { StageWorkStatus, type Prisma } from "@prisma/client"
import { z } from "zod"
import { prisma } from "@/lib/db"
import { fail, ok } from "@/lib/http"
import { requireAuth } from "@/lib/auth"
import { getAccessibleProject, getMyProjectMembership, stageStatusFromWork, toRelativeTime } from "@/lib/project-collab"
import { parseSelfCheckState, toSelfCheckJson } from "@/lib/self-check"

const schema = z.object({
  action: z.enum(["save", "publish", "unpublish", "complete"]),
  draftContent: z.string().optional(),
  /** When true, record last draft-save time (only the workspace "Save draft" button should pass this) */
  recordDraftSave: z.boolean().optional(),
  attachmentUrl: z.union([z.string().trim(), z.null()]).optional(),
  attachmentName: z.union([z.string().trim(), z.null()]).optional(),
  selfCheck: z
    .object({
      checkedIds: z.array(z.string()),
      note: z.string().max(2000).optional(),
    })
    .optional(),
})

function mapWorkResponse(work: {
  id: string
  status: string
  draftContent: string
  publicContent: string | null
  attachmentUrl: string | null
  attachmentName: string | null
  isPublished: boolean
  publishedAt: Date | null
  completedAt: Date | null
  updatedAt: Date
  lastDraftSavedAt: Date | null
  selfCheckJson: Prisma.JsonValue | null
  likes: Array<{ id: string }>
  _count: { likes: number; comments: number; snapshots: number }
}) {
  return {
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
}

export async function PATCH(request: Request, context: { params: Promise<{ projectId: string; stageId: string }> }) {
  const user = await requireAuth()
  if (!user) return fail("Not signed in", 401)
  if (user.role !== "STUDENT") return fail("Only students can edit project stage content", 403)

  const body = await request.json().catch(() => null)
  const parsed = schema.safeParse(body)
  if (!parsed.success) return fail("Invalid request parameters", 400)

  const { projectId, stageId } = await context.params
  const project = await getAccessibleProject(projectId, user)
  if (!project) return fail("Project not found or you don't have access", 404)

  const stage = project.stages.find((item) => item.id === stageId)
  if (!stage) return fail("Stage not found", 404)

  const membership = await getMyProjectMembership(projectId, user.id)
  if (!membership) return fail("Join a team to edit workspace content", 403)

  const existing = await prisma.stageWork.upsert({
    where: { groupId_stageId: { groupId: membership.groupId, stageId } },
    create: {
      projectId,
      groupId: membership.groupId,
      stageId,
    },
    update: {},
  })

  const nextDraft = parsed.data.draftContent ?? existing.draftContent
  if ((parsed.data.action === "publish" || parsed.data.action === "complete") && !nextDraft.trim()) {
    return fail("Add stage content before publishing or marking complete", 400)
  }

  const hasAttachmentPayload =
    parsed.data.attachmentUrl !== undefined || parsed.data.attachmentName !== undefined
  const nextAttachmentUrl = hasAttachmentPayload
    ? (parsed.data.attachmentUrl ?? null)
    : existing.attachmentUrl
  const nextAttachmentName = hasAttachmentPayload
    ? (parsed.data.attachmentName ?? null)
    : existing.attachmentName
  const attachmentFragment = hasAttachmentPayload
    ? {
        attachmentUrl: nextAttachmentUrl,
        attachmentName: nextAttachmentName,
      }
    : {}

  const selfCheckFragment =
    parsed.data.selfCheck !== undefined
      ? {
          selfCheckJson: toSelfCheckJson({
            checkedIds: parsed.data.selfCheck.checkedIds,
            note: parsed.data.selfCheck.note ?? "",
          }),
        }
      : {}

  const attachmentChanged =
    nextAttachmentUrl !== existing.attachmentUrl || nextAttachmentName !== existing.attachmentName
  const draftChanged = nextDraft !== existing.draftContent || attachmentChanged
  const selfCheckChanged = parsed.data.selfCheck !== undefined
  const shouldSnapshot =
    parsed.data.action === "publish" ||
    parsed.data.action === "complete" ||
    (parsed.data.action === "save" && draftChanged)
  const bumpGroup =
    parsed.data.action === "publish" ||
    parsed.data.action === "complete" ||
    (parsed.data.action === "save" && (draftChanged || selfCheckChanged)) ||
    (parsed.data.action === "unpublish" && selfCheckChanged)

  const work = await prisma.$transaction(async (tx) => {
    const data =
      parsed.data.action === "save"
        ? {
            draftContent: nextDraft,
            status: existing.status === StageWorkStatus.COMPLETED ? StageWorkStatus.COMPLETED : StageWorkStatus.IN_PROGRESS,
            ...(parsed.data.recordDraftSave ? { lastDraftSavedAt: new Date() } : {}),
            ...attachmentFragment,
            ...selfCheckFragment,
          }
        : parsed.data.action === "publish"
          ? {
              draftContent: nextDraft,
              publicContent: nextDraft,
              isPublished: true,
              publishedAt: new Date(),
              status: existing.status === StageWorkStatus.COMPLETED ? StageWorkStatus.COMPLETED : StageWorkStatus.IN_PROGRESS,
              ...attachmentFragment,
              ...selfCheckFragment,
            }
          : parsed.data.action === "unpublish"
            ? {
                isPublished: false,
                publishedAt: null,
                ...selfCheckFragment,
              }
            : {
                draftContent: nextDraft,
                publicContent: existing.isPublished ? nextDraft : existing.publicContent,
                status: StageWorkStatus.COMPLETED,
                completedAt: existing.completedAt ?? new Date(),
                ...attachmentFragment,
                ...selfCheckFragment,
              }

    const updated = await tx.stageWork.update({
      where: { id: existing.id },
      data,
      include: {
        likes: { where: { userId: user.id }, select: { id: true } },
        _count: { select: { likes: true, comments: true, snapshots: true } },
      },
    })

    if (shouldSnapshot) {
      await tx.stageWorkSnapshot.create({
        data: {
          stageWorkId: updated.id,
          content: nextDraft,
          createdById: user.id,
        },
      })
    }
    if (bumpGroup) {
      await tx.group.update({
        where: { id: membership.groupId },
        data: { lastActivityAt: new Date() },
      })
    }

    return updated
  })

  return ok({
    work: mapWorkResponse(work),
  })
}
