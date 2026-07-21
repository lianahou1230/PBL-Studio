"use client"

import { useEffect, useState } from "react"
import { Bell, ChevronRight, CheckCircle2, ClipboardList, FileText, Link2, Megaphone, MessageSquare, Paperclip, Reply, Users } from "lucide-react"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { getMyTodos, markMyTodoRead, type MyTodoItem } from "@/lib/api-client"
import { isInstructorReminderTitle, NOTIFICATION_TITLE } from "@/lib/ui-labels"

interface TodoSectionProps {
  onTodoNavigate?: (todo: MyTodoItem) => void
}

export function TodoSection({ onTodoNavigate }: TodoSectionProps) {
  const [todos, setTodos] = useState<MyTodoItem[]>([])
  const [loading, setLoading] = useState(true)
  const [reminderDetail, setReminderDetail] = useState<MyTodoItem | null>(null)

  useEffect(() => {
    let active = true
    getMyTodos()
      .then((response) => {
        if (active) setTodos(response.todos)
      })
      .catch(() => {
        if (active) setTodos([])
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const markReadAndRemove = async (todo: MyTodoItem) => {
    if (todo.stickyUntilResolved) return
    try {
      await markMyTodoRead(todo.id)
      setTodos((current) => current.filter((item) => item.id !== todo.id))
    } catch {
      /* Marking read failed — do not block further actions */
    }
  }

  const handleTodoClick = async (todo: MyTodoItem) => {
    if (todo.type === "reminder" || isInstructorReminderTitle(todo.message)) {
      setReminderDetail(todo)
      await markReadAndRemove(todo)
      return
    }

    const canGo =
      Boolean(todo.courseId && (todo.projectId || todo.notificationType === "COURSE_ANNOUNCEMENT"))
    if (!canGo) {
      toast.error("Couldn't open this item")
      return
    }

    await markReadAndRemove(todo)
    onTodoNavigate?.(todo)
  }

  const isEmpty = !loading && todos.length === 0

  return (
    <section className="w-full" suppressHydrationWarning>
      <Card className="shadow-sm overflow-hidden" suppressHydrationWarning>
        <CardHeader className="py-2.5 px-4 bg-card border-b border-border/50" suppressHydrationWarning>
          <CardTitle className="flex items-center gap-2 text-sm font-semibold" suppressHydrationWarning>
            <ClipboardList className="size-4 text-primary" />
            <span suppressHydrationWarning>To-do</span>
            {!isEmpty && (
              <span className="ml-auto rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary" suppressHydrationWarning>
                {todos.length} open
              </span>
            )}
          </CardTitle>
        </CardHeader>

        <CardContent className="p-0" suppressHydrationWarning>
          {loading ? (
            <div className="py-8 text-center text-sm text-muted-foreground">Loading…</div>
          ) : isEmpty ? (
            <div className="flex flex-col items-center justify-center py-8 text-center px-4" suppressHydrationWarning>
              <div className="mb-2 flex size-10 items-center justify-center rounded-full bg-accent/10">
                <CheckCircle2 className="size-5 text-accent" />
              </div>
              <p className="text-sm font-medium text-foreground" suppressHydrationWarning>
                You&apos;re caught up
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground" suppressHydrationWarning>
                New feedback and reminders will show up here
              </p>
            </div>
          ) : (
            <div
              className="max-h-[180px] overflow-y-auto px-4 py-1 [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:bg-border [&::-webkit-scrollbar-thumb]:rounded-full hover:[&::-webkit-scrollbar-thumb]:bg-muted-foreground/40"
              style={{ scrollbarWidth: "thin", scrollbarGutter: "stable" }}
              suppressHydrationWarning
            >
              <div className="divide-y divide-border/30" suppressHydrationWarning>
                {todos.map((todo) => (
                  <TodoItem key={todo.id} todo={todo} onClick={() => void handleTodoClick(todo)} />
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={Boolean(reminderDetail)} onOpenChange={(open) => !open && setReminderDetail(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Bell className="size-4 text-blue-500" />
              {NOTIFICATION_TITLE.instructorReminder}
            </DialogTitle>
            <DialogDescription className="sr-only">Instructor reminder</DialogDescription>
          </DialogHeader>
          {reminderDetail ? (
            <div className="space-y-3">
              {(reminderDetail.source || reminderDetail.time) && (
                <p className="text-xs text-muted-foreground">
                  {[reminderDetail.source, reminderDetail.time].filter(Boolean).join(" · ")}
                </p>
              )}
              <p className="text-sm leading-relaxed whitespace-pre-wrap text-foreground">
                {reminderDetail.detail || reminderDetail.message}
              </p>
              {(reminderDetail.attachmentUrl || reminderDetail.linkUrl) && (
                <div className="flex flex-wrap gap-3 pt-1">
                  {reminderDetail.attachmentUrl ? (
                    <a
                      href={reminderDetail.attachmentUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 text-sm text-primary hover:underline"
                    >
                      <Paperclip className="size-3.5" />
                      {reminderDetail.attachmentName || "View attachment"}
                    </a>
                  ) : null}
                  {reminderDetail.linkUrl ? (
                    <a
                      href={reminderDetail.linkUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 text-sm text-primary hover:underline"
                    >
                      <Link2 className="size-3.5" />
                      Open link
                    </a>
                  ) : null}
                </div>
              )}
            </div>
          ) : null}
          <DialogFooter>
            <Button type="button" onClick={() => setReminderDetail(null)}>
              Got it
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  )
}

function TodoItem({ todo, onClick }: { todo: MyTodoItem; onClick: () => void }) {
  const getIcon = () => {
    switch (todo.type) {
      case "feedback":
        return <MessageSquare className="size-3.5 text-primary" />
      case "reply":
        return <Reply className="size-3.5 text-emerald-600" />
      case "cross_group":
        return <Users className="size-3.5 text-violet-600" />
      case "team":
        return <Users className="size-3.5 text-orange-600" />
      case "announcement":
        return <Megaphone className="size-3.5 text-sky-600" />
      case "reminder":
        return <Bell className="size-3.5 text-blue-500" />
      default:
        return <FileText className="size-3.5 text-amber-500" />
    }
  }

  const getIconBg = () => {
    switch (todo.type) {
      case "feedback":
        return "bg-primary/10"
      case "reply":
        return "bg-emerald-500/10"
      case "cross_group":
        return "bg-violet-500/10"
      case "team":
        return "bg-orange-500/10"
      case "announcement":
        return "bg-sky-500/10"
      case "reminder":
        return "bg-blue-500/10"
      default:
        return "bg-amber-500/10"
    }
  }

  const getTypeLabel = () => {
    switch (todo.type) {
      case "feedback":
        return "Instructor feedback"
      case "reply":
        return "New reply"
      case "cross_group":
        return "Peer comment"
      case "team":
        return "Team"
      case "announcement":
        return "Course announcement"
      case "reminder":
        return "Reminder"
      default:
        return null
    }
  }

  const canOpen =
    todo.type === "reminder" ||
    isInstructorReminderTitle(todo.message) ||
    Boolean(todo.courseId && (todo.projectId || todo.notificationType === "COURSE_ANNOUNCEMENT"))

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!canOpen}
      className={cn(
        "group flex w-full items-center justify-between py-2.5 px-2 -mx-2 rounded-md transition-all text-left",
        canOpen ? "cursor-pointer hover:bg-muted/50" : "cursor-not-allowed opacity-70",
      )}
      suppressHydrationWarning
    >
      <div className="flex items-center gap-2.5 min-w-0 flex-1">
        <div className={cn("flex size-7 shrink-0 items-center justify-center rounded-full", getIconBg())}>
          {getIcon()}
        </div>
        <div className="min-w-0 flex-1">
          {getTypeLabel() ? (
            <p className="text-[10px] font-medium text-muted-foreground mb-0.5">{getTypeLabel()}</p>
          ) : null}
          <p className="text-sm font-medium text-foreground truncate leading-tight" suppressHydrationWarning>
            {todo.message}
          </p>
          {todo.detail ? (
            <p className="text-xs text-muted-foreground line-clamp-2 leading-snug mt-0.5" suppressHydrationWarning>
              {todo.detail}
            </p>
          ) : null}
          {todo.source ? (
            <p className="text-[11px] text-muted-foreground truncate leading-tight mt-0.5" suppressHydrationWarning>
              {todo.source}{todo.time ? ` · ${todo.time}` : ""}
            </p>
          ) : null}
          {(todo.attachmentUrl || todo.linkUrl) && (
            <div className="mt-1 flex flex-wrap gap-2">
              {todo.attachmentUrl ? (
                <a
                  href={todo.attachmentUrl}
                  target="_blank"
                  rel="noreferrer"
                  onClick={(event) => event.stopPropagation()}
                  className="inline-flex items-center gap-1 text-[11px] text-primary hover:underline"
                >
                  <Paperclip className="size-3" />
                  {todo.attachmentName || "View attachment"}
                </a>
              ) : null}
              {todo.linkUrl ? (
                <a
                  href={todo.linkUrl}
                  target="_blank"
                  rel="noreferrer"
                  onClick={(event) => event.stopPropagation()}
                  className="inline-flex items-center gap-1 text-[11px] text-primary hover:underline"
                >
                  Open link
                </a>
              ) : null}
            </div>
          )}
        </div>
      </div>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
    </button>
  )
}
