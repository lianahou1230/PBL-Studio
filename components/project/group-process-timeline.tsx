"use client"

import { useEffect, useState } from "react"
import { CheckCircle2, FileEdit, MessageCircle, Megaphone, RefreshCw, Sparkles } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { getGroupProcessTimeline, type GroupTimelineEvent } from "@/lib/api-client"

function kindLabel(kind: GroupTimelineEvent["kind"]) {
  switch (kind) {
    case "snapshot":
      return "Draft snapshot"
    case "publish":
      return "Published to showcase"
    case "complete":
      return "Stage complete"
    case "discussion":
      return "Discussion"
    case "intervention":
      return "Instructor feedback"
    case "comment":
      return "Peer comment"
    default:
      return "Activity"
  }
}

function KindIcon({ kind }: { kind: GroupTimelineEvent["kind"] }) {
  const className = "size-4 shrink-0"
  switch (kind) {
    case "snapshot":
      return <FileEdit className={className} />
    case "publish":
      return <RefreshCw className={className} />
    case "complete":
      return <CheckCircle2 className={className} />
    case "discussion":
      return <MessageCircle className={className} />
    case "intervention":
      return <Megaphone className={className} />
    case "comment":
      return <Sparkles className={className} />
    default:
      return <MessageCircle className={className} />
  }
}

export function GroupProcessTimeline({ projectId, groupId }: { projectId: string; groupId: string }) {
  const [events, setEvents] = useState<GroupTimelineEvent[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    setLoading(true)
    setError(null)
    getGroupProcessTimeline(projectId, groupId)
      .then((res) => {
        if (!active) return
        setEvents(res.events)
      })
      .catch((e: unknown) => {
        if (!active) return
        setError(e instanceof Error ? e.message : "Couldn't load")
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [projectId, groupId])

  return (
    <Card>
      <CardHeader className="pb-2 border-b">
        <CardTitle className="text-base flex items-center gap-2">
          <RefreshCw className="size-4 text-primary" />
          Project timeline
        </CardTitle>
        <p className="text-xs text-muted-foreground font-normal">
          Draft saves, showcase publishes, stage completions, discussions, instructor feedback, and peer comments (newest first).
        </p>
      </CardHeader>
      <CardContent className="pt-4">
        {loading ? (
          <p className="text-sm text-muted-foreground py-6 text-center">Loading timeline…</p>
        ) : error ? (
          <p className="text-sm text-destructive py-4 text-center">{error}</p>
        ) : events.length === 0 ? (
          <p className="text-sm text-muted-foreground py-6 text-center">No activity yet.</p>
        ) : (
          <ul className="space-y-3 max-h-[min(360px,50vh)] overflow-y-auto pr-1">
            {events.map((e) => (
              <li key={e.id} className="flex gap-3 text-sm border-b border-border/60 pb-3 last:border-0 last:pb-0">
                <div className="mt-0.5 text-muted-foreground">
                  <KindIcon kind={e.kind} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 gap-y-1">
                    <Badge variant="outline" className="text-[10px] h-5 px-1.5">
                      {kindLabel(e.kind)}
                    </Badge>
                    {e.stageName ? (
                      <span className="text-xs text-muted-foreground truncate">{e.stageName}</span>
                    ) : null}
                  </div>
                  <p className="font-medium text-foreground mt-1">{e.title}</p>
                  {e.detail ? <p className="text-muted-foreground mt-1 whitespace-pre-wrap line-clamp-3">{e.detail}</p> : null}
                  <div className="flex flex-wrap gap-x-2 text-xs text-muted-foreground mt-1.5">
                    <time dateTime={e.at}>
                      {new Date(e.at).toLocaleString("en-US", {
                        month: "2-digit",
                        day: "2-digit",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </time>
                    {e.actor ? <span>· {e.actor}</span> : null}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
