import { Paperclip } from "lucide-react"

export function AttachmentLink({
  url,
  name,
  className = "mt-2",
}: {
  url: string
  name?: string | null
  className?: string
}) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className={`inline-flex items-center gap-2 text-sm text-primary hover:underline ${className}`}
    >
      <Paperclip className="size-4" />
      {name || "Open attachment"}
    </a>
  )
}
