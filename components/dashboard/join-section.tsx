"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { normalizeInviteCodeInput } from "@/lib/invite-code"
import { toast } from "sonner"

interface JoinSectionProps {
  onJoinedCourse?: (courseId: string) => void
}

export function JoinSection({ onJoinedCourse }: JoinSectionProps) {
  const [inviteCode, setInviteCode] = useState("")
  const [loading, setLoading] = useState(false)

  const handleJoinCourse = async () => {
    const code = normalizeInviteCodeInput(inviteCode)
    if (!code) {
      toast.error("Enter the course code from your instructor")
      return
    }
    setLoading(true)
    try {
      const response = await fetch("/api/invites/join-course", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ inviteCode: code }),
        credentials: "include",
      })
      const payload = await response.json()
      if (!response.ok || !payload.success) {
        throw new Error(payload?.error?.message || "Couldn't join course")
      }
      toast.success("Joined course")
      setInviteCode("")
      if (payload.data?.course?.id) {
        onJoinedCourse?.(payload.data.course.id)
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't join course")
    } finally {
      setLoading(false)
    }
  }

  return (
    <Card className="border border-border shadow-sm">
      <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-3 pt-0">
        <div className="flex-1">
          <input
            type="text"
            placeholder="Course code (case-sensitive)"
            value={inviteCode}
            onChange={(e) => setInviteCode(e.target.value)}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            className="flex h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-base font-mono tracking-wide ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
            aria-label="Course code (case-sensitive)"
          />
        </div>
        <div className="flex gap-2 sm:shrink-0">
          <Button
            className="flex-1 sm:flex-none h-11 px-6"
            onClick={handleJoinCourse}
            disabled={loading}
          >
            {loading ? "Joining…" : "Join course"}
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
