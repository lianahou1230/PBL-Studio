const STORAGE_PREFIX = "pbl-teacher-announcement-draft-v1:"

export type AnnouncementDraft = {
  title: string
  content: string
  isPinned: boolean
  savedAt: string
}

function draftKey(courseId: string) {
  return `${STORAGE_PREFIX}${courseId}`
}

function isAnnouncementDraft(value: unknown): value is AnnouncementDraft {
  if (typeof value !== "object" || value === null) return false
  const o = value as Record<string, unknown>
  return (
    typeof o.title === "string" &&
    typeof o.content === "string" &&
    typeof o.isPinned === "boolean" &&
    typeof o.savedAt === "string"
  )
}

export function loadAnnouncementDraft(courseId: string): AnnouncementDraft | null {
  if (typeof window === "undefined" || !courseId) return null
  try {
    const raw = localStorage.getItem(draftKey(courseId))
    if (!raw) return null
    const data = JSON.parse(raw) as unknown
    return isAnnouncementDraft(data) ? data : null
  } catch {
    return null
  }
}

export function saveAnnouncementDraft(
  courseId: string,
  draft: Pick<AnnouncementDraft, "title" | "content" | "isPinned">,
): AnnouncementDraft {
  const saved: AnnouncementDraft = {
    title: draft.title,
    content: draft.content,
    isPinned: draft.isPinned,
    savedAt: new Date().toISOString(),
  }
  if (typeof window !== "undefined" && courseId) {
    localStorage.setItem(draftKey(courseId), JSON.stringify(saved))
  }
  return saved
}

export function clearAnnouncementDraft(courseId: string): void {
  if (typeof window === "undefined" || !courseId) return
  localStorage.removeItem(draftKey(courseId))
}
