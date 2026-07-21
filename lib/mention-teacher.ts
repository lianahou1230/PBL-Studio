/** Canonical token for notifying the instructor from student discussion. */
export const TEACHER_MENTION_TOKEN = "@Instructor"

/** Also recognize legacy Chinese @老师 in stored content. */
const MENTION_SPLIT = /(@Instructor|@老师)/g

export type MentionSegment =
  | { type: "text"; value: string }
  | { type: "mention"; value: string }

export function isTeacherMentionToken(value: string) {
  return value === TEACHER_MENTION_TOKEN || value === "@老师"
}

/** Split content into text / mention segments for display. */
export function splitTeacherMentions(content: string): MentionSegment[] {
  if (!content) return [{ type: "text", value: "" }]
  const parts = content.split(MENTION_SPLIT)
  const segments: MentionSegment[] = []
  for (const part of parts) {
    if (!part) continue
    if (isTeacherMentionToken(part)) {
      segments.push({ type: "mention", value: TEACHER_MENTION_TOKEN })
    } else {
      segments.push({ type: "text", value: part })
    }
  }
  return segments.length > 0 ? segments : [{ type: "text", value: content }]
}

/**
 * Insert @Instructor at the selection (or append).
 * Adds a leading space when needed so typing can continue cleanly.
 */
export function insertTeacherMention(
  text: string,
  selectionStart?: number,
  selectionEnd?: number,
): { next: string; cursor: number } {
  const start = selectionStart ?? text.length
  const end = selectionEnd ?? start
  const before = text.slice(0, start)
  const after = text.slice(end)
  const needLeadingSpace = before.length > 0 && !/\s$/.test(before)
  const needTrailingSpace = after.length === 0 || !/^\s/.test(after)
  const inserted =
    (needLeadingSpace ? " " : "") + TEACHER_MENTION_TOKEN + (needTrailingSpace ? " " : "")
  const next = before + inserted + after
  return { next, cursor: before.length + inserted.length }
}
