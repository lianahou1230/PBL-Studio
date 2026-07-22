import { z } from "zod"
import { prisma } from "@/lib/db"
import { fail, ok } from "@/lib/http"
import { requireAuth } from "@/lib/auth"
import { getAccessibleProject, getMyProjectMembership } from "@/lib/project-collab"
import { buildAITutorSystemPrompt, chatCompletion, type ChatMessage, type TutorRole } from "@/lib/deepseek"
import { buildLectureKnowledgeBlock } from "@/lib/lecture-extract"

const schema = z.object({
  stageId: z.string().min(1),
  role: z.enum(["pm", "pj", "tech"]).optional().default("pm"),
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().min(1),
      }),
    )
    .min(1)
    .max(30),
})

// ─── GET: Load conversation history ──────────────────────────

export async function GET(request: Request, context: { params: Promise<{ projectId: string }> }) {
  const user = await requireAuth()
  if (!user) return fail("Not signed in", 401)

  const { projectId } = await context.params
  const { searchParams } = new URL(request.url)
  const stageId = searchParams.get("stageId")
  const role = (searchParams.get("role") || "pm") as TutorRole

  if (!stageId) return fail("stageId is required", 400)

  const project = await getAccessibleProject(projectId, user)
  if (!project) return fail("Project not found or you don't have access", 404)

  const messages = await prisma.aITutorMessage.findMany({
    where: { userId: user.id, projectId, stageId, roleKey: role },
    orderBy: { createdAt: "asc" },
    select: { msgRole: true, content: true },
  })

  return ok({
    messages: messages.map((m) => ({
      role: m.msgRole as "user" | "assistant",
      content: m.content,
    })),
  })
}

// ─── POST: Send message + persist ────────────────────────────

export async function POST(request: Request, context: { params: Promise<{ projectId: string }> }) {
  const user = await requireAuth()
  if (!user) return fail("Not signed in", 401)

  const { projectId } = await context.params

  const body = await request.json().catch(() => null)
  const parsed = schema.safeParse(body)
  if (!parsed.success) return fail("Invalid request parameters", 400)

  const project = await getAccessibleProject(projectId, user)
  if (!project) return fail("Project not found or you don't have access", 404)

  const stage = project.stages.find((s) => s.id === parsed.data.stageId)
  if (!stage) return fail("Stage not found", 404)

  if (!stage.aiTutorEnabled) {
    return fail("AI Tutor is not enabled for this stage", 403)
  }

  // Get the student's team and current draft content for context
  let teamName = "Your team"
  let userDraft: string | undefined

  if (user.role === "STUDENT") {
    const membership = await getMyProjectMembership(projectId, user.id)
    if (membership) {
      teamName = membership.group.name

      const work = await prisma.stageWork.findUnique({
        where: {
          groupId_stageId: {
            groupId: membership.groupId,
            stageId: stage.id,
          },
        },
        select: { draftContent: true },
      })
      if (work?.draftContent?.trim()) {
        userDraft = work.draftContent.trim()
      }
    }
  }

  const roleKey = parsed.data.role as TutorRole

  // Fetch course lecture files for knowledge base
  const lectureFiles = await prisma.lectureFile.findMany({
    where: { courseId: project.course.id },
    select: { fileName: true, extractedText: true },
  })

  let systemPrompt = buildAITutorSystemPrompt({
    projectName: project.name,
    stageName: stage.name,
    stageDescription: stage.description,
    stageGuideText: stage.guideText,
    teamName,
    userDraft,
  }, roleKey)

  const lectureKnowledge = buildLectureKnowledgeBlock(lectureFiles)
  if (lectureKnowledge) {
    systemPrompt = systemPrompt + "\n\n" + lectureKnowledge
  }

  const messages: ChatMessage[] = [
    { role: "system", content: systemPrompt },
    ...parsed.data.messages.map((m) => ({
      role: m.role as "user" | "assistant",
      content: m.content,
    })),
  ]

  // Save the user's latest message immediately
  const lastUserMsg = parsed.data.messages[parsed.data.messages.length - 1]
  await prisma.aITutorMessage.create({
    data: {
      userId: user.id,
      projectId,
      stageId: stage.id,
      roleKey,
      msgRole: "user",
      content: lastUserMsg.content,
    },
  })

  try {
    const result = await chatCompletion(messages)

    // Save AI response
    await prisma.aITutorMessage.create({
      data: {
        userId: user.id,
        projectId,
        stageId: stage.id,
        roleKey,
        msgRole: "assistant",
        content: result.content,
      },
    })

    return ok({
      reply: {
        role: "assistant",
        content: result.content,
      },
      usage: result.usage,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : "AI Tutor service unavailable"
    return fail(message, 502)
  }
}
