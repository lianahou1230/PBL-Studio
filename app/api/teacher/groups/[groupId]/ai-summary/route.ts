import { UserRole } from "@prisma/client"
import { fail, ok } from "@/lib/http"
import { requireRole } from "@/lib/auth"
import {
  getGroupUpdateStatus,
  getTeacherGroup,
  resolveGroupLastActivityAt,
  summarizeGroupProgress,
} from "@/lib/teacher-control"
import { prisma } from "@/lib/db"
import { chatCompletion, type ChatMessage } from "@/lib/deepseek"
import { buildLectureKnowledgeBlock } from "@/lib/lecture-extract"
import { toRelativeTime } from "@/lib/project-collab"

function buildSummaryPrompt(group: NonNullable<Awaited<ReturnType<typeof getTeacherGroup>>>): string {
  const progress = summarizeGroupProgress(group.project.stages, group.stageWorks)
  const lastActivityAt = resolveGroupLastActivityAt(group, group.stageWorks)
  const status = getGroupUpdateStatus(lastActivityAt)

  const stageLines = group.project.stages
    .sort((a, b) => a.order - b.order)
    .map((stage) => {
      const work = group.stageWorks.find((w) => w.stageId === stage.id)
      const statusLabel = work?.status === "COMPLETED" ? "✅ Completed"
        : work?.status === "IN_PROGRESS" ? "🔄 In progress"
        : work?.draftContent?.trim() ? "📝 Draft started"
        : "⬜ Not started"
      const updated = work ? toRelativeTime(work.updatedAt) : "N/A"
      const content = work?.draftContent?.trim()
        ? work.draftContent.trim().slice(0, 200)
        : "(no content)"
      return `- ${statusLabel} | ${stage.name} | Last update: ${updated}\n  Content preview: ${content}`
    })

  const memberLines = group.memberships.map((m, i) => {
    const role = m.isLeader || i === 0 ? " (Leader)" : ""
    return `${m.user.name}${role}`
  })

  const discussionLines = group.posts.map((p) =>
    `[${toRelativeTime(p.createdAt)}] ${p.author.name}: ${p.content.slice(0, 150)}`,
  )

  const interventionLines = group.interventions.map((iv) =>
    `[${toRelativeTime(iv.createdAt)}] Teacher: ${iv.content.slice(0, 150)}`,
  )

  return `You are an experienced PBL instructor's assistant. Analyze the following team's progress data and produce a concise, actionable progress summary.

## Team Info
- Team: ${group.name}
- Project: ${group.project.name}
- Course: ${group.project.course.name}
- Members: ${memberLines.join(", ")}
- Progress: ${progress.completed}/${progress.total} stages completed (${progress.progressPercent}%)
- Current stage: ${progress.currentStage}
- Update status: ${status.status === "normal" ? "On track" : status.status === "warning" ? "Quiet" : "Needs attention"}
- Last activity: ${toRelativeTime(lastActivityAt) || "No updates yet"}

## Stage Details
${stageLines.join("\n")}

## Recent Discussions (${discussionLines.length})
${discussionLines.length ? discussionLines.slice(0, 10).join("\n") : "(No discussions yet)"}

## Teacher Interventions (${interventionLines.length})
${interventionLines.length ? interventionLines.slice(0, 5).join("\n") : "(No interventions yet)"}

## Output Format
Reply in the SAME LANGUAGE as the project content (Chinese → Chinese, English → English). Produce exactly this structure:

### Overall Assessment
One paragraph — how is the team doing overall?

### Key Progress
- Bullet points of what's going well

### Risks & Concerns
- Bullet points of issues or warning signs

### Suggested Actions
- Concrete, actionable next steps for the teacher (or "None — team is on track" if applicable)

Keep it concise — under 300 words total.`
}

// ─── GET: Load latest saved summary ──────────────────────────

export async function GET(_: Request, context: { params: Promise<{ groupId: string }> }) {
  const user = await requireRole(UserRole.TEACHER)
  if (user === "forbidden") return fail("You don't have permission", 403)
  if (!user) return fail("Not signed in", 401)

  const { groupId } = await context.params

  const latest = await prisma.aIGroupSummary.findFirst({
    where: { groupId },
    orderBy: { createdAt: "desc" },
  })

  if (!latest) return ok({ summary: null })

  return ok({
    summary: {
      id: latest.id,
      content: latest.content,
      usage: latest.usage,
      createdAt: latest.createdAt.toISOString(),
    },
  })
}

// ─── POST: Generate + save summary ───────────────────────────

export async function POST(_: Request, context: { params: Promise<{ groupId: string }> }) {
  const user = await requireRole(UserRole.TEACHER)
  if (user === "forbidden") return fail("You don't have permission", 403)
  if (!user) return fail("Not signed in", 401)

  const { groupId } = await context.params
  const group = await getTeacherGroup(groupId, user.id)
  if (!group) return fail("Team not found or you don't have access", 404)

  // Fetch course lecture files for additional context
  const courseId = group.project.course?.id
  let lectureBlock = ""
  if (courseId) {
    const files = await prisma.lectureFile.findMany({
      where: { courseId },
      select: { fileName: true, extractedText: true },
    })
    lectureBlock = buildLectureKnowledgeBlock(files)
  }

  const prompt = buildSummaryPrompt(group)

  // Append course context if available
  const systemContent = lectureBlock
    ? prompt + "\n\n## Course Materials (for context)\n" + lectureBlock
    : prompt

  const messages: ChatMessage[] = [
    { role: "system", content: systemContent },
    { role: "user", content: "Please generate the progress summary for this team." },
  ]

  try {
    const result = await chatCompletion(messages, { temperature: 0.5, maxTokens: 1024 })

    // Save to DB
    const saved = await prisma.aIGroupSummary.create({
      data: {
        groupId,
        content: result.content,
        usage: result.usage as object,
      },
    })

    return ok({
      summary: {
        id: saved.id,
        content: saved.content,
        usage: saved.usage,
        createdAt: saved.createdAt.toISOString(),
      },
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : "AI summary unavailable"
    return fail(message, 502)
  }
}
