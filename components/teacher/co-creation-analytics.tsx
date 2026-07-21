"use client"

import { useEffect, useMemo, useState } from "react"
import type React from "react"
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, FileText, Flame, MessageSquare, Star, ThumbsUp, Users } from "lucide-react"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { getTeacherAnalytics, type TeacherAnalyticsData } from "@/lib/api-client"
import { toast } from "sonner"

interface CoCreationAnalyticsProps {
  onBack: () => void
  onGoToGroupWorkspace?: (groupId: string) => void
}

const ITEMS_PER_PAGE = 10
type SortDirection = "asc" | "desc" | null
type ContentSortKey = "likes" | "comments"
type StudentSortKey = "comments" | "replies" | "likesGiven" | "likes"

const getRankStyle = (rank: number) => {
  if (rank === 1) return "bg-amber-100 text-amber-700 font-bold"
  if (rank === 2) return "bg-slate-200 text-slate-600 font-bold"
  if (rank === 3) return "bg-orange-100 text-orange-600 font-bold"
  return "bg-muted text-muted-foreground"
}

export function CoCreationAnalytics({ onBack, onGoToGroupWorkspace }: CoCreationAnalyticsProps) {
  const [data, setData] = useState<TeacherAnalyticsData | null>(null)
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<"content" | "student">("content")
  const [courseId, setCourseId] = useState("all")
  const [projectId, setProjectId] = useState("all")
  const [stageId, setStageId] = useState("all")
  const [contentPage, setContentPage] = useState(1)
  const [studentPage, setStudentPage] = useState(1)
  const [contentSortKey, setContentSortKey] = useState<ContentSortKey | null>(null)
  const [contentSortDir, setContentSortDir] = useState<SortDirection>(null)
  const [studentSortKey, setStudentSortKey] = useState<StudentSortKey | null>(null)
  const [studentSortDir, setStudentSortDir] = useState<SortDirection>(null)

  const loadData = async () => {
    setLoading(true)
    try {
      setData(
        await getTeacherAnalytics({
          courseId: courseId === "all" ? undefined : courseId,
          projectId: projectId === "all" ? undefined : projectId,
          stageId: stageId === "all" ? undefined : stageId,
        }),
      )
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to load showcase analytics")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadData()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courseId, projectId, stageId])

  const visibleProjects = useMemo(
    () => data?.filters.projects.filter((project) => courseId === "all" || project.courseId === courseId) ?? [],
    [courseId, data?.filters.projects],
  )

  const toggleContentSort = (key: ContentSortKey) => {
    if (contentSortKey === key) {
      if (contentSortDir === "desc") setContentSortDir("asc")
      else if (contentSortDir === "asc") {
        setContentSortKey(null)
        setContentSortDir(null)
      } else setContentSortDir("desc")
    } else {
      setContentSortKey(key)
      setContentSortDir("desc")
    }
    setContentPage(1)
  }

  const toggleStudentSort = (key: StudentSortKey) => {
    if (studentSortKey === key) {
      if (studentSortDir === "desc") setStudentSortDir("asc")
      else if (studentSortDir === "asc") {
        setStudentSortKey(null)
        setStudentSortDir(null)
      } else setStudentSortDir("desc")
    } else {
      setStudentSortKey(key)
      setStudentSortDir("desc")
    }
    setStudentPage(1)
  }

  const sortedContent = [...(data?.contentLeaderboard ?? [])].sort((a, b) => {
    if (!contentSortKey || !contentSortDir) return 0
    return (a[contentSortKey] - b[contentSortKey]) * (contentSortDir === "desc" ? -1 : 1)
  })
  const sortedStudents = [...(data?.studentLeaderboard ?? [])].sort((a, b) => {
    if (!studentSortKey || !studentSortDir) return 0
    return (a[studentSortKey] - b[studentSortKey]) * (studentSortDir === "desc" ? -1 : 1)
  })
  const totalContentPages = Math.max(1, Math.ceil(sortedContent.length / ITEMS_PER_PAGE))
  const totalStudentPages = Math.max(1, Math.ceil(sortedStudents.length / ITEMS_PER_PAGE))
  const paginatedContent = sortedContent.slice((contentPage - 1) * ITEMS_PER_PAGE, contentPage * ITEMS_PER_PAGE)
  const paginatedStudents = sortedStudents.slice((studentPage - 1) * ITEMS_PER_PAGE, studentPage * ITEMS_PER_PAGE)

  const renderSortIcon = (key: string, currentKey: string | null, currentDir: SortDirection) => {
    if (currentKey !== key) return <ArrowUpDown className="size-3.5 ml-1 opacity-50" />
    if (currentDir === "desc") return <ArrowDown className="size-3.5 ml-1" />
    if (currentDir === "asc") return <ArrowUp className="size-3.5 ml-1" />
    return <ArrowUpDown className="size-3.5 ml-1 opacity-50" />
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-50 bg-background/95 backdrop-blur-sm border-b border-border">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-1 py-3 sm:py-0 sm:h-16 sm:justify-center">
            <Button variant="ghost" size="sm" onClick={onBack} className="w-fit gap-1.5 text-muted-foreground hover:text-foreground -ml-2">
              <ChevronLeft className="size-4" />
              Back to instructor workspace
            </Button>
            <div className="sm:hidden">
              <h1 className="text-lg font-bold text-foreground">Showcase analytics</h1>
            </div>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <div className="mb-6 hidden sm:block">
          <h1 className="text-2xl font-bold text-foreground mb-1">Showcase analytics</h1>
          <p className="text-muted-foreground">Peer showcase analytics across your courses and projects</p>
        </div>
        <p className="text-muted-foreground mb-6 sm:hidden">Peer showcase analytics across your courses and projects</p>

        <div className="bg-muted/30 rounded-xl border border-border p-4 mb-6">
          <div className="flex items-center gap-3 flex-wrap">
            <Select value={courseId} onValueChange={(value) => { setCourseId(value); setProjectId("all"); setStageId("all") }}>
              <SelectTrigger className="w-[180px] bg-background"><SelectValue placeholder="All courses" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All courses</SelectItem>
                {data?.filters.courses.map((course) => <SelectItem key={course.id} value={course.id}>{course.name}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={projectId} onValueChange={(value) => { setProjectId(value); setStageId("all") }}>
              <SelectTrigger className="w-[180px] bg-background"><SelectValue placeholder="All projects" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All projects</SelectItem>
                {visibleProjects.map((project) => <SelectItem key={project.id} value={project.id}>{project.name}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={stageId} onValueChange={setStageId}>
              <SelectTrigger className="w-[160px] bg-background"><SelectValue placeholder="All stages" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All stages</SelectItem>
                {data?.filters.stages.map((stage) => <SelectItem key={stage.id} value={stage.id}>{stage.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>

        {loading || !data ? (
          <div className="py-20 text-center text-muted-foreground">{loading ? "Loading showcase analytics..." : "No analytics data"}</div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
              <MetricCard label="Published works" value={data.overview.publishedCount} icon={<FileText className="size-4 text-blue-600" />} />
              <MetricCard label="Total likes" value={data.overview.totalLikes} icon={<ThumbsUp className="size-4 text-rose-600" />} />
              <MetricCard label="Total comments" value={data.overview.totalComments} icon={<MessageSquare className="size-4 text-amber-600" />} />
              <MetricCard label="Active students" value={data.overview.activeStudents} icon={<Users className="size-4 text-emerald-600" />} />
            </div>

            <div className="bg-background rounded-xl border border-border shadow-sm overflow-hidden">
              <div className="flex border-b border-border">
                <button onClick={() => setActiveTab("content")} className={`flex-1 flex items-center justify-center gap-2 px-6 py-4 text-sm font-medium transition-colors ${activeTab === "content" ? "bg-primary/5 text-primary border-b-2 border-primary -mb-px" : "text-muted-foreground hover:text-foreground hover:bg-muted/50"}`}>
                  <Flame className="size-4" />
                  Top content
                </button>
                <button onClick={() => setActiveTab("student")} className={`flex-1 flex items-center justify-center gap-2 px-6 py-4 text-sm font-medium transition-colors ${activeTab === "student" ? "bg-primary/5 text-primary border-b-2 border-primary -mb-px" : "text-muted-foreground hover:text-foreground hover:bg-muted/50"}`}>
                  <Star className="size-4" />
                  Active students
                </button>
              </div>

              {activeTab === "content" ? (
                <>
                  <div className="max-h-[500px] overflow-y-auto">
                    <Table>
                      <TableHeader className="sticky top-0 z-10 bg-background shadow-sm">
                        <TableRow>
                          <TableHead className="w-[60px]">Rank</TableHead>
                          <TableHead>Course</TableHead>
                          <TableHead>Project</TableHead>
                          <TableHead className="w-[140px]">Team</TableHead>
                          <TableHead className="w-[120px]">Stage</TableHead>
                          <TableHead className="w-[90px] text-center cursor-pointer" onClick={() => toggleContentSort("likes")}>
                            <span className="flex items-center justify-center">Likes{renderSortIcon("likes", contentSortKey, contentSortDir)}</span>
                          </TableHead>
                          <TableHead className="w-[90px] text-center cursor-pointer" onClick={() => toggleContentSort("comments")}>
                            <span className="flex items-center justify-center">Comments{renderSortIcon("comments", contentSortKey, contentSortDir)}</span>
                          </TableHead>
                          <TableHead className="w-[100px] text-right">Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {paginatedContent.length === 0 ? (
                          <TableRow><TableCell colSpan={8} className="text-center text-muted-foreground py-8">No published works</TableCell></TableRow>
                        ) : paginatedContent.map((item) => (
                          <TableRow key={item.id} className="hover:bg-muted/30">
                            <TableCell><span className={`inline-flex items-center justify-center size-7 rounded-full text-xs ${getRankStyle(item.rank)}`}>{item.rank}</span></TableCell>
                            <TableCell><span className="text-sm text-foreground">{item.course}</span></TableCell>
                            <TableCell><span className="font-medium text-foreground">{item.project}</span></TableCell>
                            <TableCell><Badge variant="secondary" className="text-xs">{item.group}</Badge></TableCell>
                            <TableCell><span className="text-sm text-muted-foreground">{item.phase}</span></TableCell>
                            <TableCell className="text-center">{item.likes}</TableCell>
                            <TableCell className="text-center">{item.comments}</TableCell>
                            <TableCell className="text-right">
                              <Button variant="link" size="sm" className="text-primary h-auto p-0 gap-1" onClick={() => onGoToGroupWorkspace?.(item.groupId)}>
                                View team<ChevronRight className="size-3.5" />
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                  <Pagination page={contentPage} totalPages={totalContentPages} totalItems={sortedContent.length} onPageChange={setContentPage} />
                </>
              ) : (
                <>
                  <div className="max-h-[500px] overflow-y-auto">
                    <Table>
                      <TableHeader className="sticky top-0 z-10 bg-background shadow-sm">
                        <TableRow>
                          <TableHead className="w-[60px]">Rank</TableHead>
                          <TableHead>Student</TableHead>
                          <TableHead className="w-[140px]">Team</TableHead>
                          <TableHead className="w-[90px] text-center cursor-pointer" onClick={() => toggleStudentSort("comments")}>Comments{renderSortIcon("comments", studentSortKey, studentSortDir)}</TableHead>
                          <TableHead className="w-[90px] text-center cursor-pointer" onClick={() => toggleStudentSort("replies")}>Replies{renderSortIcon("replies", studentSortKey, studentSortDir)}</TableHead>
                          <TableHead className="w-[90px] text-center cursor-pointer" onClick={() => toggleStudentSort("likesGiven")}>Likes given{renderSortIcon("likesGiven", studentSortKey, studentSortDir)}</TableHead>
                          <TableHead className="w-[90px] text-center cursor-pointer" onClick={() => toggleStudentSort("likes")}>Likes received{renderSortIcon("likes", studentSortKey, studentSortDir)}</TableHead>
                          <TableHead className="w-[100px] text-right">Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {paginatedStudents.length === 0 ? (
                          <TableRow><TableCell colSpan={8} className="text-center text-muted-foreground py-8">No active student data</TableCell></TableRow>
                        ) : paginatedStudents.map((student) => (
                          <TableRow key={student.id} className="hover:bg-muted/30">
                            <TableCell><span className={`inline-flex items-center justify-center size-7 rounded-full text-xs ${getRankStyle(student.rank)}`}>{student.rank}</span></TableCell>
                            <TableCell>
                              <div className="flex items-center gap-2.5">
                                <Avatar className="size-8"><AvatarFallback className="bg-primary/10 text-primary text-xs">{student.name.charAt(0)}</AvatarFallback></Avatar>
                                <span className="font-medium text-foreground">{student.name}</span>
                              </div>
                            </TableCell>
                            <TableCell><Badge variant="secondary" className="text-xs">{student.group}</Badge></TableCell>
                            <TableCell className="text-center">{student.comments}</TableCell>
                            <TableCell className="text-center">{student.replies}</TableCell>
                            <TableCell className="text-center">{student.likesGiven}</TableCell>
                            <TableCell className="text-center">
                              <span className="inline-flex items-center justify-center gap-1 text-rose-600">
                                <ThumbsUp className="size-3.5" />
                                {student.likes}
                              </span>
                            </TableCell>
                            <TableCell className="text-right">
                              <Button variant="link" size="sm" className="text-primary h-auto p-0 gap-1" disabled={!student.groupId} onClick={() => onGoToGroupWorkspace?.(student.groupId)}>
                                View team<ChevronRight className="size-3.5" />
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                  <Pagination page={studentPage} totalPages={totalStudentPages} totalItems={sortedStudents.length} onPageChange={setStudentPage} />
                </>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  )
}

function MetricCard({ label, value, icon }: { label: string; value: number; icon: React.ReactNode }) {
  return (
    <div className="bg-background rounded-xl border border-border p-5 shadow-sm">
      <div className="flex items-center justify-between mb-3">
        <span className="text-sm text-muted-foreground">{label}</span>
        <div className="p-2 bg-muted rounded-lg">{icon}</div>
      </div>
      <span className="text-3xl font-bold text-foreground">{value}</span>
    </div>
  )
}

function Pagination({ page, totalPages, totalItems, onPageChange }: { page: number; totalPages: number; totalItems: number; onPageChange: (page: number) => void }) {
  return (
    <div className="flex items-center justify-between px-6 py-4 border-t border-border bg-muted/20">
      <span className="text-sm text-muted-foreground">{totalItems} records</span>
      <div className="flex items-center gap-1">
        <Button variant="outline" size="sm" onClick={() => onPageChange(1)} disabled={page === 1} className="h-8 w-8 p-0"><ChevronsLeft className="size-4" /></Button>
        <Button variant="outline" size="sm" onClick={() => onPageChange(Math.max(1, page - 1))} disabled={page === 1} className="h-8 px-3"><ChevronLeft className="size-4" />Previous</Button>
        <span className="px-3 text-sm text-foreground">{page} / {totalPages}</span>
        <Button variant="outline" size="sm" onClick={() => onPageChange(Math.min(totalPages, page + 1))} disabled={page === totalPages} className="h-8 px-3">Next<ChevronRight className="size-4" /></Button>
        <Button variant="outline" size="sm" onClick={() => onPageChange(totalPages)} disabled={page === totalPages} className="h-8 w-8 p-0"><ChevronsRight className="size-4" /></Button>
      </div>
    </div>
  )
}
