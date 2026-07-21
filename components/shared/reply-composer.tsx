"use client"

import { useRef, useState } from "react"
import { AtSign } from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { uploadFile } from "@/lib/api-client"
import { insertTeacherMention, TEACHER_MENTION_TOKEN } from "@/lib/mention-teacher"

export type ReplyAttachmentPayload = {
  content: string
  attachmentUrl?: string
  attachmentName?: string
}

export function ReplyComposer({
  value,
  onChange,
  placeholder = "Write a reply...",
  submitLabel = "Send",
  showMentionTeacher = false,
  onSubmit,
  onCancel,
}: {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  submitLabel?: string
  /** Student discussion replies show one-click @Instructor */
  showMentionTeacher?: boolean
  onSubmit: (payload: ReplyAttachmentPayload) => void | Promise<void>
  onCancel: () => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [attachment, setAttachment] = useState<{ url: string; name: string } | null>(null)
  const [uploading, setUploading] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const handleUpload = async (file: File | null) => {
    if (!file) return
    setUploading(true)
    try {
      const data = await uploadFile(file)
      setAttachment({ url: data.upload.url, name: data.upload.originalName })
      toast.success("Uploaded")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't upload")
    } finally {
      setUploading(false)
    }
  }

  const handleSubmit = async () => {
    if (!value.trim() || submitting) return
    setSubmitting(true)
    try {
      await onSubmit({
        content: value,
        attachmentUrl: attachment?.url,
        attachmentName: attachment?.name,
      })
      setAttachment(null)
    } finally {
      setSubmitting(false)
    }
  }

  const handleInsertMention = () => {
    const el = inputRef.current
    const { next, cursor } = insertTeacherMention(
      value,
      el?.selectionStart ?? undefined,
      el?.selectionEnd ?? undefined,
    )
    onChange(next)
    requestAnimationFrame(() => {
      el?.focus()
      el?.setSelectionRange(cursor, cursor)
    })
  }

  return (
    <div className="rounded-lg border border-dashed p-3">
      <Input
        ref={inputRef}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="mb-2"
      />
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 min-w-0">
          <Input
            type="file"
            className="max-w-[200px] h-8 text-xs"
            disabled={uploading || submitting}
            onChange={(event) => void handleUpload(event.target.files?.[0] ?? null)}
          />
          {attachment && (
            <Badge variant="secondary" className="max-w-[140px] truncate">
              {attachment.name}
            </Badge>
          )}
          {showMentionTeacher && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 gap-1 shrink-0"
              disabled={submitting}
              onClick={handleInsertMention}
              title={`Insert ${TEACHER_MENTION_TOKEN} — notifies the instructor`}
            >
              <AtSign className="size-3.5" />
              Instructor
            </Button>
          )}
        </div>
        <div className="flex gap-2">
          <Button
            variant="ghost"
            size="sm"
            disabled={submitting}
            onClick={() => {
              setAttachment(null)
              onCancel()
            }}
          >
            Cancel
          </Button>
          <Button size="sm" disabled={!value.trim() || uploading || submitting} onClick={() => void handleSubmit()}>
            {submitLabel}
          </Button>
        </div>
      </div>
    </div>
  )
}
