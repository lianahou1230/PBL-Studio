import { GraduationCap } from "lucide-react"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"

export type AuthorRole = "STUDENT" | "TEACHER"

export function isTeacherAuthor(role: AuthorRole) {
  return role === "TEACHER"
}

export function discussionCardClass(isTeacher: boolean) {
  return isTeacher ? "bg-amber-50/50 border-amber-200/50" : "bg-card"
}

export function discussionReplyCardClass(isTeacher: boolean) {
  return isTeacher ? "bg-amber-50/50 border-amber-200/50" : "bg-muted/30"
}

export function crossGroupRowClass(isTeacher: boolean) {
  return isTeacher ? "bg-amber-50/30" : ""
}

export function crossGroupCommentShellClass(isTeacher: boolean) {
  return isTeacher ? "p-3 -mx-3 rounded-lg bg-amber-50/50 border border-amber-200/30" : ""
}

export function crossGroupReplyCardClass(isTeacher: boolean) {
  return isTeacher ? "bg-amber-50/50 border-amber-200/50" : "bg-muted/30 border-border/30"
}

export function TeacherBadge({
  size = "md",
  className,
}: {
  size?: "sm" | "md"
  className?: string
}) {
  return (
    <Badge
      variant="outline"
      className={cn(
        "bg-amber-500 text-white border-0 gap-1 hover:bg-amber-500",
        size === "sm" ? "text-[10px] h-5 px-1.5" : "text-xs h-5 px-2",
        className,
      )}
    >
      <GraduationCap className={size === "sm" ? "size-3" : "size-3.5"} />
      Instructor
    </Badge>
  )
}

export function GroupOrTeacherBadge({
  authorRole,
  groupName,
  size = "md",
  className,
}: {
  authorRole: AuthorRole
  groupName?: string
  size?: "sm" | "md"
  className?: string
}) {
  if (isTeacherAuthor(authorRole)) {
    return <TeacherBadge size={size} className={className} />
  }
  return (
    <Badge
      variant="outline"
      className={cn(size === "sm" ? "text-[10px] h-4 px-1" : "text-xs h-5 px-1.5", className)}
    >
      {groupName || "Team"}
    </Badge>
  )
}

export function MessageAuthorAvatar({
  author,
  authorRole,
  size = "md",
  className,
}: {
  author: string
  authorRole: AuthorRole
  size?: "sm" | "md" | "lg"
  className?: string
}) {
  const isTeacher = isTeacherAuthor(authorRole)
  const sizeClass = size === "sm" ? "size-7" : size === "lg" ? "size-12" : "size-9"
  const iconClass = size === "sm" ? "size-3.5" : size === "lg" ? "size-5" : "size-4"
  const textClass = size === "sm" ? "text-[10px]" : size === "lg" ? "text-sm" : "text-xs"

  return (
    <Avatar className={cn(sizeClass, "shrink-0 border-2 shadow-sm border-background", className)}>
      <AvatarFallback
        className={cn(
          isTeacher ? "bg-amber-500 text-white" : "bg-blue-100 text-blue-700",
          textClass,
        )}
      >
        {isTeacher ? <GraduationCap className={iconClass} /> : author.slice(0, 1)}
      </AvatarFallback>
    </Avatar>
  )
}
