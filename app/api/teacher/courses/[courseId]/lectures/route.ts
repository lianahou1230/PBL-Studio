import { randomUUID } from "crypto"
import { mkdir, writeFile, unlink } from "fs/promises"
import path from "path"
import { UserRole } from "@prisma/client"
import { z } from "zod"
import { prisma } from "@/lib/db"
import { fail, ok } from "@/lib/http"
import { requireRole } from "@/lib/auth"
import { extractText, getLectureFilePath } from "@/lib/lecture-extract"

const LECTURE_FILES_DIR = path.join(process.cwd(), "Lecture Files")
const MAX_BYTES = 20 * 1024 * 1024 // 20 MB for lecture files

function sanitizeFilename(name: string) {
  // Keep letters, digits, CJK characters, dots, underscores, hyphens, parentheses
  return name.replace(/[<>:"/\\|?*\x00-\x1f]/g, "_").slice(0, 120)
}

const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"

// ─── GET: list lecture files for a course ─────────────────────

export async function GET(_: Request, context: { params: Promise<{ courseId: string }> }) {
  const user = await requireRole(UserRole.TEACHER)
  if (!user) return fail("Not signed in", 401)
  if (user === "forbidden") return fail("Instructors only", 403)

  const { courseId } = await context.params

  const course = await prisma.course.findFirst({
    where: { id: courseId, teacherId: user.id },
    select: { id: true, name: true },
  })
  if (!course) return fail("Course not found", 404)

  const files = await prisma.lectureFile.findMany({
    where: { courseId },
    orderBy: { createdAt: "desc" },
  })

  return ok({
    files: files.map((f) => ({
      id: f.id,
      fileName: f.fileName,
      originalName: f.originalName,
      mimeType: f.mimeType,
      size: f.size,
      hasExtractedText: Boolean(f.extractedText),
      createdAt: f.createdAt.toISOString(),
    })),
  })
}

// ─── POST: upload a lecture file ──────────────────────────────

export async function POST(request: Request, context: { params: Promise<{ courseId: string }> }) {
  const user = await requireRole(UserRole.TEACHER)
  if (!user) return fail("Not signed in", 401)
  if (user === "forbidden") return fail("Instructors only", 403)

  const { courseId } = await context.params

  const course = await prisma.course.findFirst({
    where: { id: courseId, teacherId: user.id },
    select: { id: true },
  })
  if (!course) return fail("Course not found", 404)

  const formData = await request.formData().catch(() => null)
  if (!formData) return fail("Invalid request format", 400)

  const file = formData.get("file")
  if (!(file instanceof File)) return fail('Upload a file using the multipart field "file"', 400)

  if (file.size > MAX_BYTES) {
    return fail(`File too large — max ${Math.floor(MAX_BYTES / 1024 / 1024)} MB`, 413)
  }

  const buffer = Buffer.from(await file.arrayBuffer())
  const ext = path.extname(file.name || "") || ""
  const storageKey = `${randomUUID()}${ext}`
  const safeOriginal = sanitizeFilename(file.name || "file")

  // Save to Lecture Files/<courseId>/ directory
  const courseDir = path.join(LECTURE_FILES_DIR, courseId)
  await mkdir(courseDir, { recursive: true })

  const diskPath = path.join(courseDir, storageKey)
  await writeFile(diskPath, buffer)

  // Store relative path: "courseId/storageKey"
  const relativePath = `${courseId}/${storageKey}`

  // Extract text for AI knowledge base
  const mimeType = file.type || (ext === ".docx" ? DOCX_MIME : "application/octet-stream")
  const extractedText = await extractText(relativePath, mimeType)

  const record = await prisma.lectureFile.create({
    data: {
      courseId,
      fileName: safeOriginal,
      originalName: safeOriginal,
      filePath: relativePath,
      mimeType,
      size: file.size,
      extractedText,
      uploadedById: user.id,
    },
  })

  return ok({
    file: {
      id: record.id,
      fileName: record.fileName,
      originalName: record.originalName,
      mimeType: record.mimeType,
      size: record.size,
      hasExtractedText: Boolean(record.extractedText),
      createdAt: record.createdAt.toISOString(),
    },
  }, 201)
}

// ─── DELETE: remove a lecture file ────────────────────────────

export async function DELETE(request: Request, context: { params: Promise<{ courseId: string }> }) {
  const user = await requireRole(UserRole.TEACHER)
  if (!user) return fail("Not signed in", 401)
  if (user === "forbidden") return fail("Instructors only", 403)

  const { courseId } = await context.params

  const body = await request.json().catch(() => null)
  const parsed = z.object({ fileId: z.string().min(1) }).safeParse(body)
  if (!parsed.success) return fail("fileId is required", 400)

  const record = await prisma.lectureFile.findFirst({
    where: { id: parsed.data.fileId, courseId },
    select: { id: true, filePath: true },
  })
  if (!record) return fail("File not found", 404)

  // Delete from disk
  try {
    const diskPath = getLectureFilePath(record.filePath)
    await unlink(diskPath)
  } catch {
    // File may already be gone — continue with DB deletion
  }

  await prisma.lectureFile.delete({ where: { id: record.id } })

  return ok({ deleted: true })
}
