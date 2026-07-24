/**
 * Extract text content from lecture files for AI knowledge base.
 * Supports .txt, .md, .docx, and .pdf formats.
 */

import { readFileSync } from "fs"
import { createRequire } from "module"
import path from "path"

const _require = createRequire(import.meta.url)

const LECTURE_FILES_DIR = path.join(process.cwd(), "Lecture Files")

/** Max characters to extract per file to keep prompts manageable. */
const MAX_TEXT_LENGTH = 15000

/**
 * Get the absolute path to a lecture file on disk.
 */
export function getLectureFilePath(filePath: string): string {
  // filePath is relative: "courseId/filename.docx"
  return path.join(LECTURE_FILES_DIR, filePath)
}

/**
 * Extract text content from a file based on its mimetype.
 * Returns null if the format is unsupported or extraction fails.
 */
export async function extractText(filePath: string, mimeType: string): Promise<string | null> {
  const fullPath = getLectureFilePath(filePath)

  try {
    if (mimeType === "text/plain" || path.extname(filePath).toLowerCase() === ".txt") {
      const text = readFileSync(fullPath, "utf-8")
      return text.slice(0, MAX_TEXT_LENGTH)
    }

    if (mimeType === "text/markdown" || path.extname(filePath).toLowerCase() === ".md") {
      const text = readFileSync(fullPath, "utf-8")
      return text.slice(0, MAX_TEXT_LENGTH)
    }

    if (
      mimeType === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
      path.extname(filePath).toLowerCase() === ".docx"
    ) {
      const mammoth = await import("mammoth")
      const buffer = readFileSync(fullPath)
      const result = await mammoth.extractRawText({ buffer })
      return result.value.slice(0, MAX_TEXT_LENGTH)
    }

    if (
      mimeType === "application/pdf" ||
      path.extname(filePath).toLowerCase() === ".pdf"
    ) {
      const pdfParse = _require("pdf-parse")
      const buffer = readFileSync(fullPath)
      const data = await pdfParse(buffer)
      return (data.text || "").slice(0, MAX_TEXT_LENGTH)
    }

    // Unsupported format — return null (file metadata still stored)
    return null
  } catch {
    return null
  }
}

/**
 * Build a knowledge base text block from all lecture files for a course.
 * Used to inject course-specific context into the AI Tutor system prompt.
 */
export function buildLectureKnowledgeBlock(files: Array<{ fileName: string; extractedText: string | null }>): string {
  const filesWithContent = files.filter((f) => f.extractedText && f.extractedText.trim().length > 0)

  if (filesWithContent.length === 0) return ""

  const parts = filesWithContent.map((f) => {
    const label = f.fileName
    const text = f.extractedText!.slice(0, 12000) // Further limit per file in combined prompt
    return `### ${label}\n${text}`
  })

  return `## Course Lecture Materials (Knowledge Base)\nThe following are the instructor's course materials for reference. Use them to provide more targeted, course-specific guidance. Align your advice with the frameworks, terminology, and expectations described in these materials.\n\n${parts.join("\n\n---\n\n")}`
}
