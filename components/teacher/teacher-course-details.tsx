"use client"

import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Switch } from "@/components/ui/switch"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import {
  ChevronLeft,
  Megaphone,
  Pin,
  Save,
  Rocket,
  FolderKanban,
  Users,
  Clock,
  BookOpen,
  Sparkles,
  CalendarDays,
  Settings2,
  Plus,
  Trash2,
  Copy,
} from "lucide-react"
import { toast } from "sonner"
import type { Prisma } from "@prisma/client"
import { createTeacherAnnouncement, getTeacherCourseDetail, patchTeacherProjectStages, updateTeacherAnnouncementPin } from "@/lib/api-client"
import { LectureFileManager } from "@/components/teacher/lecture-file-manager"
import { ThinkingAnalysis } from "@/components/teacher/thinking-analysis"
import { parseSelfCheckItems, type SelfCheckItem } from "@/lib/self-check"
import {
  clearAnnouncementDraft,
  loadAnnouncementDraft,
  saveAnnouncementDraft,
} from "@/lib/announcement-draft"
interface TeacherCourseDetailsProps {
  courseId: string
  courseName?: string
  courseDescription?: string
  startDate?: string
  endDate?: string
  isNewCourse?: boolean
  onBack: () => void
  onProjectClick?: (projectId: string) => void
  onCreateProject?: (courseId: string) => void
}

type TeacherCourseProject = NonNullable<
  Awaited<ReturnType<typeof getTeacherCourseDetail>>["course"]
>["projects"][number]

type StageDraft = {
  id: string
  guideText: string
  exampleAssetUrl: string
  aiTutorEnabled: boolean
  selfCheckItems: SelfCheckItem[]
}

type CourseStudent = {
  id: string
  name: string
  email: string
  joinedAt: string
}

interface Announcement {
  id: string
  title: string
  content: string
  time: string
  isPinned: boolean
}

interface CourseProject {
  id: string
  name: string
  description: string
  groupCount: number
}

export function TeacherCourseDetails({ 
  courseId, 
  courseName, 
  courseDescription,
  startDate,
  endDate,
  isNewCourse = false, 
  onBack, 
  onProjectClick,
  onCreateProject,
}: TeacherCourseDetailsProps) {
  const [apiCourse, setApiCourse] = useState<Awaited<ReturnType<typeof getTeacherCourseDetail>>["course"] | null>(
    null,
  )

  useEffect(() => {
    let active = true
    getTeacherCourseDetail(courseId)
      .then(({ course }) => {
        if (!active) return
        setApiCourse(course)
        setAnnouncements(
          course.announcements.map((a) => ({
            id: a.id,
            title: a.title,
            content: a.content,
            time: new Date(a.createdAt).toLocaleString("en-US"),
            isPinned: a.isPinned,
          })),
        )
      })
      .catch(() => {
        toast.error("Failed to load course details")
      })
    return () => {
      active = false
    }
  }, [courseId])
  
  const [announcements, setAnnouncements] = useState<Announcement[]>([])
  
  const displayCourseName = apiCourse?.name ?? courseName ?? "Loading course"
  const displayCourseDescription = apiCourse?.description ?? courseDescription ?? ""
  const displayStudentCount = apiCourse?.studentCount ?? 0
  const displayProjectCount = apiCourse?.projects.length ?? 0
  const displayTeacherName = apiCourse?.teacherName ?? "Instructor"
  const displayInviteCode = apiCourse?.inviteCode ?? ""
  const displayStudents: CourseStudent[] = apiCourse?.students ?? []
  const displayProjects: CourseProject[] =
    apiCourse
      ? apiCourse.projects.map((p) => ({
          id: p.id,
          name: p.name,
          description: p.description,
          groupCount: p.groupCount,
        }))
      : []
  
  // Format date from YYYY-MM-DD to YYYY.MM.DD
  const formatDate = (dateStr: string | undefined): string => {
    if (!dateStr) return ""
    return dateStr.replace(/-/g, ".")
  }
  
  // Display date range from API or freshly created course props.
  const displayDateRange = apiCourse
    ? `${formatDate(apiCourse.startDate.slice(0, 10))} - ${formatDate(apiCourse.endDate.slice(0, 10))}`
    : startDate && endDate
      ? `${formatDate(startDate)} - ${formatDate(endDate)}`
      : "Not set"
  const [newTitle, setNewTitle] = useState("")
  const [newContent, setNewContent] = useState("")
  const [isPinned, setIsPinned] = useState(false)

  useEffect(() => {
    const draft = loadAnnouncementDraft(courseId)
    if (!draft) return
    setNewTitle(draft.title)
    setNewContent(draft.content)
    setIsPinned(draft.isPinned)
  }, [courseId])
  
  // Dialog state for viewing announcement details
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [selectedAnnouncement, setSelectedAnnouncement] = useState<Announcement | null>(null)

  const [stageEditorProject, setStageEditorProject] = useState<TeacherCourseProject | null>(null)
  const [stageDrafts, setStageDrafts] = useState<StageDraft[]>([])
  const [savingStages, setSavingStages] = useState(false)
  
  // Handle view announcement detail
  const handleViewAnnouncement = (announcement: Announcement) => {
    setSelectedAnnouncement(announcement)
    setIsDialogOpen(true)
  }

  const openStageEditor = (project: TeacherCourseProject) => {
    setStageEditorProject(project)
    setStageDrafts(
      project.stages.map((s) => ({
        id: s.id,
        guideText: s.guideText ?? "",
        exampleAssetUrl: s.exampleAssetUrl ?? "",
        aiTutorEnabled: s.aiTutorEnabled,
        selfCheckItems: parseSelfCheckItems((s as { selfCheckItems?: Prisma.JsonValue | null }).selfCheckItems),
      })),
    )
  }

  const addSelfCheckRow = (stageId: string) => {
    setStageDrafts((prev) =>
      prev.map((d) =>
        d.id !== stageId
          ? d
          : {
              ...d,
              selfCheckItems: [...d.selfCheckItems, { id: `sc-${Date.now()}`, label: "" }].slice(0, 12),
            },
      ),
    )
  }

  const removeSelfCheckRow = (stageId: string, itemId: string) => {
    setStageDrafts((prev) =>
      prev.map((d) =>
        d.id !== stageId ? d : { ...d, selfCheckItems: d.selfCheckItems.filter((item) => item.id !== itemId) },
      ),
    )
  }

  const updateSelfCheckLabel = (stageId: string, itemId: string, label: string) => {
    setStageDrafts((prev) =>
      prev.map((d) =>
        d.id !== stageId
          ? d
          : {
              ...d,
              selfCheckItems: d.selfCheckItems.map((item) => (item.id === itemId ? { ...item, label } : item)),
            },
      ),
    )
  }

  const updateStageDraft = (stageId: string, patch: Partial<Omit<StageDraft, "id">>) => {
    setStageDrafts((prev) => prev.map((d) => (d.id === stageId ? { ...d, ...patch } : d)))
  }

  const handleSaveProjectStages = async () => {
    if (!stageEditorProject) return
    try {
      setSavingStages(true)
      await patchTeacherProjectStages(stageEditorProject.id, {
        stages: stageDrafts.map((d) => {
          const items = d.selfCheckItems
            .map((item) => ({ id: item.id, label: item.label.trim() }))
            .filter((item) => item.label.length > 0)
          return {
            id: d.id,
            guideText: d.guideText.trim() ? d.guideText : null,
            exampleAssetUrl: d.exampleAssetUrl.trim() ? d.exampleAssetUrl : null,
            aiTutorEnabled: d.aiTutorEnabled,
            selfCheckItems: items.length > 0 ? items : null,
          }
        }),
      })
      const { course } = await getTeacherCourseDetail(courseId)
      setApiCourse(course)
      setAnnouncements(
        course.announcements.map((a) => ({
          id: a.id,
          title: a.title,
          content: a.content,
          time: new Date(a.createdAt).toLocaleString("en-US"),
          isPinned: a.isPinned,
        })),
      )
      setStageEditorProject(null)
      toast.success("Stage settings saved")
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Save failed")
    } finally {
      setSavingStages(false)
    }
  }

  const syncAnnouncementsFromCourse = (
    course: Awaited<ReturnType<typeof getTeacherCourseDetail>>["course"],
  ) => {
    setAnnouncements(
      course.announcements.map((a) => ({
        id: a.id,
        title: a.title,
        content: a.content,
        time: new Date(a.createdAt).toLocaleString("en-US"),
        isPinned: a.isPinned,
      })),
    )
  }

  const handlePublish = async () => {
    if (!newTitle.trim() || !newContent.trim()) {
      toast.error("Add both a title and body for the announcement")
      return
    }

    try {
      await createTeacherAnnouncement(courseId, {
        title: newTitle.trim(),
        content: newContent.trim(),
        isPinned,
      })
      const { course } = await getTeacherCourseDetail(courseId)
      setApiCourse(course)
      syncAnnouncementsFromCourse(course)
      setNewTitle("")
      setNewContent("")
      setIsPinned(false)
      clearAnnouncementDraft(courseId)
      toast.success("Announcement published")
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Publish failed")
    }
  }

  // Handle save draft
  const handleSaveDraft = () => {
    if (!newTitle.trim() && !newContent.trim()) {
      toast.error("Draft cannot be empty")
      return
    }
    saveAnnouncementDraft(courseId, {
      title: newTitle,
      content: newContent,
      isPinned,
    })
    toast.success("Draft saved")
  }

  // Handle toggle pin
  const handleTogglePin = async (id: string) => {
    const current = announcements.find((a) => a.id === id)
    if (!current) return
    const nextPinned = !current.isPinned
    const previous = announcements
    setAnnouncements((prev) => {
      const updated = prev.map((a) => (a.id === id ? { ...a, isPinned: nextPinned } : a))
      return updated.sort((a, b) => {
        if (a.isPinned && !b.isPinned) return -1
        if (!a.isPinned && b.isPinned) return 1
        return 0
      })
    })
    try {
      await updateTeacherAnnouncementPin(courseId, id, nextPinned)
      toast.success(nextPinned ? "Pinned" : "Unpinned")
    } catch (e) {
      setAnnouncements(previous)
      toast.error(e instanceof Error ? e.message : "Failed to update pin")
    }
  }

  const handleCopyInviteCode = () => {
    if (!displayInviteCode) return
    navigator.clipboard.writeText(displayInviteCode)
    toast.success("Course code copied to clipboard")
  }

  return (
    <div className="min-h-screen bg-[oklch(0.97_0.005_260)]" suppressHydrationWarning>
      {/* Header */}
      <header className="sticky top-0 z-50 bg-background/95 backdrop-blur-sm border-b border-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16 gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <Button
                variant="ghost"
                size="sm"
                onClick={onBack}
                className="gap-2 shrink-0 -ml-2 text-muted-foreground hover:text-foreground"
                suppressHydrationWarning
              >
                <ChevronLeft className="size-4" />
                <span suppressHydrationWarning>Back to instructor workspace</span>
              </Button>
              <div className="hidden sm:flex items-center gap-3 min-w-0">
                <div className="p-2 bg-primary/10 rounded-lg shrink-0">
                  <Sparkles className="size-5 text-primary" />
                </div>
                <span className="text-lg font-bold text-foreground" suppressHydrationWarning>PBL</span>
                <Badge variant="secondary" className="ml-1 shrink-0" suppressHydrationWarning>Course</Badge>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="space-y-8">
          {/* Course Hero Banner */}
          <section 
            className="bg-gradient-to-r from-primary/10 via-primary/5 to-accent/10 rounded-2xl border border-border p-8"
            suppressHydrationWarning
          >
            <div className="flex items-start gap-6" suppressHydrationWarning>
              <div className="p-4 bg-primary/20 rounded-xl shrink-0">
                <BookOpen className="size-10 text-primary" />
              </div>
              <div className="flex-1 min-w-0" suppressHydrationWarning>
                <h1 className="text-2xl font-bold text-foreground mb-2" suppressHydrationWarning>
                  {displayCourseName}
                </h1>
                <div className="flex items-center gap-3 mb-4 flex-wrap" suppressHydrationWarning>
                  <Badge variant="outline" className="text-sm px-3 py-1" suppressHydrationWarning>
                    Instructor: {displayTeacherName}
                  </Badge>
                  <Badge variant="outline" className="text-sm px-3 py-1 gap-1" suppressHydrationWarning>
                    <CalendarDays className="size-3.5" />
                    {displayDateRange}
                  </Badge>
                  <Badge variant="secondary" className="text-sm px-3 py-1 gap-1" suppressHydrationWarning>
                    <Users className="size-3.5" />
                    {displayStudentCount} students
                  </Badge>
                  <Badge variant="secondary" className="text-sm px-3 py-1 gap-1" suppressHydrationWarning>
                    <FolderKanban className="size-3.5" />
                    {displayProjectCount} projects
                  </Badge>
                  {displayInviteCode ? (
                    <div
                      className="inline-flex items-center gap-2 rounded-lg border border-dashed border-primary/30 bg-background/80 px-3 py-1.5"
                      suppressHydrationWarning
                    >
                      <span className="text-xs text-muted-foreground" suppressHydrationWarning>Course code</span>
                      <code className="font-mono text-sm font-semibold tracking-wide text-foreground" suppressHydrationWarning>
                        {displayInviteCode}
                      </code>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={handleCopyInviteCode}
                        className="h-7 px-2 gap-1 text-muted-foreground hover:text-foreground"
                        aria-label="Copy course code"
                        suppressHydrationWarning
                      >
                        <Copy className="size-3.5" />
                        <span className="text-xs" suppressHydrationWarning>Copy</span>
                      </Button>
                    </div>
                  ) : null}
                </div>
                <p className="text-muted-foreground leading-relaxed" suppressHydrationWarning>
                  {displayCourseDescription || "No course description yet. Add one when creating the course."}
                </p>
              </div>
            </div>
          </section>

          <section suppressHydrationWarning>
            <div className="flex items-center gap-2 mb-5" suppressHydrationWarning>
              <Users className="size-5 text-primary" />
              <h2 className="text-lg font-bold text-foreground" suppressHydrationWarning>
                Course students
              </h2>
            </div>

            <Card suppressHydrationWarning>
              <CardHeader className="pb-3" suppressHydrationWarning>
                <CardTitle className="text-base font-semibold flex items-center gap-2" suppressHydrationWarning>
                  Student roster
                  <Badge variant="secondary" className="text-xs" suppressHydrationWarning>
                    {displayStudents.length}
                  </Badge>
                </CardTitle>
              </CardHeader>
              <CardContent suppressHydrationWarning>
                {displayStudents.length > 0 ? (
                  <div className="space-y-2" suppressHydrationWarning>
                    {displayStudents.map((student) => (
                      <div
                        key={student.id}
                        className="flex items-center justify-between rounded-lg border border-border p-3"
                        suppressHydrationWarning
                      >
                        <div suppressHydrationWarning>
                          <p className="text-sm font-medium text-foreground" suppressHydrationWarning>
                            {student.name}
                          </p>
                          <p className="text-xs text-muted-foreground" suppressHydrationWarning>
                            {student.email}
                          </p>
                        </div>
                        <span className="text-xs text-muted-foreground" suppressHydrationWarning>
                          Joined {new Date(student.joinedAt).toLocaleDateString("en-US")}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="py-8 text-center text-sm text-muted-foreground" suppressHydrationWarning>
                    No students yet. Share the course code so they can enroll.
                  </div>
                )}
              </CardContent>
            </Card>
          </section>

          {/* Announcement Management Panel */}
          <section suppressHydrationWarning>
            <div className="flex items-center gap-2 mb-5" suppressHydrationWarning>
              <Megaphone className="size-5 text-primary" />
              <h2 className="text-lg font-bold text-foreground" suppressHydrationWarning>
                Course announcements
              </h2>
            </div>
            
            <div className="grid grid-cols-1 lg:grid-cols-5 gap-6" suppressHydrationWarning>
              {/* Left: Announcement History - 60% */}
              <div className="lg:col-span-3" suppressHydrationWarning>
                <Card className="h-full" suppressHydrationWarning>
                  <CardHeader className="pb-3" suppressHydrationWarning>
                    <CardTitle className="text-base font-semibold flex items-center gap-2" suppressHydrationWarning>
                      Published announcements
                      <Badge variant="secondary" className="text-xs" suppressHydrationWarning>
                        {announcements.length}
                      </Badge>
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="pt-0" suppressHydrationWarning>
                    <div className="max-h-[420px] overflow-y-auto pr-2 space-y-3 scrollbar-thin scrollbar-thumb-muted-foreground/20 scrollbar-track-transparent" suppressHydrationWarning>
                      {announcements.map((announcement) => (
                        <div 
                          key={announcement.id}
                          className="group p-4 rounded-lg border border-border bg-card cursor-pointer transition-all hover:bg-slate-50 dark:hover:bg-slate-900/50 hover:border-primary/30 hover:shadow-sm"
                          onClick={() => handleViewAnnouncement(announcement)}
                          suppressHydrationWarning
                        >
                          <div className="flex items-start justify-between gap-3" suppressHydrationWarning>
                            <div className="flex-1 min-w-0" suppressHydrationWarning>
                              <div className="flex items-center gap-2 mb-1.5 flex-wrap" suppressHydrationWarning>
                                <h4 className="font-semibold text-foreground text-sm group-hover:text-primary transition-colors" suppressHydrationWarning>
                                  {announcement.title}
                                </h4>
                                {announcement.isPinned && (
                                  <Badge className="text-[10px] h-5 px-1.5 gap-0.5 bg-amber-500 hover:bg-amber-500 text-white border-0" suppressHydrationWarning>
                                    <Pin className="size-3" />
                                    Pin
                                  </Badge>
                                )}
                              </div>
                              <p className="text-sm text-muted-foreground line-clamp-2 mb-2" suppressHydrationWarning>
                                {announcement.content}
                              </p>
                              <div className="flex items-center gap-1 text-xs text-muted-foreground" suppressHydrationWarning>
                                <Clock className="size-3" />
                                <span suppressHydrationWarning>{announcement.time}</span>
                              </div>
                            </div>
                            
                            {/* Pin Toggle Button */}
                            <Button
                              variant="ghost"
                              size="sm"
                              className={`h-8 px-2 text-xs gap-1 shrink-0 ${announcement.isPinned ? "text-amber-500" : "text-muted-foreground hover:text-amber-500"}`}
                              onClick={(e) => {
                                e.stopPropagation()
                                void handleTogglePin(announcement.id)
                              }}
                              suppressHydrationWarning
                            >
                              <Pin className="size-3.5" />
                              <span suppressHydrationWarning>{announcement.isPinned ? "Unpin" : "Pin"}</span>
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              </div>

              {/* Right: Publisher Form - 40% */}
              <div className="lg:col-span-2" suppressHydrationWarning>
                <Card className="shadow-md" suppressHydrationWarning>
                  <CardHeader className="pb-4" suppressHydrationWarning>
                    <CardTitle className="text-base font-semibold" suppressHydrationWarning>
                      New announcement
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4" suppressHydrationWarning>
                    <div suppressHydrationWarning>
                      <Input
                        placeholder="Enter title, e.g. Design review next week"
                        value={newTitle}
                        onChange={(e) => setNewTitle(e.target.value)}
                        className="h-11"
                        suppressHydrationWarning
                      />
                    </div>
                    <div suppressHydrationWarning>
                      <Textarea
                        placeholder="Lab hours, deadlines, safety requirements, or resource updates..."
                        value={newContent}
                        onChange={(e) => setNewContent(e.target.value)}
                        className="min-h-[120px] resize-none"
                        suppressHydrationWarning
                      />
                    </div>
                    <div className="flex items-center justify-between py-2 px-3 rounded-lg bg-muted/50" suppressHydrationWarning>
                      <div className="flex items-center gap-2" suppressHydrationWarning>
                        <Pin className="size-4 text-amber-500" />
                        <span className="text-sm text-foreground" suppressHydrationWarning>Pin this announcement</span>
                      </div>
                      <Switch
                        checked={isPinned}
                        onCheckedChange={setIsPinned}
                        suppressHydrationWarning
                      />
                    </div>
                    <div className="flex items-center gap-3 pt-2" suppressHydrationWarning>
                      <Button
                        variant="outline"
                        className="flex-1 gap-2"
                        onClick={handleSaveDraft}
                        suppressHydrationWarning
                      >
                        <Save className="size-4" />
                        <span suppressHydrationWarning>Save draft</span>
                      </Button>
                      <Button
                        className="flex-1 gap-2"
                        onClick={handlePublish}
                        suppressHydrationWarning
                      >
                        <Rocket className="size-4" />
                        <span suppressHydrationWarning>Publish</span>
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </div>
          </section>

          {/* Lecture Files (AI Knowledge Base) */}
          <LectureFileManager courseId={courseId} />

          {/* Thinking Analysis (AI-powered student evaluation) */}
          <ThinkingAnalysis courseId={courseId} />

          {/* Course Projects Section */}
          <section suppressHydrationWarning>
            <div className="flex items-center justify-between gap-2 mb-5" suppressHydrationWarning>
              <div className="flex items-center gap-2" suppressHydrationWarning>
                <FolderKanban className="size-5 text-primary" />
                <h2 className="text-lg font-bold text-foreground" suppressHydrationWarning>
                  Course projects
                </h2>
              </div>
              <Button className="gap-1.5" onClick={() => onCreateProject?.(courseId)} suppressHydrationWarning>
                <Rocket className="size-4" />
                Create project
              </Button>
            </div>
            
            {displayProjects.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5" suppressHydrationWarning>
                {displayProjects.map((project) => (
                  <Card 
                    key={project.id}
                    className="group cursor-pointer hover:shadow-lg hover:-translate-y-1 transition-all duration-200 overflow-hidden"
                    onClick={() => onProjectClick?.(project.id)}
                    suppressHydrationWarning
                  >
                    <CardContent className="p-5" suppressHydrationWarning>
                      <h3 className="font-semibold text-foreground group-hover:text-primary transition-colors line-clamp-1 mb-3" suppressHydrationWarning>
                        {project.name}
                      </h3>
                      <p className="text-sm text-muted-foreground line-clamp-2 mb-4" suppressHydrationWarning>
                        {project.description}
                      </p>
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground" suppressHydrationWarning>
                        <Users className="size-3.5" />
                        <span suppressHydrationWarning>{project.groupCount} teams</span>
                      </div>
                      {(() => {
                        const full = apiCourse?.projects.find((p) => p.id === project.id)
                        if (!full || full.stages.length === 0) return null
                        return (
                          <Button
                            variant="secondary"
                            size="sm"
                            className="mt-3 w-full gap-1.5"
                            onClick={(e) => {
                              e.stopPropagation()
                              openStageEditor(full)
                            }}
                            suppressHydrationWarning
                          >
                            <Settings2 className="size-3.5" />
                            Stage settings
                          </Button>
                        )
                      })()}
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : (
              <Card className="border-dashed" suppressHydrationWarning>
                <CardContent className="flex flex-col items-center justify-center py-12" suppressHydrationWarning>
                  <div className="p-4 bg-muted rounded-full mb-4" suppressHydrationWarning>
                    <FolderKanban className="size-10 text-muted-foreground/50" />
                  </div>
                  <h3 className="text-lg font-semibold text-foreground mb-2" suppressHydrationWarning>
                    No projects yet
                  </h3>
                  <p className="text-sm text-muted-foreground text-center max-w-sm" suppressHydrationWarning>
                    This course has no projects yet. Share the course code with students, then create a project for the studio.
                  </p>
                </CardContent>
              </Card>
            )}
          </section>
        </div>
      </main>

      {/* Announcement Detail Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-hidden flex flex-col" suppressHydrationWarning>
          <DialogHeader className="pb-4 border-b border-border" suppressHydrationWarning>
            <div className="flex items-center gap-3 flex-wrap" suppressHydrationWarning>
              <DialogTitle className="text-xl font-bold text-foreground" suppressHydrationWarning>
                {selectedAnnouncement?.title}
              </DialogTitle>
              {selectedAnnouncement?.isPinned && (
                <Badge className="text-xs h-5 px-2 gap-1 bg-amber-500 hover:bg-amber-500 text-white border-0" suppressHydrationWarning>
                  <Pin className="size-3" />
                  Pin
                </Badge>
              )}
            </div>
            <div className="flex items-center gap-1.5 text-sm text-muted-foreground mt-2" suppressHydrationWarning>
              <Clock className="size-4" />
              <span suppressHydrationWarning>Published: {selectedAnnouncement?.time}</span>
            </div>
          </DialogHeader>
          
          <div className="flex-1 overflow-y-auto py-6 px-1" suppressHydrationWarning>
            <div className="prose prose-sm dark:prose-invert max-w-none" suppressHydrationWarning>
              <div className="whitespace-pre-wrap text-foreground/90 leading-relaxed space-y-4" suppressHydrationWarning>
                {selectedAnnouncement?.content}
              </div>
            </div>
          </div>
          
          <DialogFooter className="pt-4 border-t border-border" suppressHydrationWarning>
            <Button 
              onClick={() => setIsDialogOpen(false)}
              className="px-6"
              suppressHydrationWarning
            >
              Got it
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={stageEditorProject !== null}
        onOpenChange={(open) => {
          if (!open) setStageEditorProject(null)
        }}
      >
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-hidden flex flex-col" suppressHydrationWarning>
          <DialogHeader suppressHydrationWarning>
            <DialogTitle className="flex items-center gap-2 text-lg" suppressHydrationWarning>
              <Settings2 className="size-5" />
              Project stage settings
            </DialogTitle>
            <p className="text-sm text-muted-foreground pt-0.5" suppressHydrationWarning>
              {stageEditorProject?.name}
            </p>
          </DialogHeader>
          <div className="flex-1 overflow-y-auto space-y-5 py-1 pr-1" suppressHydrationWarning>
            {stageEditorProject?.stages.map((stage, i) => {
              const draft = stageDrafts[i]
              if (!draft || draft.id !== stage.id) return null
              return (
                <Card key={stage.id} suppressHydrationWarning>
                  <CardHeader className="py-3 pb-2" suppressHydrationWarning>
                    <CardTitle className="text-sm font-semibold" suppressHydrationWarning>
                      Stage {i + 1}: {stage.name}
                    </CardTitle>
                    {stage.description ? (
                      <p className="text-xs text-muted-foreground font-normal leading-relaxed" suppressHydrationWarning>
                        {stage.description}
                      </p>
                    ) : null}
                  </CardHeader>
                  <CardContent className="space-y-3 pt-0" suppressHydrationWarning>
                    <div suppressHydrationWarning>
                      <span className="text-xs text-muted-foreground">Guidance</span>
                      <Textarea
                        className="mt-1.5 min-h-[72px] text-sm"
                        value={draft.guideText}
                        onChange={(e) => updateStageDraft(stage.id, { guideText: e.target.value })}
                        suppressHydrationWarning
                      />
                    </div>
                    <div suppressHydrationWarning>
                      <span className="text-xs text-muted-foreground">Example resource URL</span>
                      <Input
                        className="mt-1.5 h-9 text-sm"
                        placeholder="https://..."
                        value={draft.exampleAssetUrl}
                        onChange={(e) => updateStageDraft(stage.id, { exampleAssetUrl: e.target.value })}
                        suppressHydrationWarning
                      />
                    </div>
                    <div
                      className="flex items-center justify-between rounded-lg border border-border px-3 py-2.5"
                      suppressHydrationWarning
                    >
                      <span className="text-sm" suppressHydrationWarning>
                        Enable AI Tutor
                      </span>
                      <Switch
                        checked={draft.aiTutorEnabled}
                        onCheckedChange={(v) => updateStageDraft(stage.id, { aiTutorEnabled: v })}
                        suppressHydrationWarning
                      />
                    </div>
                    <div className="rounded-lg border border-dashed border-primary/30 bg-primary/5 p-3 space-y-2" suppressHydrationWarning>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-foreground">Stage self-check list (optional)</span>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-7 gap-1 text-xs"
                          disabled={draft.selfCheckItems.length >= 12}
                          onClick={() => addSelfCheckRow(stage.id)}
                          suppressHydrationWarning
                        >
                          <Plus className="size-3.5" />
                          Add item
                        </Button>
                      </div>
                      <p className="text-[11px] text-muted-foreground leading-snug" suppressHydrationWarning>
                        Students will see checkboxes and notes for formative self-assessment (leave empty to hide this section).
                      </p>
                      {draft.selfCheckItems.length === 0 ? (
                        <p className="text-xs text-muted-foreground py-1" suppressHydrationWarning>
                          No self-check items.
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {draft.selfCheckItems.map((item, idx) => (
                            <div key={item.id} className="flex items-center gap-2" suppressHydrationWarning>
                              <span className="text-[10px] text-muted-foreground w-5 shrink-0">{idx + 1}.</span>
                              <Input
                                className="h-8 text-sm flex-1"
                                placeholder="e.g. Defined the problem this stage should solve"
                                value={item.label}
                                onChange={(e) => updateSelfCheckLabel(stage.id, item.id, e.target.value)}
                                suppressHydrationWarning
                              />
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="size-8 shrink-0 text-muted-foreground"
                                onClick={() => removeSelfCheckRow(stage.id, item.id)}
                                aria-label="Delete self-check item"
                                suppressHydrationWarning
                              >
                                <Trash2 className="size-3.5" />
                              </Button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              )
            })}
          </div>
          <DialogFooter className="gap-2 border-t border-border pt-4" suppressHydrationWarning>
            <Button
              variant="outline"
              onClick={() => setStageEditorProject(null)}
              disabled={savingStages}
              suppressHydrationWarning
            >
              Cancel
            </Button>
            <Button onClick={handleSaveProjectStages} disabled={savingStages} suppressHydrationWarning>
              {savingStages ? "Saving…" : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
