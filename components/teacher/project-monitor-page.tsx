"use client"

import { useEffect, useMemo, useState } from "react"
import { Activity, Bell, BookmarkPlus, ChevronLeft, Download, Eye, ListChecks, Paperclip, Send, Sparkles, Trash2 } from "lucide-react"
import { toast } from "sonner"
import {
  addInterventionTemplate,
  loadInterventionTemplates,
  removeInterventionTemplate,
  type InterventionTemplate,
} from "@/lib/intervention-templates"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Progress } from "@/components/ui/progress"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import {
  downloadTeacherProjectExportCsv,
  getTeacherProjectMonitor,
  sendTeacherIntervention,
  uploadFile,
  type GroupCollaborationHealth,
  type TeacherProjectMonitorData,
} from "@/lib/api-client"
import { breakdownScoreFromMetrics } from "@/lib/collab-score"
import { COLLAB_HEALTH_LABEL, normalizeCollabHealthLabel } from "@/lib/ui-labels"

const STATUS_RANK: Record<TeacherProjectMonitorData["groups"][number]["updateStatus"], number> = {
  danger: 0,
  warning: 1,
  normal: 2,
}

interface ProjectMonitorPageProps {
  projectId: string
  onBack: () => void
  onViewGroup?: (groupId: string) => void
}

export function ProjectMonitorPage({ projectId, onBack, onViewGroup }: ProjectMonitorPageProps) {
  const [data, setData] = useState<TeacherProjectMonitorData | null>(null)
  const [loading, setLoading] = useState(true)
  const [statusFilter, setStatusFilter] = useState<"all" | "danger" | "warning" | "normal">("all")
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set())

  const [isReminderOpen, setIsReminderOpen] = useState(false)
  const [selectedGroup, setSelectedGroup] = useState<TeacherProjectMonitorData["groups"][number] | null>(null)
  const [reminderText, setReminderText] = useState("")
  const [recipientType, setRecipientType] = useState<"all" | "selected">("all")
  const [selectedMemberIds, setSelectedMemberIds] = useState<Set<string>>(() => new Set())
  const [reminderAttachment, setReminderAttachment] = useState<{ url: string; name: string } | null>(null)
  const [uploadingAttachment, setUploadingAttachment] = useState(false)
  const [isSending, setIsSending] = useState(false)
  const [templates, setTemplates] = useState<InterventionTemplate[]>([])
  const [templateSelect, setTemplateSelect] = useState<string>("__none__")
  const [saveTemplateTitle, setSaveTemplateTitle] = useState("")

  const [isBatchOpen, setIsBatchOpen] = useState(false)
  const [batchText, setBatchText] = useState("")
  const [batchTemplateSelect, setBatchTemplateSelect] = useState<string>("__none__")
  const [batchConfirmOpen, setBatchConfirmOpen] = useState(false)
  const [isBatchSending, setIsBatchSending] = useState(false)
  const [exporting, setExporting] = useState(false)

  const refreshTemplates = () => setTemplates(loadInterventionTemplates())

  const loadData = async () => {
    setLoading(true)
    try {
      const next = await getTeacherProjectMonitor(projectId)
      setData(next)
      setSelectedIds((prev) => {
        const allowed = new Set(next.groups.map((g) => g.id))
        return new Set([...prev].filter((id) => allowed.has(id)))
      })
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to load project monitor")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadData()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId])

  useEffect(() => {
    setSelectedIds(new Set())
  }, [statusFilter, projectId])

  useEffect(() => {
    if (isReminderOpen || isBatchOpen) refreshTemplates()
  }, [isReminderOpen, isBatchOpen])

  const sortedGroups = useMemo(() => {
    if (!data) return []
    return [...data.groups].sort((a, b) => {
      const ra = STATUS_RANK[a.updateStatus]
      const rb = STATUS_RANK[b.updateStatus]
      if (ra !== rb) return ra - rb
      const da = a.lastUpdateDays ?? -1
      const db = b.lastUpdateDays ?? -1
      return db - da
    })
  }, [data])

  const visibleGroups = useMemo(() => {
    if (statusFilter === "all") return sortedGroups
    return sortedGroups.filter((g) => g.updateStatus === statusFilter)
  }, [sortedGroups, statusFilter])

  const allVisibleSelected =
    visibleGroups.length > 0 && visibleGroups.every((g) => selectedIds.has(g.id))
  const someVisibleSelected = visibleGroups.some((g) => selectedIds.has(g.id))

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      setSelectedIds((prev) => {
        const next = new Set(prev)
        visibleGroups.forEach((g) => next.delete(g.id))
        return next
      })
      return
    }
    setSelectedIds((prev) => {
      const next = new Set(prev)
      visibleGroups.forEach((g) => next.add(g.id))
      return next
    })
  }

  const toggleRow = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const handleOpenReminder = (group: TeacherProjectMonitorData["groups"][number]) => {
    setSelectedGroup(group)
    setReminderText("")
    setTemplateSelect("__none__")
    setSaveTemplateTitle("")
    setRecipientType("all")
    setSelectedMemberIds(new Set())
    setReminderAttachment(null)
    setIsReminderOpen(true)
  }

  const toggleMemberSelection = (memberId: string) => {
    setSelectedMemberIds((prev) => {
      const next = new Set(prev)
      if (next.has(memberId)) next.delete(memberId)
      else next.add(memberId)
      return next
    })
  }

  const handleUploadReminderAttachment = async (file: File | null) => {
    if (!file) return
    setUploadingAttachment(true)
    try {
      const res = await uploadFile(file)
      setReminderAttachment({ url: res.upload.url, name: res.upload.originalName })
      toast.success("Attachment uploaded")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Upload failed")
    } finally {
      setUploadingAttachment(false)
    }
  }

  const handleApplyTemplate = (value: string, setText: (s: string) => void) => {
    if (value === "__none__") return
    const t = templates.find((item) => item.id === value)
    if (t) setText(t.content)
  }

  const handleSaveTemplate = (content: string, title: string) => {
    const trimmed = content.trim()
    if (!trimmed) {
      toast.error("Enter reminder text before saving as a template")
      return
    }
    addInterventionTemplate(title || "Untitled template", trimmed)
    refreshTemplates()
    toast.success("Saved as template")
    setSaveTemplateTitle("")
  }

  const handleSendReminder = async () => {
    if (!selectedGroup || !reminderText.trim()) return
    if (recipientType === "selected" && selectedMemberIds.size === 0) {
      toast.error("Select at least one student recipient")
      return
    }
    setIsSending(true)
    try {
      await sendTeacherIntervention(selectedGroup.id, {
        content: reminderText.trim(),
        kind: "reminder",
        recipientUserIds:
          recipientType === "selected" ? [...selectedMemberIds] : undefined,
        attachmentUrl: reminderAttachment?.url,
        attachmentName: reminderAttachment?.name,
      })
      setIsReminderOpen(false)
      setReminderAttachment(null)
      await loadData()
      const recipientLabel =
        recipientType === "selected"
          ? `${selectedMemberIds.size} student(s)`
          : `all members of ${selectedGroup.name}`
      toast.success("Feedback sent", { description: `Successfully sent to ${recipientLabel}` })
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to send")
    } finally {
      setIsSending(false)
    }
  }

  const selectedCount = selectedIds.size

  const runBatchSend = async () => {
    const text = batchText.trim()
    if (!text || selectedCount === 0) return
    setIsBatchSending(true)
    const ids = [...selectedIds]
    let okCount = 0
    try {
      for (const groupId of ids) {
        await sendTeacherIntervention(groupId, { content: text, kind: "reminder" })
        okCount++
      }
      setIsBatchOpen(false)
      setBatchConfirmOpen(false)
      setBatchText("")
      setBatchTemplateSelect("__none__")
      setSelectedIds(new Set())
      await loadData()
      toast.success("Feedback sent", { description: `Sent the same message to ${okCount} team(s)` })
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Batch send interrupted", {
        description: okCount > 0 ? `Succeeded for ${okCount} team(s). Check your connection and retry remaining teams.` : undefined,
      })
    } finally {
      setIsBatchSending(false)
    }
  }

  const handleExportCsv = async () => {
    setExporting(true)
    try {
      await downloadTeacherProjectExportCsv(projectId)
      toast.success("CSV archive download started")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Export failed")
    } finally {
      setExporting(false)
    }
  }

  const healthBadgeClass = (label: GroupCollaborationHealth["label"]) => {
    const normalized = normalizeCollabHealthLabel(label)
    if (normalized === COLLAB_HEALTH_LABEL.strong) return "bg-emerald-600 hover:bg-emerald-600 text-white border-0"
    if (normalized === COLLAB_HEALTH_LABEL.moderate) return "bg-amber-500 hover:bg-amber-500 text-white border-0"
    return ""
  }

  const healthTooltipLines = (
    h: GroupCollaborationHealth,
    updateStatus: TeacherProjectMonitorData["groups"][number]["updateStatus"],
  ) => {
    const b = breakdownScoreFromMetrics(h, updateStatus)
    return [
      `Overall ${h.score}/100 — four process pillars minus equity & scaffolding-need penalties, then update-status ceiling (instructor discussion posts excluded)`,
      `Dialogue ${b.dialogue}/28: posts ${h.discussionPosts30d} (×4, cap 16) + replies ${h.discussionReplies30d} (×2, cap 12) — team knowledge-building talk`,
      `Iteration ${b.iteration}/18: draft snapshots (7d) ${h.draftSnapshots7d} (×3, cap 18) — recent formative revision`,
      `Peer exchange ${b.peerExchange}/15: showcase comments ${h.stageWorkComments30d} (×3, cap 15) — authentic cross-group audience`,
      `Progress ${b.progress}/27: published ${h.publishedStages} (×5, cap 15) + completed ${h.completedStages} (×4, cap 12) — inspectable milestones`,
      `Equity −${b.equityPenalty}: members inactive >3d = ${h.inactiveMemberCount} (−7 each, cap −21)`,
      `Scaffolding need −${b.scaffoldPenalty}: instructor feedback (30d) = ${h.interventions30d} (−3 each, cap −9)`,
      updateStatus === "danger"
        ? `Update status ceiling: Needs attention → score capped at 28 (raw before cap ${b.beforeStatusCap})`
        : updateStatus === "warning"
          ? `Update status ceiling: Quiet → score capped at 52 (raw before cap ${b.beforeStatusCap})`
          : `Update status: On track (no extra ceiling; raw ${b.beforeStatusCap})`,
    ]
  }

  const getStatusDisplay = (group: TeacherProjectMonitorData["groups"][number]) => {
    const color =
      group.updateStatus === "normal"
        ? "bg-[oklch(0.6_0.2_145)] text-[oklch(0.5_0.15_145)]"
        : group.updateStatus === "warning"
          ? "bg-[oklch(0.75_0.15_85)] text-[oklch(0.55_0.15_85)]"
          : "bg-destructive text-destructive"
    return (
      <div className="flex items-center gap-2">
        <span className={`size-3 rounded-full ${color.split(" ")[0]} ${group.updateStatus === "danger" ? "animate-pulse" : ""}`} />
        <span className={`font-medium ${color.split(" ")[1]}`}>{group.updateStatusLabel}</span>
      </div>
    )
  }

  const filterLabel = (key: "all" | "danger" | "warning" | "normal") => {
    if (key === "all") return "All"
    if (key === "danger") return "Needs attention only"
    if (key === "warning") return "Quiet only"
    return "On track only"
  }

  return (
    <div className="min-h-screen bg-[oklch(0.97_0.005_260)]">
      <header className="sticky top-0 z-50 bg-background/95 backdrop-blur-sm border-b border-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16 gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <Button variant="ghost" size="sm" onClick={onBack} className="gap-2 shrink-0 -ml-2 text-muted-foreground hover:text-foreground">
                <ChevronLeft className="size-4" />
                Back to instructor workspace
              </Button>
              <div className="hidden sm:flex items-center gap-3 min-w-0">
                <div className="p-2 bg-primary/10 rounded-lg shrink-0">
                  <Sparkles className="size-5 text-primary" />
                </div>
                <span className="text-lg font-bold text-foreground">PBL</span>
                <Badge variant="secondary" className="ml-1 shrink-0">Project monitor</Badge>
              </div>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {loading ? (
          <div className="py-20 text-center text-muted-foreground">Loading project monitor...</div>
        ) : !data ? (
          <div className="py-20 text-center text-muted-foreground">No project monitor data</div>
        ) : (
          <div className="space-y-8">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
              <div>
                <h1 className="text-2xl font-bold text-foreground">{data.project.name} — Project monitor</h1>
                <p className="text-muted-foreground mt-1">Course: {data.project.courseName}. Monitor team progress and send instructor feedback.</p>
                <p className="text-xs text-muted-foreground mt-2">
                  Team table default sort: Needs attention → Quiet → On track; within a tier, longer inactive periods first. Templates are stored in this browser.
                </p>
                <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
                  <Activity className="size-3.5 shrink-0" />
                  Collaboration health uses four process pillars (dialogue, iteration, peer exchange, progress), then subtracts equity (inactive members) and scaffolding-need (recent instructor feedback) penalties. Quiet/Needs-attention update status also caps the score. Heuristic for prioritisation only — not a learning diagnosis.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="outline" className="gap-2" disabled={exporting} onClick={() => void handleExportCsv()}>
                  <Download className="size-4" />
                  {exporting ? "Exporting…" : "Export archive (CSV)"}
                </Button>
                <Button variant="secondary" className="gap-2" disabled={selectedCount === 0} onClick={() => setIsBatchOpen(true)}>
                  <ListChecks className="size-4" />
                  Send feedback
                  {selectedCount > 0 ? <Badge variant="outline">{selectedCount}</Badge> : null}
                </Button>
              </div>
            </div>

            <section>
              <h2 className="text-lg font-semibold text-foreground mb-4">Overall progress</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                {data.stages.map((stage) => (
                  <div key={stage.id} className={`bg-background rounded-xl border p-5 transition-all ${stage.isActive ? "border-primary/30 shadow-sm" : "border-border opacity-70"}`}>
                    <h3 className="font-semibold text-foreground">{stage.name} stage</h3>
                    <p className={`text-sm mt-2 ${stage.isActive ? "text-primary font-medium" : "text-muted-foreground"}`}>{stage.groupsEnteredPercent}% of teams entered</p>
                    <div className="mt-3">
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <span className="text-muted-foreground">Completion among entered</span>
                        <span className={stage.isActive ? "text-foreground font-medium" : "text-muted-foreground"}>{stage.completionPercent}%</span>
                      </div>
                      <Progress value={stage.completionPercent} className={`h-2 ${!stage.isActive ? "opacity-40" : ""}`} />
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="bg-background rounded-xl border border-border p-6">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between mb-4">
                <h2 className="text-lg font-semibold text-foreground">Team status</h2>
                <div className="flex flex-wrap gap-2">
                  {(["all", "danger", "warning", "normal"] as const).map((key) => (
                    <Button
                      key={key}
                      size="sm"
                      variant={statusFilter === key ? "default" : "outline"}
                      className="h-8"
                      onClick={() => setStatusFilter(key)}
                    >
                      {filterLabel(key)}
                      {key === "all" ? ` (${data.groups.length})` : ` (${data.groups.filter((g) => g.updateStatus === key).length})`}
                    </Button>
                  ))}
                </div>
              </div>
              <div className="border rounded-lg overflow-hidden">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/50">
                      <TableHead className="w-10 font-semibold">
                        <Checkbox
                          checked={allVisibleSelected ? true : someVisibleSelected ? "indeterminate" : false}
                          onCheckedChange={() => toggleSelectAllVisible()}
                          aria-label="Select all in current list"
                        />
                      </TableHead>
                      <TableHead className="font-semibold">Team name</TableHead>
                      <TableHead className="font-semibold">Current progress</TableHead>
                      <TableHead className="font-semibold">Update status</TableHead>
                      <TableHead className="font-semibold min-w-[7rem]">Collaboration health</TableHead>
                      <TableHead className="font-semibold text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {visibleGroups.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={6} className="text-center text-muted-foreground py-8">No teams</TableCell>
                      </TableRow>
                    ) : (
                      visibleGroups.map((group) => {
                        const healthLabel = normalizeCollabHealthLabel(group.health.label)
                        return (
                          <TableRow key={group.id} className="hover:bg-muted/30">
                            <TableCell>
                              <Checkbox checked={selectedIds.has(group.id)} onCheckedChange={() => toggleRow(group.id)} aria-label={`Select ${group.name}`} />
                            </TableCell>
                            <TableCell>
                              <div className="flex flex-col">
                                <span className="font-medium text-foreground">{group.name}</span>
                                <span className="text-sm text-muted-foreground">{group.memberCount} members</span>
                              </div>
                            </TableCell>
                            <TableCell>
                              <div className="space-y-1">
                                <span className="text-sm text-foreground">{group.currentStage}</span>
                                <Progress value={group.progressPercent} className="h-1.5 w-32" />
                              </div>
                            </TableCell>
                            <TableCell>{getStatusDisplay(group)}</TableCell>
                            <TableCell>
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <button type="button" className="inline-flex items-center gap-1.5 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                                    <Badge
                                      variant={healthLabel === COLLAB_HEALTH_LABEL.weak ? "destructive" : "secondary"}
                                      className={`cursor-help text-xs ${healthBadgeClass(group.health.label)}`}
                                    >
                                      {healthLabel}
                                    </Badge>
                                    <span className="text-xs text-muted-foreground tabular-nums">{group.health.score}</span>
                                  </button>
                                </TooltipTrigger>
                                <TooltipContent side="left" className="max-w-xs text-left text-xs leading-relaxed">
                                  <ul className="list-disc pl-4 space-y-1">
                                    {healthTooltipLines(group.health, group.updateStatus).map((line) => (
                                      <li key={line}>{line}</li>
                                    ))}
                                  </ul>
                                </TooltipContent>
                              </Tooltip>
                            </TableCell>
                            <TableCell className="text-right">
                              <div className="flex items-center justify-end gap-2">
                                <Button variant="ghost" size="sm" className="gap-1.5 text-primary hover:text-primary" onClick={() => onViewGroup?.(group.id)}>
                                  <Eye className="size-4" />
                                  View team
                                </Button>
                                <Button variant="ghost" size="sm" className="gap-1.5 text-accent hover:text-accent" onClick={() => handleOpenReminder(group)}>
                                  <Bell className="size-4" />
                                  Send feedback
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        )
                      })
                    )}
                  </TableBody>
                </Table>
              </div>
            </section>
          </div>
        )}
      </main>

      <Dialog open={isReminderOpen} onOpenChange={setIsReminderOpen}>
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Send feedback — {selectedGroup?.name}</DialogTitle>
            <DialogDescription>Send feedback to this team. Students will see it in their to-do list.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Quick fill (template)</Label>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <Select
                  value={templateSelect}
                  onValueChange={(v) => {
                    setTemplateSelect(v)
                    handleApplyTemplate(v, setReminderText)
                  }}
                >
                  <SelectTrigger className="w-full sm:flex-1">
                    <SelectValue placeholder="Select a saved template" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">No template</SelectItem>
                    {templates.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="reminder-text">Feedback message</Label>
              <Textarea id="reminder-text" placeholder="Share guidance, deadlines, or next steps for this team..." value={reminderText} onChange={(event) => setReminderText(event.target.value)} className="min-h-[120px] resize-none" />
            </div>
            <div className="space-y-2">
              <Label>Attachment (optional)</Label>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <Input
                  type="file"
                  className="max-w-full sm:flex-1"
                  disabled={uploadingAttachment}
                  onChange={(event) => void handleUploadReminderAttachment(event.target.files?.[0] ?? null)}
                />
                {reminderAttachment ? (
                  <div className="flex items-center gap-2">
                    <Badge variant="secondary" className="max-w-[200px] truncate">
                      <Paperclip className="size-3 mr-1 shrink-0" />
                      {reminderAttachment.name}
                    </Badge>
                    <Button type="button" variant="ghost" size="sm" onClick={() => setReminderAttachment(null)}>
                      Remove
                    </Button>
                  </div>
                ) : null}
              </div>
              <p className="text-xs text-muted-foreground">Supports images, documents, and other files. Students can view them in to-dos and team discussion.</p>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end border rounded-md p-3 bg-muted/30">
              <div className="flex-1 space-y-2">
                <Label htmlFor="tpl-title" className="text-xs">Save current text as template</Label>
                <Input id="tpl-title" placeholder='Template name, e.g. "Design review reminder"' value={saveTemplateTitle} onChange={(e) => setSaveTemplateTitle(e.target.value)} />
              </div>
              <Button type="button" variant="outline" size="sm" className="gap-1.5 shrink-0" onClick={() => handleSaveTemplate(reminderText, saveTemplateTitle)}>
                <BookmarkPlus className="size-4" />
                Save template
              </Button>
            </div>
            {templates.length > 0 ? (
              <div className="space-y-2">
                <Label className="text-xs text-muted-foreground">Manage templates</Label>
                <ul className="space-y-1 max-h-28 overflow-y-auto text-sm border rounded-md p-2">
                  {templates.map((t) => (
                    <li key={t.id} className="flex items-center justify-between gap-2 py-0.5">
                      <span className="truncate">{t.title}</span>
                      <Button type="button" variant="ghost" size="icon" className="size-7 shrink-0 text-destructive" onClick={() => { removeInterventionTemplate(t.id); refreshTemplates() }} aria-label={`Delete template ${t.title}`}>
                        <Trash2 className="size-3.5" />
                      </Button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            <div className="space-y-3">
              <Label>Recipients</Label>
              <RadioGroup
                value={recipientType}
                onValueChange={(value) => {
                  setRecipientType(value as "all" | "selected")
                  if (value === "all") setSelectedMemberIds(new Set())
                }}
              >
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="all" id="recipient-all" />
                  <Label htmlFor="recipient-all" className="font-normal cursor-pointer">Send to all team members</Label>
                </div>
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="selected" id="recipient-selected" />
                  <Label htmlFor="recipient-selected" className="font-normal cursor-pointer">Selected team members</Label>
                </div>
              </RadioGroup>
              {recipientType === "selected" ? (
                <div className="rounded-md border border-border p-3 space-y-2 max-h-40 overflow-y-auto">
                  {(selectedGroup?.members ?? []).length === 0 ? (
                    <p className="text-sm text-muted-foreground">No team members</p>
                  ) : (
                    selectedGroup?.members.map((member) => (
                      <label key={member.id} className="flex items-center gap-2 cursor-pointer text-sm">
                        <Checkbox
                          checked={selectedMemberIds.has(member.id)}
                          onCheckedChange={() => toggleMemberSelection(member.id)}
                        />
                        <span>
                          {member.name}
                          {member.isLeader ? <span className="ml-1 text-xs text-primary">Leader</span> : null}
                        </span>
                      </label>
                    ))
                  )}
                </div>
              ) : null}
            </div>
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={() => setIsReminderOpen(false)}>Cancel</Button>
            <Button onClick={handleSendReminder} disabled={!reminderText.trim() || isSending || uploadingAttachment} className="gap-2">
              <Send className="size-4" />
              {isSending ? "Sending..." : "Send now"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={isBatchOpen} onOpenChange={setIsBatchOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Send feedback (batch)</DialogTitle>
            <DialogDescription>The same message will be sent to {selectedCount} selected team(s). Students will see it in their to-do list.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>Template</Label>
              <Select
                value={batchTemplateSelect}
                onValueChange={(v) => {
                  setBatchTemplateSelect(v)
                  handleApplyTemplate(v, setBatchText)
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select template" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">No template</SelectItem>
                  {templates.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="batch-text">Shared feedback message</Label>
              <Textarea id="batch-text" className="min-h-[140px] resize-none" placeholder="Enter the message to send to all selected teams..." value={batchText} onChange={(e) => setBatchText(e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsBatchOpen(false)}>Cancel</Button>
            <Button
              disabled={!batchText.trim() || selectedCount === 0}
              onClick={() => {
                setIsBatchOpen(false)
                setBatchConfirmOpen(true)
              }}
            >
              Next: confirm send
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={batchConfirmOpen} onOpenChange={setBatchConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Send to {selectedCount} team(s)?</AlertDialogTitle>
            <AlertDialogDescription className="whitespace-pre-wrap max-h-40 overflow-y-auto">
              {batchText.trim()}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              disabled={isBatchSending}
              onClick={() => {
                setBatchConfirmOpen(false)
                setIsBatchOpen(true)
              }}
            >
              Back to edit
            </AlertDialogCancel>
            <Button disabled={isBatchSending} onClick={() => void runBatchSend()}>
              {isBatchSending ? "Sending..." : "Confirm send"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
