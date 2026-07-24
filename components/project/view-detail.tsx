"use client"

import { useEffect, useState } from "react"
import { ArrowLeft, BarChart3, Bot, GraduationCap, LayoutDashboard, Loader2, MessageCircle, Reply, Send, Sparkles, ThumbsUp } from "lucide-react"
import { toast } from "sonner"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import {
  compareStageWorkWithAI,
  createStageWorkComment,
  getStageWorkDetail,
  toggleStageWorkCommentLike,
  toggleStageWorkLike,
  uploadFile,
  type AICompareResult,
  type StageWorkDetail,
} from "@/lib/api-client"
import { AttachmentLink } from "@/components/shared/attachment-link"
import { ReplyComposer } from "@/components/shared/reply-composer"
import {
  GroupOrTeacherBadge,
  MessageAuthorAvatar,
  crossGroupCommentShellClass,
  crossGroupReplyCardClass,
  isTeacherAuthor,
} from "@/components/shared/teacher-message"
import { cn } from "@/lib/utils"
import { AiCornerDecorations } from "@/components/shared/ai-decorations"

interface ViewDetailProps {
  cardId: string
  onBack: () => void
  onGoToWorkspace?: () => void
  isTeacher?: boolean
}

export function ViewDetail({ cardId, onBack, onGoToWorkspace, isTeacher = false }: ViewDetailProps) {
  const [loading, setLoading] = useState(true)
  const [data, setData] = useState<StageWorkDetail | null>(null)
  const [commentText, setCommentText] = useState("")
  const [commentAttachment, setCommentAttachment] = useState<{ url: string; name: string } | null>(null)
  const [uploadingCommentAttachment, setUploadingCommentAttachment] = useState(false)
  const [postingComment, setPostingComment] = useState(false)
  const [replyingTo, setReplyingTo] = useState<string | null>(null)
  const [replyContent, setReplyContent] = useState("")
  const [showCommentInput, setShowCommentInput] = useState(false)
  const [aiCompare, setAiCompare] = useState<AICompareResult | null>(null)
  const [aiCompareLoading, setAiCompareLoading] = useState(false)

  const loadDetail = async () => {
    setLoading(true)
    try {
      const response = await getStageWorkDetail(cardId)
      setData(response.item)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't load deliverable")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadDetail()
    setShowCommentInput(false)
    setCommentText("")
    setCommentAttachment(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cardId])

  const resetCommentComposer = () => {
    setCommentText("")
    setCommentAttachment(null)
    setShowCommentInput(false)
  }

  const handleUploadCommentAttachment = async (file: File | null) => {
    if (!file) return
    setUploadingCommentAttachment(true)
    try {
      const res = await uploadFile(file)
      setCommentAttachment({ url: res.upload.url, name: res.upload.originalName })
      toast.success("Uploaded")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't upload")
    } finally {
      setUploadingCommentAttachment(false)
    }
  }

  const handleLike = async () => {
    if (!data) return
    try {
      const result = await toggleStageWorkLike(data.id)
      setData({ ...data, likes: result.likes, isLiked: result.liked })
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't like")
    }
  }

  const handleCommentLike = async (commentId: string) => {
    try {
      await toggleStageWorkCommentLike(commentId)
      await loadDetail()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't like")
    }
  }

  const canReplyToCrossGroupComment = (
    comment: { authorRole: "STUDENT" | "TEACHER"; groupId: string | null },
    workGroupId: string,
    isOwnWork: boolean,
  ) => {
    if (!isOwnWork) return true
    return (
      comment.authorRole === "TEACHER" ||
      (comment.groupId !== null && comment.groupId !== workGroupId)
    )
  }

  const handleSubmitComment = async () => {
    if (!data || !commentText.trim() || postingComment || uploadingCommentAttachment) return
    setPostingComment(true)
    try {
      await createStageWorkComment(data.id, {
        content: commentText,
        attachmentUrl: commentAttachment?.url,
        attachmentName: commentAttachment?.name,
      })
      resetCommentComposer()
      await loadDetail()
      toast.success(isTeacher ? "Feedback sent" : "Comment posted")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't post")
    } finally {
      setPostingComment(false)
    }
  }

  const handleSubmitReply = async (
    commentId: string,
    payload: { content: string; attachmentUrl?: string; attachmentName?: string },
  ) => {
    if (!data || !payload.content.trim()) return
    try {
      await createStageWorkComment(data.id, { ...payload, parentId: commentId })
      setReplyingTo(null)
      setReplyContent("")
      await loadDetail()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't reply")
    }
  }

  if (loading) {
    return <div className="min-h-screen bg-background flex items-center justify-center text-muted-foreground">Loading deliverable...</div>
  }

  if (!data) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center gap-4">
        <p className="text-muted-foreground">Deliverable not found or you do not have access.</p>
        <Button variant="outline" onClick={onBack}>Back to project showcase</Button>
      </div>
    )
  }

  const backLabel = isTeacher ? "Back to analytics" : "Back to project showcase"

  return (
    <div className="min-h-screen bg-background pb-20">
      <header className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/80">
        <div className="mx-auto flex h-14 max-w-7xl items-center px-4 sm:px-6 lg:px-8">
          <Button variant="ghost" size="sm" onClick={onBack} className="gap-2 text-muted-foreground hover:text-foreground -ml-2">
            <ArrowLeft className="size-4" />
            {backLabel}
          </Button>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <div className="flex gap-6">
          <div className="flex-[6]">
            <div className="flex items-center gap-4 mb-6">
              <Avatar className="size-12 border-2 border-primary/20">
                <AvatarFallback className="bg-primary/10 text-primary font-semibold">
                  {data.teamName.slice(0, 2)}
                </AvatarFallback>
              </Avatar>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="font-semibold text-foreground">{data.teamName}</h2>
                  {data.isMine && <Badge variant="secondary">Your team</Badge>}
                </div>
                <h1 className="text-xl font-bold text-foreground">{data.title}</h1>
                <p className="text-xs text-muted-foreground mt-1">{data.time}</p>
              </div>
            </div>

            <Card className="border border-border shadow-sm">
              <CardContent className="pt-6 space-y-4">
                <div className="prose prose-sm max-w-none text-foreground whitespace-pre-wrap leading-relaxed">
                  {data.content}
                </div>
                {data.attachmentUrl && (
                  <AttachmentLink url={data.attachmentUrl} name={data.attachmentName} />
                )}
              </CardContent>
            </Card>

            <div className="flex items-center gap-4 mt-4 px-1">
              <Button
                variant={data.isLiked ? "default" : "outline"}
                size="sm"
                onClick={handleLike}
                className="gap-2"
              >
                <ThumbsUp className={`size-4 ${data.isLiked ? "fill-current" : ""}`} />
                Endorse
                <Badge variant={data.isLiked ? "secondary" : "outline"} className="ml-1 px-1.5">
                  {data.likes}
                </Badge>
              </Button>
            </div>

            <Card id="discussion-section" className="border border-border shadow-sm mt-6">
              <CardHeader className="pb-3 border-b border-border/50">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <MessageCircle className="size-5 text-primary" />
                    <h3 className="text-lg font-semibold text-foreground">Peer review</h3>
                    <Badge variant="secondary" className="ml-1">{data.comments} comments</Badge>
                  </div>
                  {!data.isMine && !isTeacher && (
                    <Button size="sm" onClick={() => setShowCommentInput((value) => !value)} className="gap-1.5">
                      <MessageCircle className="size-4" />
                      Leave comment
                    </Button>
                  )}
                  {isTeacher && (
                    <Button size="sm" onClick={() => setShowCommentInput((value) => !value)} className="gap-1.5">
                      <MessageCircle className="size-4" />
                      Send feedback
                    </Button>
                  )}
                </div>
              </CardHeader>
              <CardContent className="pt-4 space-y-6">
                {(isTeacher || !data.isMine) && showCommentInput && (
                  <div className={`p-4 rounded-lg border ${isTeacher ? "bg-amber-50/50 border-amber-200/50" : "bg-muted/30 border-border"}`}>
                    <div className="flex items-center gap-2 mb-3">
                      {isTeacher ? (
                        <Badge className="text-xs h-5 px-2 gap-1 bg-amber-500 hover:bg-amber-500 text-white border-0">
                          <GraduationCap className="size-3" />
                          Instructor
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="text-xs h-5 px-1.5 bg-primary/10 text-primary border-primary/30">
                          My team
                        </Badge>
                      )}
                      <span className="text-sm font-medium text-foreground">{isTeacher ? "Send instructor feedback" : "Leave a peer comment"}</span>
                    </div>
                    <Textarea
                      placeholder={isTeacher ? "Write feedback for this team…" : "Comment on this deliverable…"}
                      value={commentText}
                      onChange={(event) => setCommentText(event.target.value)}
                      className="min-h-[100px] resize-none mb-3 bg-background"
                    />
                    <div className="flex items-center justify-between gap-3 flex-wrap">
                      <div className="flex items-center gap-2 min-w-0">
                        <Input
                          type="file"
                          className="max-w-[220px] h-8 text-xs"
                          disabled={uploadingCommentAttachment || postingComment}
                          onChange={(event) => void handleUploadCommentAttachment(event.target.files?.[0] ?? null)}
                        />
                        {commentAttachment && (
                          <Badge variant="secondary" className="max-w-[160px] truncate">
                            {commentAttachment.name}
                          </Badge>
                        )}
                      </div>
                      <div className="flex gap-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={postingComment}
                          onClick={resetCommentComposer}
                        >
                          Cancel
                        </Button>
                        <Button
                          size="sm"
                          onClick={() => void handleSubmitComment()}
                          disabled={!commentText.trim() || uploadingCommentAttachment || postingComment}
                          className="gap-1.5"
                        >
                          <Send className="size-3.5" />
                          {postingComment ? "Posting..." : "Post"}
                        </Button>
                      </div>
                    </div>
                  </div>
                )}

                {data.interactions.length === 0 ? (
                  <div className="text-center py-8">
                    <MessageCircle className="size-10 mx-auto text-muted-foreground/30 mb-3" />
                    <p className="text-sm text-muted-foreground">
                      {data.isMine
                        ? "No peer comments yet. Comments from other teams will appear here."
                        : "No comments yet. Be the first to leave peer feedback."}
                    </p>
                  </div>
                ) : (
                  data.interactions.map((comment) => (
                    <div key={comment.id} className="space-y-0">
                      <div className={cn("flex gap-3", crossGroupCommentShellClass(isTeacherAuthor(comment.authorRole)))}>
                        <MessageAuthorAvatar author={comment.author} authorRole={comment.authorRole} size="md" />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap mb-1.5">
                            <GroupOrTeacherBadge authorRole={comment.authorRole} groupName={comment.groupName} />
                            <span className="font-semibold text-sm text-foreground">{comment.author}</span>
                            <span className="text-xs text-muted-foreground">{comment.time}</span>
                          </div>
                          <p className="text-sm text-foreground leading-relaxed mb-3">{comment.content}</p>
                          {comment.attachmentUrl && (
                            <AttachmentLink url={comment.attachmentUrl} name={comment.attachmentName} className="mb-3" />
                          )}
                          <div className="flex items-center gap-3">
                            <Button variant="ghost" size="sm" className="h-7 px-2 text-xs gap-1" onClick={() => handleCommentLike(comment.id)}>
                              <ThumbsUp className={`size-3.5 ${comment.isLiked ? "fill-current" : ""}`} />
                              {comment.likes}
                            </Button>
                            {canReplyToCrossGroupComment(comment, data.groupId, data.isMine) && (
                              <Button variant="ghost" size="sm" className="h-7 px-2 text-xs gap-1" onClick={() => setReplyingTo(comment.id)}>
                                <Reply className="size-3.5" />
                                Reply {comment.replies.length > 0 ? `(${comment.replies.length})` : ""}
                              </Button>
                            )}
                          </div>
                        </div>
                      </div>

                      {(comment.replies.length > 0 || replyingTo === comment.id) && (
                        <div className="relative ml-6 mt-3">
                          <div className="absolute left-0 top-0 bottom-0 w-px bg-border/50" />
                          <div className="pl-5 space-y-3">
                            {comment.replies.map((reply) => (
                              <div key={reply.id} className="flex gap-2">
                                <MessageAuthorAvatar author={reply.author} authorRole={reply.authorRole} size="sm" />
                                <div className={cn("flex-1 min-w-0 p-2.5 rounded-lg border", crossGroupReplyCardClass(isTeacherAuthor(reply.authorRole)))}>
                                  <div className="flex items-center gap-2 flex-wrap mb-1">
                                    <GroupOrTeacherBadge authorRole={reply.authorRole} groupName={reply.groupName} size="sm" />
                                    <span className="font-medium text-xs text-foreground">{reply.author}</span>
                                    <span className="text-[10px] text-muted-foreground">{reply.time}</span>
                                  </div>
                                  <p className="text-sm text-foreground leading-relaxed">{reply.content}</p>
                                  {reply.attachmentUrl && (
                                    <AttachmentLink url={reply.attachmentUrl} name={reply.attachmentName} className="mt-1" />
                                  )}
                                </div>
                              </div>
                            ))}

                            {replyingTo === comment.id && (
                              <ReplyComposer
                                value={replyContent}
                                onChange={setReplyContent}
                                placeholder="Write a reply…"
                                onCancel={() => setReplyingTo(null)}
                                onSubmit={(payload) => handleSubmitReply(comment.id, payload)}
                              />
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>

          <div className="flex-[4]">
            <div className="sticky top-6 space-y-4">
              <Card className="border-l-4 border-l-primary">
                <CardHeader className="pb-2">
                  <h3 className="font-semibold text-foreground">Stage guide</h3>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    {data.guideText || "No stage guide yet."}
                  </p>
                </CardContent>
              </Card>

              {/* AI Compare — only show for student viewing other teams */}
              {!data.isMine && !isTeacher && (
                <Card className="relative overflow-visible border-violet-300/70 shadow-lg shadow-violet-500/5">
                  <AiCornerDecorations />
                  <div className="absolute inset-0 rounded-xl bg-gradient-to-br from-violet-50/40 via-white to-indigo-50/40 pointer-events-none" />
                  <div className="relative">
                    <CardHeader className="pb-2">
                      <div className="flex items-center justify-between">
                        <h3 className="font-bold text-foreground flex items-center gap-2">
                          <div className="relative">
                            <div className="absolute inset-0 rounded-lg bg-violet-400 blur-sm opacity-20" />
                            <Sparkles className="size-4 text-violet-500 relative" />
                          </div>
                          AI Analysis
                        </h3>
                        {!aiCompare && (
                          <Button
                            size="sm" variant="outline"
                            className="gap-1.5 h-7 text-xs border-violet-200 text-violet-700 hover:bg-violet-50 hover:border-violet-300 transition-all duration-200"
                            disabled={aiCompareLoading}
                            onClick={async () => {
                              setAiCompareLoading(true)
                              try { setAiCompare((await compareStageWorkWithAI(data.id)).analysis) }
                              catch (e) { toast.error(e instanceof Error ? e.message : "AI analysis failed") }
                              finally { setAiCompareLoading(false) }
                            }}
                          >
                            {aiCompareLoading ? <Loader2 className="size-3.5 animate-spin" /> : <Bot className="size-3.5" />}
                            {aiCompareLoading ? "Analyzing..." : "Compare"}
                          </Button>
                        )}
                      </div>
                    </CardHeader>
                    <CardContent>
                      {aiCompareLoading ? (
                        <div className="flex flex-col items-center gap-3 py-8">
                          <div className="relative">
                            <div className="absolute inset-0 rounded-full bg-violet-400 blur-md opacity-20 animate-pulse" />
                            <Loader2 className="size-8 animate-spin text-violet-400 relative" />
                          </div>
                          <p className="text-xs text-muted-foreground">Analyzing both teams' work...</p>
                        </div>
                      ) : aiCompare ? (
                        <div className="text-sm leading-relaxed whitespace-pre-wrap space-y-3 bg-white/60 rounded-xl p-3 border border-violet-200/70">
                          {aiCompare.content}
                        </div>
                      ) : (
                        <div className="text-center py-6">
                          <div className="relative inline-block mb-3">
                            <div className="absolute inset-0 rounded-xl bg-violet-200 blur-sm opacity-30" />
                            <Bot className="size-10 text-violet-300 relative" />
                          </div>
                          <p className="text-xs text-muted-foreground leading-relaxed max-w-[220px] mx-auto">
                            Compare {data.teamName}'s work with your team's. AI highlights strengths, improvements, and takeaways.
                          </p>
                        </div>
                      )}
                    </CardContent>
                  </div>
                </Card>
              )}

              <Card>
                <CardHeader className="pb-2">
                  <h3 className="font-semibold text-foreground">Engagement</h3>
                </CardHeader>
                <CardContent className="grid grid-cols-2 gap-3">
                  <div className="rounded-lg bg-muted/40 p-3">
                    <p className="text-xs text-muted-foreground">Likes</p>
                    <p className="text-2xl font-bold">{data.likes}</p>
                  </div>
                  <div className="rounded-lg bg-muted/40 p-3">
                    <p className="text-xs text-muted-foreground">Comments</p>
                    <p className="text-2xl font-bold">{data.comments}</p>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      </div>

      <div className="fixed bottom-0 left-0 right-0 bg-card border-t border-border shadow-lg z-20">
        <div className="mx-auto max-w-7xl px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between gap-3">
            <Button variant="ghost" size="sm" onClick={onBack} className="gap-1.5 text-muted-foreground hover:text-foreground">
              <ArrowLeft className="size-4" />
              {backLabel}
            </Button>
            {onGoToWorkspace ? (
              <Button onClick={onGoToWorkspace} className="gap-2 bg-gradient-to-r from-primary to-blue-600 text-primary-foreground px-5">
                {isTeacher ? <BarChart3 className="size-4" /> : <LayoutDashboard className="size-4" />}
                {isTeacher ? "Open team workspace" : "Open your workspace"}
              </Button>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  )
}
