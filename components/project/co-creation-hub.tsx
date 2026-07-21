"use client"

import { useEffect, useMemo, useState } from "react"
import { ArrowLeft, ChevronDown, ChevronRight, MessageCircle, Search, ThumbsUp } from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { getCoCreationItems, toggleStageWorkLike, type CoCreationItem } from "@/lib/api-client"

interface CoCreationHubProps {
  projectId: string
  onBack: () => void
  onViewDetail?: (cardId: string) => void
}

export function CoCreationHub({ projectId, onBack, onViewDetail }: CoCreationHubProps) {
  const [loading, setLoading] = useState(true)
  const [items, setItems] = useState<CoCreationItem[]>([])
  const [stages, setStages] = useState<Array<{ id: string; name: string }>>([])
  const [searchQuery, setSearchQuery] = useState("")
  const [selectedStageId, setSelectedStageId] = useState("")
  const [sortBy, setSortBy] = useState<"latest" | "popular">("latest")

  const selectedStageName = useMemo(
    () => stages.find((stage) => stage.id === selectedStageId)?.name ?? "All stages",
    [selectedStageId, stages],
  )

  const loadItems = async () => {
    setLoading(true)
    try {
      const data = await getCoCreationItems(projectId, {
        stageId: selectedStageId || undefined,
        q: searchQuery || undefined,
        sort: sortBy,
      })
      setStages(data.stages)
      setItems(data.items)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't load showcase")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadItems()
    }, 250)
    return () => window.clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, selectedStageId, searchQuery, sortBy])

  const handleLike = async (itemId: string, event: React.MouseEvent) => {
    event.stopPropagation()
    try {
      const result = await toggleStageWorkLike(itemId)
      setItems((current) =>
        current.map((item) =>
          item.id === itemId ? { ...item, likes: result.likes, isLiked: result.liked } : item,
        ),
      )
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't like")
    }
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-30 bg-card border-b border-border shadow-sm">
        <div className="mx-auto max-w-7xl px-4 py-3 sm:px-6 lg:px-8 space-y-3">
          <div>
            <Button variant="ghost" size="sm" onClick={onBack} className="gap-2 text-muted-foreground hover:text-foreground -ml-2 mb-1">
              <ArrowLeft className="size-4" />
              Back to project workspace
            </Button>
            <h1 className="text-2xl font-bold text-foreground mb-0.5">Project showcase</h1>
            <p className="text-sm text-muted-foreground">Published stage deliverables from all teams</p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[200px] max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
              <Input
                type="text"
                placeholder="Search teams, stages, or content…"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                className="pl-10 h-10"
              />
            </div>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" className="gap-2 h-10">
                  {selectedStageName}
                  <ChevronDown className="size-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start">
                <DropdownMenuItem onClick={() => setSelectedStageId("")}>All stages</DropdownMenuItem>
                {stages.map((stage) => (
                  <DropdownMenuItem key={stage.id} onClick={() => setSelectedStageId(stage.id)}>
                    {stage.name}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>

            <div className="flex rounded-lg border border-border overflow-hidden">
              <button
                onClick={() => setSortBy("latest")}
                className={`px-4 py-2 text-sm font-medium transition-colors ${
                  sortBy === "latest" ? "bg-primary text-primary-foreground" : "bg-card hover:bg-secondary"
                }`}
              >
                Sort by time
              </button>
              <button
                onClick={() => setSortBy("popular")}
                className={`px-4 py-2 text-sm font-medium transition-colors ${
                  sortBy === "popular" ? "bg-primary text-primary-foreground" : "bg-card hover:bg-secondary"
                }`}
              >
                Sort by popularity
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        {loading ? (
          <div className="text-center py-12 text-muted-foreground">Loading showcase...</div>
        ) : items.length === 0 ? (
          <div className="text-center py-12">
            <p className="text-muted-foreground">No published deliverables yet</p>
          </div>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((item) => (
              <Card key={item.id} className="group border border-border transition-all hover:border-primary/30 hover:shadow-xl hover:-translate-y-1 overflow-hidden">
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-foreground">{item.teamName}</span>
                    {item.isMine && <Badge variant="secondary">Your team</Badge>}
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  <h3 className="font-semibold text-foreground leading-snug group-hover:text-primary transition-colors">
                    {item.blockTitle}
                  </h3>
                  <p className="text-sm text-muted-foreground line-clamp-3 leading-relaxed">
                    {item.summary || "Stage deliverable published. Open to read the full submission."}
                  </p>
                  {item.attachmentUrl && (
                    <p className="text-xs text-primary truncate">Attachment: {item.attachmentName || "Open attachment"}</p>
                  )}
                  <div className="flex items-center gap-2">
                    <Badge variant="secondary" className="text-xs">{item.stageName}</Badge>
                    <span className="text-xs text-muted-foreground">{item.time}</span>
                  </div>
                  <div className="flex items-center justify-between pt-3 border-t border-border">
                    <div className="flex items-center gap-4">
                      <button
                        onClick={(event) => void handleLike(item.id, event)}
                        className={`flex items-center gap-1 text-sm transition-colors ${
                          item.isLiked ? "text-primary font-medium" : "text-muted-foreground hover:text-primary"
                        }`}
                      >
                        <ThumbsUp className={`size-4 ${item.isLiked ? "fill-primary" : ""}`} />
                        {item.likes}
                      </button>
                      <span className="flex items-center gap-1 text-sm text-muted-foreground">
                        <MessageCircle className="size-4" />
                        {item.comments}
                      </span>
                    </div>
                    <Button size="sm" onClick={() => onViewDetail?.(item.id)} className="gap-1">
                      View details
                      <ChevronRight className="size-3" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </main>
    </div>
  )
}
