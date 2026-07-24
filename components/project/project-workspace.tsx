"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import {
  ArrowLeft,
  AtSign,
  Lightbulb,
  ListChecks,
  Loader2,
  Monitor,
  CheckCircle2,
  Circle,
  Clock,
  Crown,
  EyeOff,
  ExternalLink,
  FileEdit,
  Link2,
  MessageCircle,
  Paperclip,
  RefreshCw,
  Rocket,
  Save,
  Send,
  ThumbsUp,
  Users,
} from "lucide-react"
import { toast } from "sonner"
import { AITutorPanel } from "@/components/project/ai-tutor-panel"
import { AttachmentLink } from "@/components/shared/attachment-link"
import { MentionText } from "@/components/shared/mention-text"
import { ReplyComposer } from "@/components/shared/reply-composer"
import {
  GroupOrTeacherBadge,
  MessageAuthorAvatar,
  TeacherBadge,
  crossGroupReplyCardClass,
  crossGroupRowClass,
  discussionCardClass,
  discussionReplyCardClass,
  isTeacherAuthor,
} from "@/components/shared/teacher-message"
import { insertTeacherMention, TEACHER_MENTION_TOKEN } from "@/lib/mention-teacher"
import { cn } from "@/lib/utils"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import {
  chatWithAITutor,
  createProjectDiscussion,
  completeProject,
  createStageWorkComment,
  getProjectWorkspace,
  getStageWorkDetail,
  replyToDiscussion,
  toggleDiscussionLike,
  toggleStageWorkCommentLike,
  toggleStageWorkLike,
  updateStageWork,
  uploadFile,
  type StageWorkDetail,
  type WorkspaceDiscussion,
  type WorkspaceIntervention,
  type WorkspaceStage,
} from "@/lib/api-client"

interface ProjectWorkspaceProps {
  projectId: string
  initialStageId?: string
  onBack: () => void
  onGoToCoCreation?: () => void
}

export function ProjectWorkspace({ projectId, initialStageId, onBack, onGoToCoCreation }: ProjectWorkspaceProps) {
  const [loading, setLoading] = useState(true)
  const [team, setTeam] = useState<{ id: string; name: string; members: Array<{ id: string; name: string; isLeader: boolean }> } | null>(null)
  const [stages, setStages] = useState<WorkspaceStage[]>([])
  const [discussions, setDiscussions] = useState<WorkspaceDiscussion[]>([])
  const [interventions, setInterventions] = useState<WorkspaceIntervention[]>([])
  const [activeStageId, setActiveStageId] = useState("")
  const [draftContent, setDraftContent] = useState("")
  const [conclusionAttachment, setConclusionAttachment] = useState<{ url: string; name: string } | null>(null)
  const [uploadingConclusionAttachment, setUploadingConclusionAttachment] = useState(false)
  const [newDiscussion, setNewDiscussion] = useState("")
  const [aiRoleTarget, setAiRoleTarget] = useState<"pm" | "pj" | "tech" | null>(null)
  const [aiReplying, setAiReplying] = useState(false)
  const discussionInputRef = useRef<HTMLTextAreaElement>(null)
  const [replyingTo, setReplyingTo] = useState<string | null>(null)
  const [replyContent, setReplyContent] = useState("")
  const [attachment, setAttachment] = useState<{ url: string; name: string } | null>(null)
  const [uploading, setUploading] = useState(false)
  const [savingAction, setSavingAction] = useState<string | null>(null)
  const [publishedDetail, setPublishedDetail] = useState<StageWorkDetail | null>(null)
  const [feedbackReplyingTo, setFeedbackReplyingTo] = useState<string | null>(null)
  const [feedbackReplyContent, setFeedbackReplyContent] = useState("")
  const [selfCheckNote, setSelfCheckNote] = useState("")
  const [checkedSelfIds, setCheckedSelfIds] = useState<Set<string>>(() => new Set())
  const [savingSelfCheck, setSavingSelfCheck] = useState(false)
  const [isProjectCompleted, setIsProjectCompleted] = useState(false)
  const [completingProject, setCompletingProject] = useState(false)
  const [draftBaseline, setDraftBaseline] = useState({
    stageId: "",
    draftContent: "",
    attachmentUrl: null as string | null,
    attachmentName: null as string | null,
  })
  const [selfCheckBaseline, setSelfCheckBaseline] = useState({
    stageId: "",
    checkedIds: [] as string[],
    note: "",
  })

  const activeStage = useMemo(
    () => stages.find((stage) => stage.id === activeStageId) ?? stages[0],
    [activeStageId, stages],
  )
  const activeWork = activeStage?.work ?? null
  const activeDiscussions = discussions.filter((item) => item.stageId === activeStage?.id)
  const activeInterventions = interventions.filter((item) => item.stageId === activeStage?.id)
  const canCompleteProject =
    !isProjectCompleted && stages.length > 0 && stages.every((stage) => stage.work?.status === "completed")
  const draftChanged =
    draftBaseline.stageId === activeStage?.id &&
    (draftContent !== draftBaseline.draftContent ||
      (conclusionAttachment?.url ?? null) !== draftBaseline.attachmentUrl ||
      (conclusionAttachment?.name ?? null) !== draftBaseline.attachmentName)
  const checkedSelfIdsKey = [...checkedSelfIds].sort().join("\u0000")
  const selfCheckChanged =
    selfCheckBaseline.stageId === activeStage?.id &&
    (checkedSelfIdsKey !==
      [...selfCheckBaseline.checkedIds].sort().join("\u0000") ||
      selfCheckNote.trim() !== selfCheckBaseline.note)
  const hasStageWorkChanges = draftChanged || selfCheckChanged

  const loadWorkspace = async () => {
    setLoading(true)
    try {
      const data = await getProjectWorkspace(projectId)
      setTeam(data.team)
      setIsProjectCompleted(data.team.isProjectCompleted)
      setStages(data.stages)
      setDiscussions(data.discussions)
      setInterventions(data.interventions)
      setActiveStageId((current) => {
        if (current && data.stages.some((stage) => stage.id === current)) return current
        if (initialStageId && data.stages.some((stage) => stage.id === initialStageId)) return initialStageId
        return data.stages[0]?.id || ""
      })
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't load workspace")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    setActiveStageId(initialStageId ?? "")
    void loadWorkspace()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, initialStageId])

  useEffect(() => {
    const nextDraftContent = activeWork?.draftContent ?? ""
    const nextAttachmentUrl = activeWork?.attachmentUrl ?? null
    const nextAttachmentName = activeWork?.attachmentName ?? null
    setDraftContent(nextDraftContent)
    setConclusionAttachment(
      nextAttachmentUrl
        ? { url: nextAttachmentUrl, name: nextAttachmentName || "Attachment" }
        : null,
    )
    setDraftBaseline({
      stageId: activeStage?.id ?? "",
      draftContent: nextDraftContent,
      attachmentUrl: nextAttachmentUrl,
      attachmentName: nextAttachmentName,
    })
  }, [
    activeStage?.id,
    activeWork?.id,
    activeWork?.updatedAt,
    activeWork?.draftContent,
    activeWork?.attachmentUrl,
    activeWork?.attachmentName,
  ])

  useEffect(() => {
    const sc = activeWork?.selfCheck
    const nextNote = (sc?.note ?? "").trim()
    const nextCheckedIds = [...new Set(sc?.checkedIds ?? [])].sort()
    setSelfCheckNote(nextNote)
    setCheckedSelfIds(new Set(nextCheckedIds))
    setSelfCheckBaseline({
      stageId: activeStage?.id ?? "",
      checkedIds: nextCheckedIds,
      note: nextNote,
    })
  }, [activeWork?.id, activeWork?.updatedAt, activeStage?.id])

  const loadPublishedDetail = async () => {
    if (!activeWork?.isPublished) {
      setPublishedDetail(null)
      return
    }
    try {
      const data = await getStageWorkDetail(activeWork.id)
      setPublishedDetail(data.item)
    } catch {
      setPublishedDetail(null)
    }
  }

  useEffect(() => {
    void loadPublishedDetail()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeWork?.id, activeWork?.isPublished])

  const mergeActiveWork = (work: NonNullable<WorkspaceStage["work"]>) => {
    setStages((current) =>
      current.map((stage) => (stage.id === activeStage?.id ? { ...stage, work } : stage)),
    )
  }

  const selfCheckPayload = () => ({
    checkedIds: [...checkedSelfIds],
    note: selfCheckNote,
  })

  const handleSaveSelfCheckOnly = async () => {
    if (!activeStage || activeStage.selfCheckItems.length === 0 || !selfCheckChanged) return
    setSavingSelfCheck(true)
    try {
      const data = await updateStageWork(projectId, activeStage.id, {
        action: "save",
        draftContent,
        selfCheck: selfCheckPayload(),
      })
      mergeActiveWork(data.work)
      toast.success("Saved")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't save")
    } finally {
      setSavingSelfCheck(false)
    }
  }

  const handleUploadConclusionAttachment = async (file: File | null) => {
    if (!file) return
    setUploadingConclusionAttachment(true)
    try {
      const data = await uploadFile(file)
      setConclusionAttachment({ url: data.upload.url, name: data.upload.originalName })
      toast.success("Uploaded")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't upload")
    } finally {
      setUploadingConclusionAttachment(false)
    }
  }

  const handleCompleteProject = async () => {
    if (!canCompleteProject || isProjectCompleted) return
    setCompletingProject(true)
    try {
      await completeProject(projectId)
      setIsProjectCompleted(true)
      toast.success("Project completed")
      await loadWorkspace()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't complete project")
    } finally {
      setCompletingProject(false)
    }
  }

  const handleStageAction = async (action: "save" | "publish" | "unpublish" | "complete") => {
    if (!activeStage) return
    if (action === "save" && !hasStageWorkChanges) return
    setSavingAction(action)
    try {
      const payload: Parameters<typeof updateStageWork>[2] = {
        action,
        draftContent,
        attachmentUrl: conclusionAttachment?.url ?? null,
        attachmentName: conclusionAttachment?.name ?? null,
      }
      if (action === "save") {
        payload.recordDraftSave = true
      }
      if (activeStage.selfCheckItems.length > 0) {
        payload.selfCheck = selfCheckPayload()
      }
      const data = await updateStageWork(projectId, activeStage.id, payload)
      mergeActiveWork(data.work)
      toast.success(
        action === "save"
          ? "Saved"
          : action === "publish"
            ? "Published to showcase"
            : action === "unpublish"
              ? "Unpublished"
              : "Stage completed",
      )
      await loadPublishedDetail()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't complete")
    } finally {
      setSavingAction(null)
    }
  }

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

  const handleSubmitDiscussion = async () => {
    if (!activeStage || !team || !newDiscussion.trim()) return
    try {
      const post = await createProjectDiscussion(projectId, {
        groupId: team.id,
        stageId: activeStage.id,
        content: newDiscussion,
        attachmentUrl: attachment?.url,
        attachmentName: attachment?.name,
      })
      setNewDiscussion("")
      setAttachment(null)
      const role = aiRoleTarget
      setAiRoleTarget(null)

      // If @AI role selected, trigger AI reply
      if (role) {
        setAiReplying(true)
        try {
          const result = await chatWithAITutor(projectId, {
            stageId: activeStage.id,
            role,
            messages: [{ role: "user", content: newDiscussion }],
          })
          await replyToDiscussion(post.post.id, {
            content: result.reply.content,
            asAiRole: role,
          })
        } catch {
          toast.error("AI tutor failed to respond")
        } finally {
          setAiReplying(false)
        }
      }

      await loadWorkspace()
      if (!role) toast.success("Posted")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't post")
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
      await loadWorkspace()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't reply")
    }
  }

  const handleToggleDiscussionLike = async (postId: string) => {
    try {
      await toggleDiscussionLike(postId)
      await loadWorkspace()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't like")
    }
  }

  const handleToggleWorkLike = async () => {
    if (!activeWork?.isPublished) return
    try {
      await toggleStageWorkLike(activeWork.id)
      await loadWorkspace()
      await loadPublishedDetail()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't like")
    }
  }

  const canReplyToCrossGroupComment = (
    comment: { authorRole: "STUDENT" | "TEACHER"; groupId: string | null },
    workGroupId: string,
  ) =>
    comment.authorRole === "TEACHER" ||
    (comment.groupId !== null && comment.groupId !== workGroupId)

  const handleFeedbackReply = async (
    commentId: string,
    payload: { content: string; attachmentUrl?: string; attachmentName?: string },
  ) => {
    if (!activeWork || !payload.content.trim()) return
    try {
      await createStageWorkComment(activeWork.id, { ...payload, parentId: commentId })
      setFeedbackReplyingTo(null)
      setFeedbackReplyContent("")
      await loadPublishedDetail()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't reply")
    }
  }

  const handleToggleFeedbackLike = async (commentId: string) => {
    try {
      await toggleStageWorkCommentLike(commentId)
      await loadPublishedDetail()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't like")
    }
  }

  const statusBadge = (status: NonNullable<WorkspaceStage["work"]>["status"]) => {
    if (status === "completed") {
      return <Badge className="gap-1 bg-primary/10 text-primary hover:bg-primary/10"><CheckCircle2 className="size-3" />Completed</Badge>
    }
    if (status === "in_progress") {
      return <Badge className="gap-1 bg-accent/20 text-accent hover:bg-accent/20"><Clock className="size-3" />In progress</Badge>
    }
    return <Badge variant="secondary" className="gap-1"><Circle className="size-3" />Not started</Badge>
  }

  if (loading) {
    return <div className="min-h-screen bg-background flex items-center justify-center text-muted-foreground">Loading workspace...</div>
  }

  if (!activeStage || !team) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center gap-4">
        <p className="text-muted-foreground">No stages available. Join a team first.</p>
        <Button variant="outline" onClick={onBack}>Back to dashboard</Button>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-background flex">
      <aside className="w-72 shrink-0 border-r border-border bg-card flex flex-col">
        <div className="p-4 border-b border-border">
          <div className="flex items-center gap-2 mb-3">
            <h3 className="font-semibold text-foreground">{team.name}</h3>
            <Crown className="size-4 text-[oklch(0.75_0.18_85)]" />
          </div>
          <div className="flex items-center gap-1">
            {team.members.map((member) => (
              <Avatar key={member.id} className="size-8 border-2 border-card -ml-1 first:ml-0" title={member.isLeader ? `${member.name} (Team lead)` : member.name}>
                <AvatarFallback className="text-xs bg-secondary text-secondary-foreground">
                  {member.name.slice(0, 1)}
                </AvatarFallback>
              </Avatar>
            ))}
          </div>
        </div>

        <div className="flex-1 p-4 space-y-2 overflow-y-auto">
          <h4 className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-3">Project stages</h4>
          {stages.map((stage) => (
            <button
              key={stage.id}
              onClick={() => setActiveStageId(stage.id)}
              className={`w-full text-left p-3 rounded-lg border transition-all ${
                activeStageId === stage.id ? "border-primary bg-primary/5 shadow-sm" : "border-transparent hover:bg-secondary"
              }`}
            >
              <div className="font-medium mb-2 text-foreground">{stage.name}</div>
              <div className="flex items-center gap-2 flex-wrap">
                {statusBadge(stage.work?.status ?? "not_started")}
                <span className="text-xs text-muted-foreground flex items-center gap-0.5">
                  <ThumbsUp className="size-3" />
                  {stage.work?.likes ?? 0}
                </span>
                <span className="text-xs text-muted-foreground flex items-center gap-0.5">
                  <MessageCircle className="size-3" />
                  {stage.work?.comments ?? 0}
                </span>
              </div>
            </button>
          ))}
        </div>

        <div className="p-4 border-t border-border">
          <Button variant="ghost" onClick={onBack} className="w-full justify-start text-muted-foreground gap-2">
            <ArrowLeft className="size-4" />
            Back to dashboard
          </Button>
        </div>
      </aside>

      <main className="flex-1 min-h-screen overflow-y-auto">
        <header className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/80 px-6 py-4">
          <div className="mb-3">
            <Button variant="ghost" size="sm" onClick={onBack} className="gap-2 text-muted-foreground hover:text-foreground -ml-2">
              <ArrowLeft className="size-4" />
              Back to dashboard
            </Button>
          </div>
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <h1 className="text-xl font-bold text-foreground">{activeStage.name}</h1>
              <p className="text-sm text-muted-foreground mt-1">{activeStage.description || "Complete this stage and submit your team deliverable."}</p>
            </div>
            <Button
              disabled={!canCompleteProject || isProjectCompleted || completingProject}
              onClick={() => void handleCompleteProject()}
              className="gap-2 shrink-0"
            >
              <CheckCircle2 className="size-4" />
              {completingProject ? "Submitting..." : isProjectCompleted ? "Project completed" : "Complete project"}
            </Button>
          </div>
          <div className="mt-4 rounded-lg bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 p-3">
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              {activeStage.guideText || "No stage guide yet. Use the project goals to plan your deliverable."}
            </p>
            {activeStage.exampleAssetUrl?.trim() ? (
              <StageTeacherExample url={activeStage.exampleAssetUrl.trim()} />
            ) : null}
          </div>
        </header>

        <div className="p-6 space-y-6">
          {activeStage.aiTutorEnabled ? (
            <AITutorPanel
              projectId={projectId}
              stageId={activeStage.id}
              stageName={activeStage.name}
            />
          ) : null}

          {activeStage.selfCheckItems.length > 0 ? (
            <Card>
              <CardHeader className="pb-3 border-b border-border/50">
                <CardTitle className="text-base flex items-center gap-2">
                  <ListChecks className="size-4 text-primary" />
                  Stage checklist
                  <Badge variant="secondary" className="text-xs font-normal">
                    {checkedSelfIds.size}/{activeStage.selfCheckItems.length} checked
                  </Badge>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <ul className="space-y-3">
                  {activeStage.selfCheckItems.map((item) => (
                    <li key={item.id} className="flex items-start gap-3">
                      <Checkbox
                        id={`sc-${item.id}`}
                        className="mt-1"
                        checked={checkedSelfIds.has(item.id)}
                        onCheckedChange={(v) => {
                          setCheckedSelfIds((prev) => {
                            const next = new Set(prev)
                            if (v === true) next.add(item.id)
                            else next.delete(item.id)
                            return next
                          })
                        }}
                      />
                      <label htmlFor={`sc-${item.id}`} className="text-sm leading-snug cursor-pointer select-none">
                        {item.label}
                      </label>
                    </li>
                  ))}
                </ul>
                <div className="space-y-2">
                  <span className="text-xs text-muted-foreground">Notes (optional)</span>
                  <Textarea
                    value={selfCheckNote}
                    onChange={(e) => setSelfCheckNote(e.target.value)}
                    placeholder="Notes on progress, blockers, or next steps…"
                    className="min-h-[72px] text-sm resize-none"
                    maxLength={2000}
                  />
                </div>
                <div className="flex justify-end">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="gap-1.5"
                    disabled={savingSelfCheck || !selfCheckChanged}
                    onClick={() => void handleSaveSelfCheckOnly()}
                  >
                    {savingSelfCheck ? "Saving…" : "Save checklist"}
                  </Button>
                </div>
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardHeader className="pb-3 border-b border-border/50">
              <CardTitle className="text-base flex items-center gap-2">
                <MessageCircle className="size-4 text-primary" />
                Team discussion
                <Badge variant="secondary" className="ml-1">{activeDiscussions.length} posts</Badge>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <div className="space-y-5 p-6 max-h-[520px] overflow-y-auto">
                {activeDiscussions.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-8">No posts yet. Start the team discussion.</p>
                ) : (
                  activeDiscussions.map((discussion) => (
                    <div key={discussion.id} className="flex gap-3">
                      <MessageAuthorAvatar author={discussion.author} authorRole={discussion.authorRole} />
                      <div className="flex-1">
                        <div className={cn("rounded-lg border p-4", discussionCardClass(isTeacherAuthor(discussion.authorRole)))}>
                          <div className="flex items-center justify-between gap-3 mb-2">
                            <div className="flex items-center gap-2 flex-wrap">
                              {isTeacherAuthor(discussion.authorRole) && <TeacherBadge size="sm" />}
                              <span className="text-sm font-medium">{discussion.author}</span>
                              <span className="text-xs text-muted-foreground">{discussion.time}</span>
                            </div>
                          </div>
                          <MentionText content={discussion.content} className="text-sm leading-relaxed" />
                          {discussion.attachmentUrl && (
                            <a href={discussion.attachmentUrl} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-2 text-sm text-primary hover:underline">
                              <Paperclip className="size-4" />
                              {discussion.attachmentName || "Open attachment"}
                            </a>
                          )}
                          <div className="flex items-center gap-3 mt-3">
                            <Button variant="ghost" size="sm" className="h-7 px-2 gap-1" onClick={() => handleToggleDiscussionLike(discussion.id)}>
                              <ThumbsUp className={`size-3.5 ${discussion.isLiked ? "fill-current" : ""}`} />
                              {discussion.likes}
                            </Button>
                            <Button variant="ghost" size="sm" className="h-7 px-2 gap-1" onClick={() => setReplyingTo(discussion.id)}>
                              Reply {discussion.replies.length ? `(${discussion.replies.length})` : ""}
                            </Button>
                          </div>
                        </div>

                        {(discussion.replies.length > 0 || replyingTo === discussion.id) && (
                          <div className="ml-4 mt-2 space-y-2 border-l pl-4">
                            {discussion.replies.map((reply) => {
                              const aiRoleColor = reply.aiRole === "pm" ? "border-amber-300 bg-amber-50/50" :
                                reply.aiRole === "pj" ? "border-blue-300 bg-blue-50/50" :
                                reply.aiRole === "tech" ? "border-emerald-300 bg-emerald-50/50" : null
                              const aiRoleLabel = reply.aiRole === "pm" ? "AI · PM" :
                                reply.aiRole === "pj" ? "AI · PjM" :
                                reply.aiRole === "tech" ? "AI · Tech" : null
                              return (
                              <div key={reply.id} className={cn("rounded-lg border p-3",
                                aiRoleColor || discussionReplyCardClass(isTeacherAuthor(reply.authorRole))
                              )}>
                                <div className="flex items-center gap-2 mb-1 flex-wrap">
                                  {aiRoleLabel ? (
                                    <Badge className={cn("text-[10px] h-4 px-1 gap-0.5 border-0",
                                      reply.aiRole === "pm" ? "bg-amber-500 text-white" :
                                      reply.aiRole === "pj" ? "bg-blue-500 text-white" :
                                      "bg-emerald-500 text-white"
                                    )}>{aiRoleLabel}</Badge>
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
                            {replyingTo === discussion.id && (
                              <ReplyComposer
                                value={replyContent}
                                onChange={setReplyContent}
                                placeholder="Write a reply — use @Instructor to notify the instructor"
                                showMentionTeacher
                                onCancel={() => setReplyingTo(null)}
                                onSubmit={(payload) => handleReply(discussion.id, payload)}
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
                  ref={discussionInputRef}
                  value={newDiscussion}
                  onChange={(event) => setNewDiscussion(event.target.value)}
                  placeholder="Share ideas or stage progress… Use @Instructor to notify the instructor"
                  className="min-h-[96px] mb-3 bg-card"
                />
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <Input type="file" className="max-w-[140px] h-8 text-xs" disabled={uploading} onChange={(event) => void handleUpload(event.target.files?.[0] ?? null)} />
                    {attachment && <Badge variant="secondary" className="text-xs">{attachment.name}</Badge>}
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="gap-1 h-7 px-2 text-xs"
                      onClick={() => {
                        const el = discussionInputRef.current
                        const { next, cursor } = insertTeacherMention(
                          newDiscussion,
                          el?.selectionStart ?? undefined,
                          el?.selectionEnd ?? undefined,
                        )
                        setNewDiscussion(next)
                        requestAnimationFrame(() => {
                          el?.focus()
                          el?.setSelectionRange(cursor, cursor)
                        })
                      }}
                      title={`Insert ${TEACHER_MENTION_TOKEN} — notifies the instructor`}
                    >
                      <AtSign className="size-3" />
                      Instructor
                    </Button>
                    {/* @PM */}
                    <Button
                      type="button"
                      variant={aiRoleTarget === "pm" ? "default" : "outline"}
                      size="sm"
                      className={aiRoleTarget === "pm" ? "gap-1 h-7 px-2 text-xs bg-amber-500 hover:bg-amber-600" : "gap-1 h-7 px-2 text-xs border-amber-200 text-amber-600 hover:bg-amber-50"}
                      onClick={() => setAiRoleTarget((prev) => prev === "pm" ? null : "pm")}
                      title="Ask Product Manager AI"
                    >
                      <Lightbulb className="size-3" />
                      PM
                    </Button>
                    {/* @PjM */}
                    <Button
                      type="button"
                      variant={aiRoleTarget === "pj" ? "default" : "outline"}
                      size="sm"
                      className={aiRoleTarget === "pj" ? "gap-1 h-7 px-2 text-xs bg-blue-500 hover:bg-blue-600" : "gap-1 h-7 px-2 text-xs border-blue-200 text-blue-600 hover:bg-blue-50"}
                      onClick={() => setAiRoleTarget((prev) => prev === "pj" ? null : "pj")}
                      title="Ask Project Manager AI"
                    >
                      <ListChecks className="size-3" />
                      PjM
                    </Button>
                    {/* @Tech */}
                    <Button
                      type="button"
                      variant={aiRoleTarget === "tech" ? "default" : "outline"}
                      size="sm"
                      className={aiRoleTarget === "tech" ? "gap-1 h-7 px-2 text-xs bg-emerald-500 hover:bg-emerald-600" : "gap-1 h-7 px-2 text-xs border-emerald-200 text-emerald-600 hover:bg-emerald-50"}
                      onClick={() => setAiRoleTarget((prev) => prev === "tech" ? null : "tech")}
                      title="Ask Tech Mentor AI"
                    >
                      <Monitor className="size-3" />
                      Tech
                    </Button>
                  </div>
                  <Button disabled={!newDiscussion.trim() || aiReplying} onClick={handleSubmitDiscussion} className="gap-2">
                    {aiReplying ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
                    {aiReplying ? "AI thinking..." : aiRoleTarget ? `Ask ${aiRoleTarget.toUpperCase()}` : "Post"}
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3 border-b border-border/50">
              <CardTitle className="text-base flex items-center gap-2">
                <MessageCircle className="size-4 text-primary" />
                Instructor feedback
                <Badge variant="secondary" className="ml-1">{activeInterventions.length}</Badge>
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-4 space-y-3">
              {activeInterventions.length === 0 ? (
                <p className="text-sm text-muted-foreground py-6 text-center">No instructor feedback for this stage yet.</p>
              ) : (
                activeInterventions.map((item) => (
                  <div key={item.id} className="rounded-lg border bg-amber-50/50 border-amber-200/50 p-4">
                    <div className="flex items-center gap-2 mb-2 flex-wrap">
                      <TeacherBadge size="sm" />
                      <span className="text-sm font-medium">{item.teacher}</span>
                      <span className="text-xs text-muted-foreground">{item.time}</span>
                    </div>
                    <p className="text-sm whitespace-pre-wrap leading-relaxed">{item.content}</p>
                    {item.attachmentUrl && (
                      <AttachmentLink url={item.attachmentUrl} name={item.attachmentName} className="mt-2" />
                    )}
                    {item.linkUrl && (
                      <a
                        href={item.linkUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-2 inline-flex items-center gap-2 text-sm text-primary hover:underline"
                      >
                        <Link2 className="size-4" />
                        Open link
                      </a>
                    )}
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-4">
                <CardTitle className="text-base flex items-center gap-2">
                  <FileEdit className="size-4 text-primary" />
                  Stage deliverable
                </CardTitle>
                {activeWork?.isPublished ? (
                  <Badge className="bg-green-100 text-green-700 hover:bg-green-100">Published to showcase</Badge>
                ) : (
                  <Badge variant="secondary">Draft — team only</Badge>
                )}
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <Textarea
                value={draftContent}
                onChange={(event) => setDraftContent(event.target.value)}
                placeholder="Write your stage deliverable. Save to keep a draft; publish to add it to the project showcase."
                className="min-h-56"
              />
              <div className="flex items-center gap-2 flex-wrap">
                <Input
                  type="file"
                  className="max-w-xs"
                  disabled={uploadingConclusionAttachment || savingAction !== null}
                  onChange={(event) => void handleUploadConclusionAttachment(event.target.files?.[0] ?? null)}
                />
                {conclusionAttachment && (
                  <Badge variant="secondary" className="gap-1 max-w-[220px]">
                    <span className="truncate">{conclusionAttachment.name}</span>
                    <button
                      type="button"
                      className="ml-1 text-muted-foreground hover:text-foreground"
                      disabled={savingAction !== null}
                      onClick={() => setConclusionAttachment(null)}
                      aria-label="Remove attachment"
                    >
                      ×
                    </button>
                  </Badge>
                )}
                {uploadingConclusionAttachment && <span className="text-xs text-muted-foreground">Uploading...</span>}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    className="gap-2"
                    disabled={savingAction !== null || uploadingConclusionAttachment || !hasStageWorkChanges}
                    onClick={() => handleStageAction("save")}
                  >
                    <Save className="size-4" />
                    {savingAction === "save" ? "Saving..." : "Save draft"}
                    <span className="text-xs text-muted-foreground">Last: {activeWork?.lastSavedText || "None"}</span>
                  </Button>
                  {activeWork?.isPublished ? (
                    <>
                      <Button
                        className="gap-2"
                        disabled={savingAction !== null || uploadingConclusionAttachment}
                        onClick={() => handleStageAction("publish")}
                      >
                        <RefreshCw className="size-4" />
                        Update published
                      </Button>
                      <Button variant="outline" className="gap-2 text-destructive" disabled={savingAction !== null} onClick={() => handleStageAction("unpublish")}>
                        <EyeOff className="size-4" />
                        Unpublish
                      </Button>
                    </>
                  ) : (
                    <Button
                      className="gap-2"
                      disabled={savingAction !== null || uploadingConclusionAttachment || !draftContent.trim()}
                      onClick={() => handleStageAction("publish")}
                    >
                      <Rocket className="size-4" />
                      Publish to showcase
                    </Button>
                  )}
                  <Button
                    variant="secondary"
                    className="gap-2"
                    disabled={
                      savingAction !== null ||
                      uploadingConclusionAttachment ||
                      !draftContent.trim() ||
                      activeWork?.status === "completed"
                    }
                    onClick={() => handleStageAction("complete")}
                  >
                    <CheckCircle2 className="size-4" />
                    Mark stage complete
                  </Button>
                </div>
                <Button variant={activeWork?.isLiked ? "default" : "outline"} disabled={!activeWork?.isPublished} onClick={handleToggleWorkLike} className="gap-2">
                  <ThumbsUp className={`size-4 ${activeWork?.isLiked ? "fill-current" : ""}`} />
                  {activeWork?.likes ?? 0}
                </Button>
              </div>
            </CardContent>
          </Card>

          <div className="flex items-center gap-3">
            <Button variant="outline" className="gap-2" onClick={onGoToCoCreation}>
              <Users className="size-4" />
              Go to project showcase
            </Button>
          </div>

          <Card>
            <CardHeader className="pb-3 border-b border-border/50">
              <CardTitle className="text-base flex items-center gap-2">
                <MessageCircle className="size-4 text-primary" />
                Peer review
                <Badge variant="secondary" className="ml-1">{publishedDetail?.interactions.length ?? 0} comments</Badge>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {!activeWork?.isPublished ? (
                <p className="text-sm text-muted-foreground text-center py-10">Publish your deliverable to receive peer comments here.</p>
              ) : !publishedDetail || publishedDetail.interactions.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-10">No peer comments yet.</p>
              ) : (
                <div className="divide-y">
                  {publishedDetail.interactions.map((comment) => (
                    <div key={comment.id} className={cn("p-4", crossGroupRowClass(isTeacherAuthor(comment.authorRole)))}>
                      <div className="flex items-center gap-2 mb-2 flex-wrap">
                        <GroupOrTeacherBadge authorRole={comment.authorRole} groupName={comment.groupName} size="sm" />
                        <span className="text-sm font-medium">{comment.author}</span>
                        <span className="text-xs text-muted-foreground">{comment.time}</span>
                      </div>
                      <p className="text-sm leading-relaxed">{comment.content}</p>
                      {comment.attachmentUrl && (
                        <AttachmentLink url={comment.attachmentUrl} name={comment.attachmentName} />
                      )}
                      <div className="flex gap-2 mt-3">
                        <Button variant="ghost" size="sm" className="h-7 px-2 gap-1" onClick={() => handleToggleFeedbackLike(comment.id)}>
                          <ThumbsUp className={`size-3.5 ${comment.isLiked ? "fill-current" : ""}`} />
                          {comment.likes}
                        </Button>
                        {canReplyToCrossGroupComment(comment, team.id) && (
                          <Button variant="ghost" size="sm" className="h-7 px-2" onClick={() => setFeedbackReplyingTo(comment.id)}>Reply</Button>
                        )}
                      </div>
                      {(comment.replies.length > 0 || feedbackReplyingTo === comment.id) && (
                        <div className="ml-4 mt-3 border-l pl-4 space-y-2">
                          {comment.replies.map((reply) => (
                            <div key={reply.id} className={cn("rounded-lg border p-3", crossGroupReplyCardClass(isTeacherAuthor(reply.authorRole)))}>
                              <div className="flex items-center gap-2 mb-1 flex-wrap">
                                <GroupOrTeacherBadge authorRole={reply.authorRole} groupName={reply.groupName} size="sm" />
                                <span className="text-xs font-medium">{reply.author}</span>
                                <span className="text-[10px] text-muted-foreground">{reply.time}</span>
                              </div>
                              <p className="text-sm">{reply.content}</p>
                              {reply.attachmentUrl && (
                                <AttachmentLink url={reply.attachmentUrl} name={reply.attachmentName} />
                              )}
                            </div>
                          ))}
                          {feedbackReplyingTo === comment.id && (
                            <ReplyComposer
                              value={feedbackReplyContent}
                              onChange={setFeedbackReplyContent}
                              placeholder="Write a reply…"
                              onCancel={() => setFeedbackReplyingTo(null)}
                              onSubmit={(payload) => handleFeedbackReply(comment.id, payload)}
                            />
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  )
}

function isImageAssetUrl(url: string) {
  return /\.(png|jpe?g|gif|webp|svg)(\?.*)?$/i.test(url)
}

function StageTeacherExample({ url }: { url: string }) {
  const fileName = decodeURIComponent(url.split("/").pop() || "Instructor example")

  return (
    <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-700">
      <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">Instructor example</p>
      {isImageAssetUrl(url) ? (
        <a href={url} target="_blank" rel="noopener noreferrer" className="inline-block">
          <img
            src={url}
            alt="Instructor example"
            className="max-h-56 w-auto max-w-full rounded-md border border-slate-200 dark:border-slate-700 object-contain"
          />
        </a>
      ) : (
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-primary hover:bg-slate-100 dark:hover:bg-slate-900 transition-colors"
        >
          <Paperclip className="size-4 shrink-0" />
          <span className="truncate max-w-[280px]">{fileName}</span>
          <ExternalLink className="size-3.5 shrink-0 opacity-70" />
        </a>
      )}
    </div>
  )
}
