"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { AlertTriangle, Bell, Bot, CheckCircle2, ChevronLeft, GraduationCap, Link2, Loader2, MessageCircle, Paperclip, Send, Sparkles, ThumbsUp, Users } from "lucide-react"
import { toast } from "sonner"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Progress } from "@/components/ui/progress"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { GroupProcessTimeline } from "@/components/project/group-process-timeline"
import { AttachmentLink } from "@/components/shared/attachment-link"
import { MentionText } from "@/components/shared/mention-text"
import { ReplyComposer } from "@/components/shared/reply-composer"
import {
  AiTutorBadge,
  GroupOrTeacherBadge,
  MessageAuthorAvatar,
  TeacherBadge,
  crossGroupReplyCardClass,
  crossGroupRowClass,
  discussionCardClass,
  discussionReplyCardClass,
  getAiRoleCardClass,
  getAiRoleLabel,
  isTeacherAuthor,
} from "@/components/shared/teacher-message"
import { cn } from "@/lib/utils"
import {
  createProjectDiscussion,
  createStageWorkComment,
  generateAIGroupSummary,
  getTeacherGroupDetail,
  loadAIGroupSummary,
  replyToDiscussion,
  sendTeacherIntervention,
  toggleDiscussionLike,
  toggleStageWorkCommentLike,
  uploadFile,
  type AIGroupSummary,
  type TeacherGroupDetailData,
} from "@/lib/api-client"

interface GroupDetailTeacherProps {
  groupId: string
  onBack: () => void
  /** Label for the back button; defaults to project monitor. */
  backLabel?: string
}

export function GroupDetailTeacher({
  groupId,
  onBack,
  backLabel = "Back to project monitor",
}: GroupDetailTeacherProps) {
  const [data, setData] = useState<TeacherGroupDetailData["group"] | null>(null)
  const [loading, setLoading] = useState(true)
  const [activeStageId, setActiveStageId] = useState("")
  const [isInterventionOpen, setIsInterventionOpen] = useState(false)
  const [interventionText, setInterventionText] = useState("")
  const [isSending, setIsSending] = useState(false)
  const [newDiscussion, setNewDiscussion] = useState("")
  const [replyingTo, setReplyingTo] = useState<string | null>(null)
  const [replyContent, setReplyContent] = useState("")
  const [attachment, setAttachment] = useState<{ url: string; name: string } | null>(null)
  const [uploading, setUploading] = useState(false)
  const [postingDiscussion, setPostingDiscussion] = useState(false)
  const [interventionAttachment, setInterventionAttachment] = useState<{ url: string; name: string } | null>(null)
  const [interventionLinkUrl, setInterventionLinkUrl] = useState("")
  const [showInterventionLinkInput, setShowInterventionLinkInput] = useState(false)
  const [uploadingInterventionAttachment, setUploadingInterventionAttachment] = useState(false)
  const interventionFileInputRef = useRef<HTMLInputElement>(null)
  const [crossGroupComment, setCrossGroupComment] = useState("")
  const [crossGroupAttachment, setCrossGroupAttachment] = useState<{ url: string; name: string } | null>(null)
  const [uploadingCrossGroupAttachment, setUploadingCrossGroupAttachment] = useState(false)
  const [crossGroupReplyingTo, setCrossGroupReplyingTo] = useState<string | null>(null)
  const [crossGroupReplyContent, setCrossGroupReplyContent] = useState("")
  const [postingCrossGroupComment, setPostingCrossGroupComment] = useState(false)
  const [aiSummary, setAiSummary] = useState<AIGroupSummary | null>(null)
  const [aiSummaryLoading, setAiSummaryLoading] = useState(false)

  const activeStageWork = useMemo(
    () => data?.stages.find((stage) => stage.id === activeStageId) ?? data?.stages[0],
    [activeStageId, data?.stages],
  )
  const stageDiscussions = data?.discussions.filter((item) => !activeStageWork || item.stageId === activeStageWork.id) ?? []
  const stageInteractions = data?.crossGroupInteractions.filter((item) => !activeStageWork || item.stageId === activeStageWork.id) ?? []
  const stageInterventions = data?.interventions.filter((item) => !activeStageWork || item.stageId === activeStageWork.id) ?? []

  const loadData = async () => {
    setLoading(true)
    try {
      const response = await getTeacherGroupDetail(groupId)
      setData(response.group)
      setActiveStageId((current) => current || response.group.stages[0]?.id || "")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to load team details")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadData()
    // Load saved AI summary
    loadAIGroupSummary(groupId)
      .then((res) => { if (res.summary) setAiSummary(res.summary) })
      .catch(() => { /* no saved summary */ })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groupId])

  const resetInterventionForm = () => {
    setInterventionText("")
    setInterventionAttachment(null)
    setInterventionLinkUrl("")
    setShowInterventionLinkInput(false)
  }

  const handleSendIntervention = async () => {
    if (!data || !interventionText.trim()) return
    setIsSending(true)
    try {
      await sendTeacherIntervention(data.id, {
        content: interventionText,
        stageId: activeStageWork?.id,
        linkUrl: interventionLinkUrl.trim() || undefined,
        attachmentUrl: interventionAttachment?.url,
        attachmentName: interventionAttachment?.name,
      })
      setIsInterventionOpen(false)
      resetInterventionForm()
      await loadData()
      toast.success("Instructor feedback sent", { description: "Students will see your guidance in their to-do list" })
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to send")
    } finally {
      setIsSending(false)
    }
  }

  const handleUploadInterventionFile = async (file: File | null) => {
    if (!file) return
    setUploadingInterventionAttachment(true)
    try {
      const res = await uploadFile(file)
      setInterventionAttachment({ url: res.upload.url, name: res.upload.originalName })
      toast.success("Attachment uploaded")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Upload failed")
    } finally {
      setUploadingInterventionAttachment(false)
      if (interventionFileInputRef.current) interventionFileInputRef.current.value = ""
    }
  }

  const handleUploadDiscussionFile = async (file: File | null) => {
    if (!file) return
    setUploading(true)
    try {
      const res = await uploadFile(file)
      setAttachment({ url: res.upload.url, name: res.upload.originalName })
      toast.success("Attachment uploaded")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Upload failed")
    } finally {
      setUploading(false)
    }
  }

  const handleSubmitDiscussion = async () => {
    if (!data || !newDiscussion.trim()) return
    setPostingDiscussion(true)
    try {
      await createProjectDiscussion(data.projectId, {
        groupId: data.id,
        stageId: activeStageWork?.id,
        content: newDiscussion,
        attachmentUrl: attachment?.url,
        attachmentName: attachment?.name,
      })
      setNewDiscussion("")
      setAttachment(null)
      await loadData()
      toast.success("Discussion posted")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to post")
    } finally {
      setPostingDiscussion(false)
    }
  }

  const handleReply = async (
    postId: string,
    payload: { content: string; attachmentUrl?: string; attachmentName?: string },
  ) => {
    if (!payload.content.trim()) return
    try {
      await replyToDiscussion(postId, payload)
      setReplyingTo(null)
      setReplyContent("")
      await loadData()
      toast.success("Reply sent")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to reply")
    }
  }

  const handleToggleDiscussionLike = async (postId: string) => {
    try {
      await toggleDiscussionLike(postId)
      await loadData()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to like")
    }
  }

  const handleUploadCrossGroupAttachment = async (file: File | null) => {
    if (!file) return
    setUploadingCrossGroupAttachment(true)
    try {
      const res = await uploadFile(file)
      setCrossGroupAttachment({ url: res.upload.url, name: res.upload.originalName })
      toast.success("Attachment uploaded")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Upload failed")
    } finally {
      setUploadingCrossGroupAttachment(false)
    }
  }

  const handleSubmitCrossGroupComment = async () => {
    if (!activeStageWork?.stageWorkId || !crossGroupComment.trim() || postingCrossGroupComment || uploadingCrossGroupAttachment) return
    setPostingCrossGroupComment(true)
    try {
      await createStageWorkComment(activeStageWork.stageWorkId, {
        content: crossGroupComment,
        attachmentUrl: crossGroupAttachment?.url,
        attachmentName: crossGroupAttachment?.name,
      })
      setCrossGroupComment("")
      setCrossGroupAttachment(null)
      await loadData()
      toast.success("Instructor feedback posted")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to post")
    } finally {
      setPostingCrossGroupComment(false)
    }
  }

  const handleCrossGroupReply = async (
    commentId: string,
    payload: { content: string; attachmentUrl?: string; attachmentName?: string },
  ) => {
    if (!activeStageWork?.stageWorkId || !payload.content.trim()) return
    try {
      await createStageWorkComment(activeStageWork.stageWorkId, {
        ...payload,
        parentId: commentId,
      })
      setCrossGroupReplyingTo(null)
      setCrossGroupReplyContent("")
      await loadData()
      toast.success("Reply sent")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to reply")
    }
  }

  const handleToggleCrossGroupLike = async (commentId: string) => {
    try {
      await toggleStageWorkCommentLike(commentId)
      await loadData()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to like")
    }
  }

  if (loading) {
    return <div className="min-h-screen bg-[oklch(0.97_0.005_260)] flex items-center justify-center text-muted-foreground">Loading team details...</div>
  }

  if (!data) {
    return (
      <div className="min-h-screen bg-[oklch(0.97_0.005_260)] flex flex-col items-center justify-center gap-4">
        <p className="text-muted-foreground">Team not found or you do not have access.</p>
        <Button variant="outline" onClick={onBack}>{backLabel}</Button>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[oklch(0.97_0.005_260)]">
      <header className="sticky top-0 z-50 bg-background/95 backdrop-blur-sm border-b border-border">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16 gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <Button variant="ghost" size="sm" onClick={onBack} className="gap-2 shrink-0 -ml-2 text-muted-foreground hover:text-foreground">
                <ChevronLeft className="size-4" />
                {backLabel}
              </Button>
              <div className="hidden sm:flex items-center gap-3 min-w-0">
                <div className="p-2 bg-primary/10 rounded-lg shrink-0">
                  <Sparkles className="size-5 text-primary" />
                </div>
                <span className="text-lg font-bold text-foreground">PBL</span>
                <Badge variant="secondary" className="ml-1 shrink-0">Team details</Badge>
              </div>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="flex gap-6">
          <aside className="w-[30%] shrink-0 space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <Users className="size-5 text-primary" />
                  Team overview
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="mb-4">
                  <h2 className="text-xl font-bold text-foreground">{data.name}</h2>
                  <p className="text-sm text-muted-foreground">{data.projectName}</p>
                  <Badge variant={data.updateStatus === "danger" ? "destructive" : "secondary"} className="mt-2">{data.updateStatusLabel}</Badge>
                </div>
                <div className="space-y-3">
                  {data.members.map((member) => (
                    <div key={member.id} className="flex items-center gap-3">
                      <Avatar className="size-9">
                        <AvatarFallback className="bg-primary/10 text-primary text-sm">{member.name.charAt(0)}</AvatarFallback>
                      </Avatar>
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-foreground text-sm">
                          {member.name}
                          {member.isLeader && <span className="ml-1 text-xs text-primary">Leader</span>}
                        </p>
                        <p className={`text-xs ${member.isInactive ? "text-destructive font-medium" : "text-muted-foreground"}`}>Last active: {member.lastActive || "No activity yet"}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card className="border-primary/20 bg-gradient-to-br from-purple-50 to-blue-50">
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <Sparkles className="size-5 text-primary" />
                  Progress summary
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* AI Summary button */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <Sparkles className="size-3.5 text-violet-500" />
                    <span className="text-xs font-medium text-violet-700">AI-powered insight</span>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    className="gap-1.5 h-7 text-xs border-violet-200 text-violet-700 hover:bg-violet-50 hover:border-violet-300 transition-all duration-200"
                    disabled={aiSummaryLoading}
                    onClick={async () => {
                      if (!data) return
                      setAiSummaryLoading(true)
                      setAiSummary(null)
                      try {
                        const result = await generateAIGroupSummary(data.id)
                        setAiSummary(result.summary)
                      } catch (error) {
                        toast.error(error instanceof Error ? error.message : "AI summary failed")
                      } finally {
                        setAiSummaryLoading(false)
                      }
                    }}
                    suppressHydrationWarning
                  >
                    {aiSummaryLoading ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Bot className="size-3.5" />
                    )}
                    <span suppressHydrationWarning>
                      {aiSummaryLoading ? "Analyzing..." : aiSummary ? "Regenerate" : "AI Summary"}
                    </span>
                  </Button>
                </div>

                {/* AI Summary result */}
                {aiSummary && (
                  <div className="relative rounded-xl p-4 bg-gradient-to-br from-violet-50/80 via-white to-indigo-50/80 border border-violet-300/70 shadow-sm">
                    <div className="text-sm leading-relaxed whitespace-pre-wrap">{aiSummary.content}</div>
                    <div className="mt-3 pt-2 border-t border-violet-100/60 flex items-center justify-between text-[10px] text-muted-foreground">
                      <span className="flex items-center gap-1"><Sparkles className="size-3 text-violet-400" /> AI Generated</span>
                      <span>{new Date(aiSummary.createdAt).toLocaleString("en-US")}{aiSummary.usage ? ` · ${aiSummary.usage.totalTokens} tokens` : ""}</span>
                    </div>
                  </div>
                )}

                <div>
                  <p className="text-sm font-medium mb-2">Completed {data.summary.completedTasks}/{data.summary.totalTasks} stages</p>
                  <Progress value={data.summary.progressPercent} className="h-2.5" />
                </div>
                <div>
                  <div className="flex items-center gap-1.5 mb-2">
                    <CheckCircle2 className="size-4 text-[oklch(0.6_0.2_145)]" />
                    <span className="text-sm font-medium">Key progress</span>
                  </div>
                  {data.summary.keyProgress.length === 0 ? (
                    <p className="text-sm text-muted-foreground">No stage content updates yet</p>
                  ) : (
                    <ul className="space-y-1.5 pl-5">
                      {data.summary.keyProgress.map((item) => <li key={item} className="text-sm list-disc">{item}</li>)}
                    </ul>
                  )}
                </div>
                <div>
                  <div className="flex items-center gap-1.5 mb-2">
                    <AlertTriangle className="size-4 text-destructive" />
                    <span className="text-sm font-medium text-destructive">Risks</span>
                  </div>
                  {data.summary.risks.length === 0 ? (
                    <p className="text-sm text-muted-foreground">No major risks</p>
                  ) : (
                    <ul className="space-y-1.5 pl-5">
                      {data.summary.risks.map((item) => <li key={item} className="text-sm text-destructive list-disc">{item}</li>)}
                    </ul>
                  )}
                </div>
                <div className="p-3 bg-primary/10 rounded-lg border border-primary/20">
                  <p className="text-sm text-foreground/80 leading-relaxed">{data.summary.suggestions}</p>
                </div>
              </CardContent>
            </Card>
          </aside>

          <div className="flex-1 space-y-6">
            <GroupProcessTimeline projectId={data.projectId} groupId={data.id} />

            <Tabs value={activeStageId} onValueChange={(value) => { setActiveStageId(value); setCrossGroupReplyingTo(null); setCrossGroupReplyContent("") }} className="w-full">
              <TabsList className="w-full h-12 p-1 bg-background border border-border rounded-xl grid" style={{ gridTemplateColumns: `repeat(${Math.max(data.stages.length, 1)}, minmax(0, 1fr))` }}>
                {data.stages.map((stage) => (
                  <TabsTrigger key={stage.id} value={stage.id} className="rounded-lg">
                    {stage.status === "COMPLETED" && <CheckCircle2 className="size-3.5 mr-1.5" />}
                    {stage.name}
                  </TabsTrigger>
                ))}
              </TabsList>

              {data.stages.map((stage) => (
                <TabsContent key={stage.id} value={stage.id} className="mt-6">
                  <Card>
                    <CardHeader className="flex flex-row items-center justify-between border-b bg-muted/30">
                      <div>
                        <CardTitle className="text-base">{stage.name} — Workspace</CardTitle>
                        <p className="text-sm text-muted-foreground mt-1">Read-only · View student stage work</p>
                      </div>
                      <Button onClick={() => setIsInterventionOpen(true)} className="gap-2 bg-gradient-to-r from-primary to-accent">
                        <Bell className="size-4" />
                        Send feedback
                      </Button>
                    </CardHeader>
                    <CardContent className="p-6 space-y-3">
                      <div className="rounded-lg bg-muted/20 border p-5 min-h-40 whitespace-pre-wrap text-sm leading-relaxed">
                        {stage.draftContent || stage.publicContent || "No student submissions for this stage yet."}
                      </div>
                      {stage.attachmentUrl && (
                        <AttachmentLink url={stage.attachmentUrl} name={stage.attachmentName} />
                      )}
                    </CardContent>
                  </Card>
                </TabsContent>
              ))}
            </Tabs>

            <Card>
              <CardHeader className="pb-3 border-b border-border/50">
                <CardTitle className="text-base flex items-center gap-2">
                  <MessageCircle className="size-4 text-primary" />
                  Discussion
                  <Badge variant="secondary" className="ml-2">{stageDiscussions.length} posts</Badge>
                </CardTitle>
                <p className="text-sm text-muted-foreground font-normal pt-1">Join this stage&apos;s team discussion. Students will see your posts and replies in the workspace.</p>
              </CardHeader>
              <CardContent className="p-0">
                <div className="space-y-5 p-6 max-h-[520px] overflow-y-auto">
                  {stageDiscussions.length === 0 ? (
                    <p className="text-sm text-muted-foreground text-center py-6">No discussion yet for this stage. Be the first to post.</p>
                  ) : (
                    stageDiscussions.map((item) => (
                      <div key={item.id} className="flex gap-3">
                        <MessageAuthorAvatar author={item.author} authorRole={item.authorRole} />
                        <div className="flex-1 min-w-0">
                          <div className={cn("rounded-lg border p-4", discussionCardClass(isTeacherAuthor(item.authorRole)))}>
                            <div className="flex items-center gap-2 mb-2 flex-wrap">
                              {isTeacherAuthor(item.authorRole) && <TeacherBadge size="sm" />}
                              <span className="text-sm font-medium">{item.author}</span>
                              <span className="text-xs text-muted-foreground">{item.time}</span>
                            </div>
                            <MentionText content={item.content} className="text-sm leading-relaxed" />
                            {item.attachmentUrl && (
                              <a href={item.attachmentUrl} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-2 text-sm text-primary hover:underline">
                                <Paperclip className="size-4" />
                                {item.attachmentName || "View attachment"}
                              </a>
                            )}
                            <div className="flex items-center gap-3 mt-3">
                              <Button variant="ghost" size="sm" className="h-7 px-2 gap-1" onClick={() => void handleToggleDiscussionLike(item.id)}>
                                <ThumbsUp className={`size-3.5 ${item.isLiked ? "fill-current" : ""}`} />
                                {item.likes}
                              </Button>
                              <Button variant="ghost" size="sm" className="h-7 px-2 gap-1" onClick={() => setReplyingTo(item.id)}>
                                Reply {item.replies.length ? `(${item.replies.length})` : ""}
                              </Button>
                            </div>
                          </div>
                          {(item.replies.length > 0 || replyingTo === item.id) && (
                            <div className="ml-4 mt-2 space-y-2 border-l pl-4">
                              {item.replies.map((reply) => {
                                const aiRoleLabel = getAiRoleLabel(reply.aiRole)
                                const aiRoleColor = getAiRoleCardClass(reply.aiRole)
                                return (
                                <div key={reply.id} className={cn("rounded-lg border p-3", aiRoleColor || discussionReplyCardClass(isTeacherAuthor(reply.authorRole)))}>
                                  <div className="flex items-center gap-2 mb-1 flex-wrap">
                                    {aiRoleLabel ? (
                                      <AiTutorBadge aiRole={reply.aiRole} />
                                    ) : isTeacherAuthor(reply.authorRole) ? (
                                      <TeacherBadge size="sm" />
                                    ) : null}
                                    <span className="text-xs font-medium">{aiRoleLabel ? "AI Tutor" : reply.author}</span>
                                    <span className="text-[10px] text-muted-foreground">{reply.time}</span>
                                  </div>
                                  <MentionText content={reply.content} className="text-sm" />
                                  {reply.attachmentUrl && (
                                    <AttachmentLink url={reply.attachmentUrl} name={reply.attachmentName} />
                                  )}
                                </div>
                              )})}
                              {replyingTo === item.id && (
                                <ReplyComposer
                                  value={replyContent}
                                  onChange={setReplyContent}
                                  placeholder="Write a reply..."
                                  onCancel={() => setReplyingTo(null)}
                                  onSubmit={(payload) => void handleReply(item.id, payload)}
                                />
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
                <div className="border-t border-border p-4 bg-muted/20">
                  <Textarea
                    value={newDiscussion}
                    onChange={(event) => setNewDiscussion(event.target.value)}
                    placeholder="Join the team discussion: guidance, Q&A, or stage feedback…"
                    className="min-h-[96px] mb-3 bg-card"
                  />
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <div className="flex items-center gap-2">
                      <Input type="file" className="max-w-xs" disabled={uploading} onChange={(event) => void handleUploadDiscussionFile(event.target.files?.[0] ?? null)} />
                      {attachment && <Badge variant="secondary">{attachment.name}</Badge>}
                    </div>
                    <Button disabled={!newDiscussion.trim() || postingDiscussion} onClick={() => void handleSubmitDiscussion()} className="gap-2">
                      <Send className="size-4" />
                      {postingDiscussion ? "Posting…" : "Post"}
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3 border-b">
                <CardTitle className="text-base flex items-center gap-2">
                  <MessageCircle className="size-4 text-primary" />
                  Instructor feedback log
                  <Badge variant="secondary" className="ml-2">{stageInterventions.length}</Badge>
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-4 space-y-3">
                {stageInterventions.length === 0 ? (
                  <p className="text-sm text-muted-foreground py-6 text-center">No instructor feedback for this stage yet.</p>
                ) : (
                  stageInterventions.map((item) => (
                    <div key={item.id} className="rounded-lg border bg-amber-50/50 p-4">
                      <div className="flex items-center gap-2 mb-2">
                        <Badge className="bg-amber-500 hover:bg-amber-500">Instructor</Badge>
                        <span className="text-sm font-medium">{item.teacher}</span>
                        <span className="text-xs text-muted-foreground">{item.time}</span>
                      </div>
                      <p className="text-sm whitespace-pre-wrap">{item.content}</p>
                      {item.attachmentUrl ? (
                        <a
                          href={item.attachmentUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-2 inline-flex items-center gap-2 text-sm text-primary hover:underline"
                        >
                          <Paperclip className="size-4" />
                          {item.attachmentName || "View attachment"}
                        </a>
                      ) : null}
                      {item.linkUrl ? (
                        <a
                          href={item.linkUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-2 ml-0 inline-flex items-center gap-2 text-sm text-primary hover:underline"
                        >
                          <Link2 className="size-4" />
                          View link
                        </a>
                      ) : null}
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3 border-b">
                <CardTitle className="text-base flex items-center gap-2">
                  <MessageCircle className="size-4 text-primary" />
                  Peer feedback
                  <Badge variant="secondary" className="ml-2">{stageInteractions.length} items</Badge>
                </CardTitle>
                <p className="text-sm text-muted-foreground font-normal pt-1">Join peer review for this stage. Students will see your comments in the project showcase and team workspace.</p>
              </CardHeader>
              <CardContent className="p-0">
                {!activeStageWork?.isPublished ? (
                  <p className="text-sm text-muted-foreground text-center py-10 px-4">This deliverable is not published to the showcase yet, so peer review is unavailable.</p>
                ) : (
                  <>
                    <div className="border-b border-border p-4 bg-amber-50/40">
                      <div className="flex items-center gap-2 mb-3">
                        <Badge className="bg-amber-500 hover:bg-amber-500 text-white border-0 gap-1">
                          <GraduationCap className="size-3" />
                          Instructor
                        </Badge>
                        <span className="text-sm font-medium">Post instructor feedback</span>
                      </div>
                      <Textarea
                        value={crossGroupComment}
                        onChange={(event) => setCrossGroupComment(event.target.value)}
                        placeholder="Join peer feedback as an instructor and share guidance..."
                        className="min-h-[96px] resize-none mb-3 bg-background"
                      />
                      <div className="flex items-center justify-between gap-3 flex-wrap">
                        <div className="flex items-center gap-2 min-w-0">
                          <Input
                            type="file"
                            className="max-w-[220px] h-8 text-xs"
                            disabled={uploadingCrossGroupAttachment || postingCrossGroupComment}
                            onChange={(event) => void handleUploadCrossGroupAttachment(event.target.files?.[0] ?? null)}
                          />
                          {crossGroupAttachment && (
                            <Badge variant="secondary" className="max-w-[160px] truncate">
                              {crossGroupAttachment.name}
                            </Badge>
                          )}
                        </div>
                        <Button
                          onClick={() => void handleSubmitCrossGroupComment()}
                          disabled={!crossGroupComment.trim() || postingCrossGroupComment || uploadingCrossGroupAttachment}
                          className="gap-2"
                        >
                          <Send className="size-4" />
                          {postingCrossGroupComment ? "Posting..." : "Post"}
                        </Button>
                      </div>
                    </div>
                    {stageInteractions.length === 0 ? (
                      <p className="text-sm text-muted-foreground text-center py-8">No peer feedback for this stage yet. Be the first to comment.</p>
                    ) : (
                      <div className="divide-y">
                        {stageInteractions.map((item) => (
                          <div key={item.id} className={cn("p-4", crossGroupRowClass(isTeacherAuthor(item.authorRole)))}>
                            <div className="flex items-center gap-2 mb-2 flex-wrap">
                              <GroupOrTeacherBadge authorRole={item.authorRole} groupName={item.groupName} size="sm" />
                              <span className="text-sm font-medium">{item.author}</span>
                              <span className="text-xs text-muted-foreground">{item.time}</span>
                            </div>
                            <p className="text-sm leading-relaxed whitespace-pre-wrap">{item.content}</p>
                            {item.attachmentUrl && (
                              <AttachmentLink url={item.attachmentUrl} name={item.attachmentName} />
                            )}
                            <div className="flex gap-2 mt-3">
                              <Button variant="ghost" size="sm" className="h-7 px-2 gap-1" onClick={() => void handleToggleCrossGroupLike(item.id)}>
                                <ThumbsUp className={`size-3.5 ${item.isLiked ? "fill-current" : ""}`} />
                                {item.likes}
                              </Button>
                              <Button variant="ghost" size="sm" className="h-7 px-2" onClick={() => setCrossGroupReplyingTo(item.id)}>Reply</Button>
                            </div>
                            {(item.replies.length > 0 || crossGroupReplyingTo === item.id) && (
                              <div className="ml-4 mt-3 border-l pl-4 space-y-2">
                                {item.replies.map((reply) => (
                                  <div key={reply.id} className={cn("rounded-lg border p-3", crossGroupReplyCardClass(isTeacherAuthor(reply.authorRole)))}>
                                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                                      <GroupOrTeacherBadge authorRole={reply.authorRole} groupName={reply.groupName} size="sm" />
                                      <span className="text-xs font-medium">{reply.author}</span>
                                      <span className="text-[10px] text-muted-foreground">{reply.time}</span>
                                    </div>
                                    <p className="text-sm whitespace-pre-wrap">{reply.content}</p>
                                    {reply.attachmentUrl && (
                                      <AttachmentLink url={reply.attachmentUrl} name={reply.attachmentName} />
                                    )}
                                  </div>
                                ))}
                                {crossGroupReplyingTo === item.id && (
                                  <ReplyComposer
                                    value={crossGroupReplyContent}
                                    onChange={setCrossGroupReplyContent}
                                    placeholder="Write a reply..."
                                    onCancel={() => setCrossGroupReplyingTo(null)}
                                    onSubmit={(payload) => void handleCrossGroupReply(item.id, payload)}
                                  />
                                )}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </main>

      <Dialog
        open={isInterventionOpen}
        onOpenChange={(open) => {
          setIsInterventionOpen(open)
          if (!open) resetInterventionForm()
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Send feedback</DialogTitle>
            <DialogDescription>Send guidance to &quot;{data.name}&quot;. Students will receive a to-do notification.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <Textarea placeholder="Share stage-specific guidance, rubric notes, or next steps..." value={interventionText} onChange={(event) => setInterventionText(event.target.value)} className="min-h-[160px] resize-none" />
            <div className="space-y-3">
              <div className="flex items-center gap-3 flex-wrap">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="gap-1.5"
                  onClick={() => setShowInterventionLinkInput((current) => !current)}
                >
                  <Link2 className="size-4" />
                  {showInterventionLinkInput ? "Hide link" : "Add link"}
                </Button>
                <input
                  ref={interventionFileInputRef}
                  type="file"
                  className="hidden"
                  disabled={uploadingInterventionAttachment}
                  onChange={(event) => void handleUploadInterventionFile(event.target.files?.[0] ?? null)}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="gap-1.5"
                  disabled={uploadingInterventionAttachment}
                  onClick={() => interventionFileInputRef.current?.click()}
                >
                  <Paperclip className="size-4" />
                  {uploadingInterventionAttachment ? "Uploading..." : "Upload attachment"}
                </Button>
              </div>
              {showInterventionLinkInput ? (
                <Input
                  type="url"
                  placeholder="https://..."
                  value={interventionLinkUrl}
                  onChange={(event) => setInterventionLinkUrl(event.target.value)}
                />
              ) : null}
              {interventionAttachment ? (
                <div className="flex items-center gap-2">
                  <Badge variant="secondary" className="max-w-[240px] truncate">
                    <Paperclip className="size-3 mr-1 shrink-0" />
                    {interventionAttachment.name}
                  </Badge>
                  <Button type="button" variant="ghost" size="sm" onClick={() => setInterventionAttachment(null)}>
                    Remove
                  </Button>
                </div>
              ) : null}
            </div>
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={() => setIsInterventionOpen(false)}>Cancel</Button>
            <Button onClick={handleSendIntervention} disabled={!interventionText.trim() || isSending || uploadingInterventionAttachment} className="gap-2 bg-gradient-to-r from-primary to-accent">
              <Send className="size-4" />
              {isSending ? "Sending..." : "Send to students"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
