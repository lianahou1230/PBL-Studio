import { UserRole } from "@prisma/client"
import { prisma } from "@/lib/db"
import { fail, ok } from "@/lib/http"
import { requireRole } from "@/lib/auth"
import { toRelativeTime } from "@/lib/project-collab"

export async function GET(request: Request, context: { params: Promise<{ courseId: string }> }) {
  const user = await requireRole(UserRole.TEACHER)
  if (!user || user === "forbidden") return fail("Unauthorized", 403)

  const { courseId } = await context.params
  const url = new URL(request.url)
  const studentId = url.searchParams.get("studentId")
  const stageId = url.searchParams.get("stageId")
  const format = url.searchParams.get("format")

  // Get all project stages for course projects
  const projects = await prisma.project.findMany({
    where: { courseId },
    select: { id: true, name: true, stages: { select: { id: true, name: true }, orderBy: { order: "asc" } } },
  })

  const messages = await prisma.aITutorMessage.findMany({
    where: {
      userId: studentId || undefined,
      stageId: stageId || undefined,
      projectId: { in: projects.flatMap((p) => p.stages.map(() => p.id)) },
    },
    orderBy: { createdAt: "asc" },
    include: {
      user: { select: { id: true, name: true, email: true } },
    },
  })

  if (format === "csv") {
    const header = "Student,Email,Project,Stage,Role,Type,Content,Time"
    const rows = messages.map((m) => {
      const project = projects.find((p) => p.stages.some((s) => s.id === m.stageId))
      const stage = project?.stages.find((s) => s.id === m.stageId)
      return [
        m.user.name,
        m.user.email,
        project?.name ?? "",
        stage?.name ?? "",
        m.roleKey,
        m.msgRole,
        `"${(m.content || "").replace(/"/g, '""')}"`,
        m.createdAt.toISOString(),
      ].join(",")
    })
    const csv = [header, ...rows].join("\n")
    const BOM = "﻿"
    return new Response(BOM + csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="ai-interactions-${courseId.slice(0, 8)}.csv"`,
      },
    })
  }

  return ok({
    interactions: messages.map((m) => ({
      id: m.id,
      studentName: m.user.name,
      studentEmail: m.user.email,
      projectId: m.projectId,
      stageId: m.stageId,
      role: m.roleKey,
      type: m.msgRole,
      content: m.content,
      time: toRelativeTime(m.createdAt),
      createdAt: m.createdAt.toISOString(),
    })),
  })
}
