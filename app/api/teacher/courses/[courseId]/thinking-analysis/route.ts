import { UserRole } from "@prisma/client"
import { z } from "zod"
import { prisma } from "@/lib/db"
import { fail, ok } from "@/lib/http"
import { requireRole } from "@/lib/auth"
import { chatCompletion, type ChatMessage } from "@/lib/deepseek"
import { toRelativeTime } from "@/lib/project-collab"

// ─── GET: List analyses or CSV export ─────────────────────────

export async function GET(request: Request, context: { params: Promise<{ courseId: string }> }) {
  const user = await requireRole(UserRole.TEACHER)
  if (!user || user === "forbidden") return fail("Unauthorized", 403)

  const { courseId } = await context.params
  const url = new URL(request.url)
  const studentId = url.searchParams.get("studentId")
  const format = url.searchParams.get("format")

  const analyses = await prisma.studentThinkingAnalysis.findMany({
    where: { courseId, ...(studentId ? { userId: studentId } : {}) },
    orderBy: { createdAt: "desc" },
    include: {
      user: { select: { id: true, name: true, email: true } },
    },
  })

  if (format === "csv") {
    const header = "Student,Email,Stage,Analysis,Date"
    const rows = analyses.map((a) =>
      [a.user.name, a.user.email, a.stageId, `"${(a.content || "").replace(/"/g, '""')}"`, a.createdAt.toISOString()].join(","),
    )
    const BOM = "﻿"
    return new Response(BOM + [header, ...rows].join("\n"), {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="thinking-analysis-${courseId.slice(0, 8)}.csv"`,
      },
    })
  }

  return ok({
    analyses: analyses.map((a) => ({
      id: a.id,
      studentName: a.user.name,
      studentEmail: a.user.email,
      stageId: a.stageId,
      content: a.content,
      createdAt: a.createdAt.toISOString(),
    })),
  })
}

// ─── POST: Generate analysis ─────────────────────────────────

const postSchema = z.object({
  studentId: z.string().min(1),
  stageId: z.string().min(1),
})

export async function POST(request: Request, context: { params: Promise<{ courseId: string }> }) {
  const user = await requireRole(UserRole.TEACHER)
  if (!user || user === "forbidden") return fail("Unauthorized", 403)

  const { courseId } = await context.params
  const body = await request.json().catch(() => null)
  const parsed = postSchema.safeParse(body)
  if (!parsed.success) return fail("Invalid request", 400)

  // Verify course ownership
  const course = await prisma.course.findFirst({
    where: { id: courseId, teacherId: user.id },
    select: { id: true, name: true },
  })
  if (!course) return fail("Course not found", 404)

  // Get rubric
  const rubric = await prisma.thinkingRubric.findUnique({ where: { courseId } })
  if (!rubric) return fail("Set up a thinking evaluation rubric first", 400)

  // Get student info
  const student = await prisma.user.findUnique({
    where: { id: parsed.data.studentId },
    select: { id: true, name: true },
  })
  if (!student) return fail("Student not found", 404)

  // Get stage name
  const stage = await prisma.projectStage.findUnique({
    where: { id: parsed.data.stageId },
    select: { id: true, name: true, project: { select: { name: true } } },
  })
  const stageName = stage?.name ?? "Unknown stage"

  // Get AI Tutor conversation history for this student + stage
  const conversations = await prisma.aITutorMessage.findMany({
    where: { userId: parsed.data.studentId, stageId: parsed.data.stageId },
    orderBy: { createdAt: "asc" },
    select: { msgRole: true, content: true, createdAt: true, roleKey: true },
  })

  const conversationText = conversations.length > 0
    ? conversations.map((m) => {
        const roleLabel = m.roleKey === "pm" ? "PM" : m.roleKey === "pj" ? "PjM" : "Tech"
        return `[${toRelativeTime(m.createdAt)}] ${m.msgRole === "user" ? "Student" : "AI-" + roleLabel}: ${m.content.slice(0, 500)}`
      }).join("\n\n")
    : "(No AI Tutor interactions yet for this stage)"

  const prompt = `You are an educational assessment expert analyzing a student's thinking development through their AI Tutor conversations.

## Evaluation Rubric
${rubric.criteria}

## Student: ${student.name}
## Stage: ${stageName}

## Student-AI Tutor Conversation History
${conversationText}

## Your Task
Analyze the student's conversation above against the rubric. Reply in the SAME LANGUAGE as the rubric.

### Rubric Assessment (DO THIS FIRST — answer each rubric criterion directly)
Go through EACH criterion in the rubric ONE BY ONE. For each criterion, write:
- **[Criterion name]: [Assessment]**
- Support with 1-2 quotes from the conversation.

### Overall Thinking Level
One sentence summarizing the student's thinking level.

### Key Strengths
Bullet points (2 max).

### Key Growth Areas
Bullet points (2 max).

### Recommendations
1-2 actionable suggestions for the teacher.

Be specific, evidence-based, and constructive. Under 350 words.`

  try {
    const messages: ChatMessage[] = [
      { role: "system", content: prompt },
      { role: "user", content: "Analyze this student's thinking development." },
    ]
    const result = await chatCompletion(messages, { temperature: 0.5, maxTokens: 1200 })

    // Save to DB
    const analysis = await prisma.studentThinkingAnalysis.create({
      data: {
        userId: parsed.data.studentId,
        courseId,
        stageId: parsed.data.stageId,
        rubricId: rubric.id,
        content: result.content,
        usage: result.usage as object,
      },
    })

    return ok({
      analysis: {
        id: analysis.id,
        studentName: student.name,
        stageId: parsed.data.stageId,
        content: result.content,
        createdAt: analysis.createdAt.toISOString(),
        usage: result.usage,
      },
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Analysis failed"
    return fail(message, 502)
  }
}
