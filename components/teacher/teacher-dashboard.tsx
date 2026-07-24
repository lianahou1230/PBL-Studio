"use client"

import { useEffect, useMemo, useState } from "react"
import { AlertTriangle, AtSign, BarChart3, Bell, BookOpen, ChevronRight, Clock, Crown, Eye, Flame, FolderKanban, LayoutList, LogOut, MessageCircle, Plus, Sparkles, TrendingUp } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { getTeacherDashboard, markTeacherReminderRead, type TeacherDashboardData, type TeacherPendingReminder } from "@/lib/api-client"
import { NOTIFICATION_TITLE } from "@/lib/ui-labels"

interface TeacherDashboardProps {
  onLogout: () => void
  onCreateCourse: () => void
  onCreateProject: () => void
  onProjectClick: (projectId: string) => void
  onGroupDetail?: (groupId: string, projectId: string) => void
  onCourseClick?: (courseId: string) => void
  onViewAnalytics?: () => void
  teacherName?: string | null
}

const statIcons = {
  courses: BookOpen,
  projects: FolderKanban,
  activeGroups: TrendingUp,
  dangerGroups: AlertTriangle,
}

const STAT_LABELS: Record<string, string> = {
  courses: "Courses",
  projects: "Projects",
  activeGroups: "Active teams",
  dangerGroups: "Teams needing attention",
}

function formatStatValue(value: string) {
  const match = value.match(/^\d+/)
  return match ? match[0] : value
}

function displayPreviewText(value: string) {
  if (!value || value === "No data" || value === "No data yet" || value === "暂无数据") return "No data yet"
  return value
}

export function TeacherDashboard({
  onLogout,
  onCreateCourse,
  onCreateProject,
  onProjectClick,
  onGroupDetail,
  onCourseClick,
  onViewAnalytics,
  teacherName,
}: TeacherDashboardProps) {
  const greetingName = teacherName?.trim() || "Instructor"
  const [data, setData] = useState<TeacherDashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [riskFilter, setRiskFilter] = useState<"all" | "danger" | "warning">("all")

  const filteredRiskQueue = useMemo(() => {
    const queue = data?.riskQueue ?? []
    if (riskFilter === "all") return queue
    return queue.filter((item) => item.priority === riskFilter)
  }, [data?.riskQueue, riskFilter])

  useEffect(() => {
    let active = true
    getTeacherDashboard()
      .then((response) => {
        if (active) setData(response)
      })
      .catch((error) => {
        toast.error("Couldn't load dashboard", {
          description: error instanceof Error ? error.message : "Try again in a moment",
        })
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const handleLogout = () => {
    toast.success("Signed out")
    setTimeout(onLogout, 500)
  }

  const handleReminderClick = async (item: TeacherPendingReminder) => {
    try {
      await markTeacherReminderRead(item.id)
      setData((current) =>
        current
          ? {
              ...current,
              pendingReminders: current.pendingReminders.filter((reminder) => reminder.id !== item.id),
            }
          : current,
      )
    } catch {
      /* Marking as read failed; still navigate */
    }
    onGroupDetail?.(item.groupId, item.projectId)
  }

  const reminderIcon = (type: TeacherPendingReminder["type"]) => {
    if (type === "mention") return <AtSign className="size-4 text-primary" />
    return <MessageCircle className="size-4 text-[oklch(0.55_0.15_85)]" />
  }

  const reminderTypeLabel = (type: TeacherPendingReminder["type"]) => {
    if (type === "mention") return NOTIFICATION_TITLE.studentMention
    return "Student reply"
  }

  return (
    <div className="min-h-screen bg-[oklch(0.97_0.005_260)]">
      <header className="sticky top-0 z-50 bg-background/95 backdrop-blur-sm border-b border-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-primary/10 rounded-lg">
                <Sparkles className="size-5 text-primary" />
              </div>
              <span className="text-lg font-bold text-foreground">PBL</span>
              <Badge variant="secondary" className="ml-2">Instructor workspace</Badge>
            </div>
            <div className="flex items-center gap-4">
              <span className="text-sm text-muted-foreground">Welcome back, {greetingName}</span>
              <Button variant="outline" size="sm" onClick={handleLogout} className="gap-2">
                <LogOut className="size-4" />
                Sign out
              </Button>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {loading ? (
          <div className="py-20 text-center text-muted-foreground">Loading instructor dashboard...</div>
        ) : !data ? (
          <div className="py-20 text-center text-muted-foreground">No instructor dashboard data</div>
        ) : (
          <div className="space-y-8">
            <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {data.stats.map((stat) => {
                const Icon = statIcons[stat.kind as keyof typeof statIcons] ?? BookOpen
                const isAlert = stat.kind === "dangerGroups"
                return (
                  <div key={stat.kind} className={`bg-background rounded-xl border p-6 transition-shadow hover:shadow-md ${isAlert ? "border-destructive/50 bg-destructive/5" : "border-border"}`}>
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm text-muted-foreground">{STAT_LABELS[stat.kind] ?? stat.label}</p>
                        <p className={`text-3xl font-bold mt-1 ${isAlert ? "text-destructive" : "text-foreground"}`}>{formatStatValue(stat.value)}</p>
                      </div>
                      <div className={`p-3 rounded-full ${isAlert ? "bg-destructive/10" : "bg-muted"}`}>
                        <Icon className={`size-6 ${isAlert ? "text-destructive" : "text-primary"}`} />
                      </div>
                    </div>
                  </div>
                )
              })}
            </section>

            <section className="bg-background rounded-xl border border-border p-6 shadow-sm hover:shadow-md transition-shadow">
              <div className="flex items-center justify-between flex-wrap gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-3 mb-4">
                    <div className="p-2.5 bg-primary/10 rounded-lg">
                      <BarChart3 className="size-5 text-primary" />
                    </div>
                    <h2 className="text-lg font-bold text-foreground">Showcase analytics</h2>
                  </div>
                  <div className="flex items-center gap-3 flex-wrap">
                    <div className="flex items-center gap-2 px-3 py-1.5 bg-orange-50 rounded-lg border border-orange-200/50">
                      <Flame className="size-4 text-orange-500" />
                      <span className="text-sm text-orange-700">Most active stage: <span className="font-semibold">{displayPreviewText(data.analyticsPreview.popularStageName)}</span></span>
                    </div>
                    <div className="flex items-center gap-2 px-3 py-1.5 bg-amber-50 rounded-lg border border-amber-200/50">
                      <Crown className="size-4 text-amber-500" />
                      <span className="text-sm text-amber-700">Most active student this week: <span className="font-semibold">{displayPreviewText(data.analyticsPreview.mostActiveStudent)}</span></span>
                    </div>
                  </div>
                </div>
                <Button className="gap-2 px-6 h-11 text-base shrink-0" onClick={onViewAnalytics}>
                  View details
                  <ChevronRight className="size-4" />
                </Button>
              </div>
            </section>

            <section className="bg-background rounded-xl border border-border p-6 shadow-sm">
              <div className="flex items-center justify-between gap-3 mb-4 flex-wrap">
                <div className="flex items-center gap-2">
                  <Bell className="size-5 text-primary" />
                  <h2 className="text-lg font-semibold text-foreground">Pending alerts</h2>
                  {(data.pendingReminders?.length ?? 0) > 0 ? (
                    <Badge variant="destructive" className="tabular-nums">{data.pendingReminders.length}</Badge>
                  ) : null}
                </div>
                <p className="text-xs text-muted-foreground">Student @mentions and replies — click to open team details</p>
              </div>
              {(data.pendingReminders?.length ?? 0) === 0 ? (
                <p className="text-sm text-muted-foreground py-8 text-center border border-dashed rounded-lg">
                  No pending alerts. Everything is handled.
                </p>
              ) : (
                <div className="space-y-2 max-h-[min(360px,50vh)] overflow-y-auto pr-1">
                  {data.pendingReminders.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => void handleReminderClick(item)}
                      className="w-full text-left flex items-start gap-3 p-4 rounded-lg border border-border bg-card transition-colors hover:bg-muted/50 hover:border-primary/30"
                    >
                      <div className="p-2 rounded-full shrink-0 bg-muted">
                        {reminderIcon(item.type)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap mb-1">
                          <Badge variant="outline" className="text-[10px] h-5">
                            {reminderTypeLabel(item.type)}
                          </Badge>
                          {item.groupName ? <span className="text-xs text-muted-foreground">{item.groupName}</span> : null}
                        </div>
                        <p className="text-sm font-medium text-foreground leading-snug">{item.message}</p>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1.5 text-xs text-muted-foreground">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="size-3 shrink-0" />
                            {item.time}
                          </span>
                          {item.projectName ? <span>· {item.projectName}</span> : null}
                        </div>
                      </div>
                      <ChevronRight className="size-4 text-muted-foreground shrink-0 mt-1" />
                    </button>
                  ))}
                </div>
              )}
            </section>

            <section className="grid grid-cols-1 lg:grid-cols-10 gap-6">
              <div className="lg:col-span-7 bg-background rounded-xl border border-border p-6">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between mb-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <LayoutList className="size-5 text-primary" />
                      <h2 className="text-lg font-semibold text-foreground">Teams needing attention</h2>
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">
                      Default sort: Needs attention (&gt;3 days without updates) first, then Quiet (2–3 days); within a tier, longer inactive periods first.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2 shrink-0">
                    <Button
                      size="sm"
                      variant={riskFilter === "all" ? "default" : "outline"}
                      className="h-8"
                      onClick={() => setRiskFilter("all")}
                    >
                      All ({(data.riskQueue ?? []).length})
                    </Button>
                    <Button
                      size="sm"
                      variant={riskFilter === "danger" ? "default" : "outline"}
                      className="h-8 border-destructive/40"
                      onClick={() => setRiskFilter("danger")}
                    >
                      Needs attention only ({(data.riskQueue ?? []).filter((r) => r.priority === "danger").length})
                    </Button>
                    <Button
                      size="sm"
                      variant={riskFilter === "warning" ? "default" : "outline"}
                      className="h-8"
                      onClick={() => setRiskFilter("warning")}
                    >
                      Quiet only ({(data.riskQueue ?? []).filter((r) => r.priority === "warning").length})
                    </Button>
                  </div>
                </div>
                {filteredRiskQueue.length === 0 ? (
                  <p className="text-sm text-muted-foreground py-8 text-center border border-dashed rounded-lg">
                    {riskFilter === "all" ? "No teams need attention. All teams are on track." : "No items match this filter."}
                  </p>
                ) : (
                  <div className="space-y-2 max-h-[min(420px,55vh)] overflow-y-auto pr-1">
                    {filteredRiskQueue.map((item) => (
                      <div
                        key={item.id}
                        className={`flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between p-4 rounded-lg border transition-colors hover:bg-muted/40 ${
                          item.priority === "danger" ? "border-destructive/30 bg-destructive/5" : "border-amber-200/60 bg-amber-50/40"
                        }`}
                      >
                        <div className="flex items-start gap-3 min-w-0 flex-1">
                          <div className={`p-2 rounded-full shrink-0 ${item.priority === "danger" ? "bg-destructive/10" : "bg-amber-100"}`}>
                            {item.type === "help" ? (
                              <AtSign className="size-4 text-[oklch(0.55_0.15_85)]" />
                            ) : (
                              <AlertTriangle className={`size-4 ${item.priority === "danger" ? "text-destructive" : "text-amber-700"}`} />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className={`text-sm font-medium leading-snug ${item.priority === "danger" ? "text-destructive" : "text-foreground"}`}>
                              {item.message}
                            </p>
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1 text-xs text-muted-foreground">
                              <span className="inline-flex items-center gap-1">
                                <Clock className="size-3 shrink-0" />
                                {item.time || "No updates yet"}
                              </span>
                              <span className="text-muted-foreground/80">· {item.updateStatusLabel}</span>
                            </div>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 sm:justify-end shrink-0">
                          <Button variant="outline" size="sm" className="gap-1.5" onClick={() => onProjectClick(item.projectId)}>
                            <Eye className="size-4" />
                            Project monitor
                          </Button>
                          {onGroupDetail ? (
                            <Button variant="default" size="sm" className="gap-1.5" onClick={() => onGroupDetail(item.groupId, item.projectId)}>
                              Team details
                            </Button>
                          ) : null}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="lg:col-span-3 bg-background rounded-xl border border-border p-6">
                <h2 className="text-lg font-semibold text-foreground mb-4">Quick actions</h2>
                <div className="space-y-3">
                  <Button className="w-full h-14 text-base gap-2 bg-primary hover:bg-primary/90" onClick={onCreateCourse}>
                    <Plus className="size-5" />
                    Create course
                  </Button>
                  <Button variant="outline" className="w-full h-14 text-base gap-2 border-2" onClick={onCreateProject}>
                    <Plus className="size-5" />
                    Create project
                  </Button>
                </div>
              </div>
            </section>

            <section className="bg-background rounded-xl border border-border p-6">
              <h2 className="text-lg font-semibold text-foreground mb-4">My courses</h2>
              {data.courses.length === 0 ? (
                <p className="text-sm text-muted-foreground py-8 text-center">No courses yet. Create a course to get started.</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {data.courses.map((course) => (
                    <div key={course.id} className="group p-5 rounded-xl border border-border bg-background hover:border-primary/50 hover:shadow-md transition-all cursor-pointer" onClick={() => onCourseClick?.(course.id)}>
                      <h3 className="text-base font-semibold text-foreground group-hover:text-primary transition-colors line-clamp-2">{course.name}</h3>
                      <p className="text-sm text-muted-foreground mt-1">{greetingName}</p>
                      <div className="flex items-center gap-2 mt-4">
                        <Badge variant="secondary" className="text-xs">Projects: {course.projectCount}</Badge>
                        <Badge variant="outline" className="text-xs">Students: {course.studentCount}</Badge>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="bg-background rounded-xl border border-border p-6">
              <h2 className="text-lg font-semibold text-foreground mb-4">Active projects</h2>
              {data.projects.length === 0 ? (
                <p className="text-sm text-muted-foreground py-8 text-center">No projects yet. Create a project to get started.</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {data.projects.map((project) => {
                    const progressPercent = project.totalGroups > 0 ? Math.round((project.activeGroups / project.totalGroups) * 100) : 0
                    return (
                      <div key={project.id} className="group p-5 rounded-xl border border-border bg-background hover:border-primary/50 hover:shadow-md transition-all cursor-pointer" onClick={() => onProjectClick(project.id)}>
                        <h3 className="text-base font-semibold text-foreground group-hover:text-primary transition-colors">{project.name}</h3>
                        <p className="text-sm text-muted-foreground mt-1">Course: {project.courseName}</p>
                        <div className="mt-4">
                          <div className="flex items-center justify-between text-sm mb-2">
                            <span className="text-muted-foreground">Active teams</span>
                            <span className="font-medium text-foreground">{project.activeGroups}/{project.totalGroups}</span>
                          </div>
                          <Progress value={progressPercent} className="h-2" />
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  )
}
