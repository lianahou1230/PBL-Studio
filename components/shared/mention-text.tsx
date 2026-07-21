import { splitTeacherMentions } from "@/lib/mention-teacher"
import { cn } from "@/lib/utils"

export function MentionText({
  content,
  className,
}: {
  content: string
  className?: string
}) {
  const segments = splitTeacherMentions(content)

  return (
    <p className={cn("whitespace-pre-wrap", className)}>
      {segments.map((segment, index) =>
        segment.type === "mention" ? (
          <span key={index} className="font-medium text-primary">
            {segment.value}
          </span>
        ) : (
          <span key={index}>{segment.value}</span>
        ),
      )}
    </p>
  )
}
