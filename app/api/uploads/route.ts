import { randomUUID } from "crypto"
import { mkdir, writeFile } from "fs/promises"
import path from "path"
import { requireAuth } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { fail, ok } from "@/lib/http"

const MAX_BYTES = Number(process.env.MAX_UPLOAD_MB || 10) * 1024 * 1024
const UPLOAD_SUBDIR = "uploads"

function sanitizeFilename(name: string) {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120)
}

export async function POST(request: Request) {
  const user = await requireAuth()
  if (!user) {
    return fail("Not signed in", 401)
  }

  const formData = await request.formData().catch(() => null)
  if (!formData) {
    return fail("Invalid request format", 400)
  }

  const file = formData.get("file")
  if (!(file instanceof File)) {
    return fail('Upload a file using the multipart field "file"', 400)
  }

  if (file.size > MAX_BYTES) {
    return fail(`File too large — max ${Math.floor(MAX_BYTES / 1024 / 1024)} MB`, 413)
  }

  const buffer = Buffer.from(await file.arrayBuffer())
  const ext = path.extname(file.name || "") || ""
  const storageKey = `${randomUUID()}${ext}`
  const safeOriginal = sanitizeFilename(file.name || "file")

  const uploadDir = path.join(process.cwd(), "public", UPLOAD_SUBDIR)
  await mkdir(uploadDir, { recursive: true })

  const diskPath = path.join(uploadDir, storageKey)
  await writeFile(diskPath, buffer)

  const publicUrl = `/${UPLOAD_SUBDIR}/${storageKey}`

  const record = await prisma.upload.create({
    data: {
      userId: user.id,
      storageKey,
      originalName: safeOriginal,
      mimeType: file.type || "application/octet-stream",
      size: file.size,
      url: publicUrl,
    },
  })

  return ok({
    upload: {
      id: record.id,
      url: record.url,
      mimeType: record.mimeType,
      size: record.size,
      originalName: record.originalName,
    },
  })
}
