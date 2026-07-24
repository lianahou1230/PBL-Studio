"use client"

import { useState, useEffect } from "react"
import { ArrowLeft, User, Pin, ChevronRight, Megaphone, Calendar, AlertTriangle, CalendarDays } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { getCourseAnnouncements, getCourseDetail, markAnnouncementRead } from "@/lib/api-client"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog"
import {
  normalizeStudentProjectStatus,
  STUDENT_PROJECT_STATUS,
  type StudentProjectDisplayStatus,
} from "@/lib/ui-labels"

export interface CourseProject {
  id: string
  name: string
  status: StudentProjectDisplayStatus
  description: string
}

interface Announcement {
  id: string
  title: string
  content: string
  time: string
  isPinned: boolean
  isRead?: boolean
}

interface CourseData {
  id: string
  name: string
  teacher: string
  description: string
  startDate?: string
  endDate?: string
  announcements: Announcement[]
  projects: CourseProject[]
}

/** Format API dates (ISO or YYYY-MM-DD) as YYYY.MM.DD */
function formatCourseDate(dateStr: string | undefined): string {
  if (!dateStr) return ""
  return dateStr.slice(0, 10).replace(/-/g, ".")
}

function toDisplayStatus(status: string): StudentProjectDisplayStatus {
  return normalizeStudentProjectStatus(status) ?? STUDENT_PROJECT_STATUS.notStarted
}

const courseDetailData: Record<string, CourseData> = {
  "1": {
    id: "1",
    name: "ENGR 489: Senior Capstone Design",
    teacher: "Dr. Patel",
    description: "Year-long team-based capstone for mechanical and electrical engineering students. Teams move from problem framing through prototyping to a final design review with industry mentors.",
    announcements: [
      {
        id: "a1",
        title: "Design review next week",
        content: "Mid-semester design reviews run Tuesday and Wednesday in the MECH design studio. Each team gets 15 minutes — bring your latest CAD, test data, and risk register.",
        time: "Yesterday 10:00",
        isPinned: true,
      },
      {
        id: "a2",
        title: "Lab safety checklist",
        content: "Complete the lab safety checklist before using the fabrication shop this week. Goggles, closed-toe shoes, and signed waivers are required.",
        time: "3 days ago",
        isPinned: false,
      },
      {
        id: "a3",
        title: "Fabrication shop hours extended",
        content: "The shop stays open until 8 PM on Thursdays through the prototyping phase. Book your CNC slot on the course calendar.",
        time: "1 week ago",
        isPinned: false,
      },
    ],
    projects: [
      {
        id: "p1",
        name: "Autonomous Warehouse Rover",
        status: STUDENT_PROJECT_STATUS.inProgress,
        description: "SLAM-based mobile robot for inventory tracking in campus storage facilities",
      },
      {
        id: "p2",
        name: "Low-Cost Water Quality Monitor",
        status: STUDENT_PROJECT_STATUS.inProgress,
        description: "Field-deployable sensor node with LoRa backhaul for rural watershed monitoring",
      },
      {
        id: "p3",
        name: "Assistive Grip Exoskeleton",
        status: STUDENT_PROJECT_STATUS.notStarted,
        description: "Wearable device to support grip strength for occupational therapy patients",
      },
    ],
  },
  "2": {
    id: "2",
    name: "ECE 331: Embedded Systems Laboratory",
    teacher: "Prof. Nguyen",
    description: "Hands-on embedded systems course covering microcontrollers, RTOS concepts, sensor interfacing, and real-time control. Assessment is project-based with weekly lab milestones.",
    announcements: [
      {
        id: "a4",
        title: "Design review next week",
        content: "Firmware design reviews are Monday in ENG-204. Bring your architecture diagram, pin map, and unit test results.",
        time: "Today 09:00",
        isPinned: true,
      },
      {
        id: "a5",
        title: "Updated coding standards",
        content: "Follow MISRA-C style guidelines for all submitted firmware. A clang-tidy config is posted on the course site.",
        time: "2 days ago",
        isPinned: false,
      },
    ],
    projects: [
      {
        id: "p4",
        name: "RTOS Motor Controller",
        status: STUDENT_PROJECT_STATUS.inProgress,
        description: "Closed-loop BLDC motor control on STM32 with FreeRTOS task scheduling",
      },
      {
        id: "p5",
        name: "CAN Bus Sensor Gateway",
        status: STUDENT_PROJECT_STATUS.inProgress,
        description: "Multi-sensor data aggregator with CAN-FD logging for vehicle test benches",
      },
    ],
  },
  "3": {
    id: "3",
    name: "CS 464: Machine Learning Engineering",
    teacher: "Dr. Okonkwo",
    description: "Engineering-focused ML course: data pipelines, model training, evaluation, and deployment. Teams build end-to-end systems with reproducible experiments and peer critique.",
    announcements: [
      {
        id: "a6",
        title: "GPU allocation for training",
        content: "Submit GPU hour requests by Friday for next week's training runs. Each team is capped at 8 hours per day on the lab cluster.",
        time: "Today 08:30",
        isPinned: true,
      },
      {
        id: "a7",
        title: "Lab safety checklist",
        content: "Before accessing the GPU lab, confirm you have completed the data-center safety briefing and emergency exit walkthrough.",
        time: "Yesterday 14:00",
        isPinned: false,
      },
      {
        id: "a8",
        title: "Peer showcase opens Friday",
        content: "Publish your feasibility review block to the project showcase by Thursday night so other teams can leave feedback before the studio session.",
        time: "4 days ago",
        isPinned: false,
      },
    ],
    projects: [
      {
        id: "p6",
        name: "Defect Detection on PCB Imagery",
        status: STUDENT_PROJECT_STATUS.inProgress,
        description: "Convolutional classifier for solder-joint and trace defects on production line images",
      },
      {
        id: "p7",
        name: "Predictive Maintenance Pipeline",
        status: STUDENT_PROJECT_STATUS.notStarted,
        description: "Time-series model for bearing wear prediction from vibration sensor streams",
      },
      {
        id: "p8",
        name: "On-Device Speech Command Model",
        status: STUDENT_PROJECT_STATUS.notStarted,
        description: "Quantized keyword-spotting model for microcontroller deployment",
      },
    ],
  },
}

const rawAnnouncementsData: Announcement[] = [
  {
    id: "all-1",
    title: "Design review next week",
    content: `Mid-semester design reviews run Tuesday and Wednesday in the MECH design studio. Each team gets 15 minutes — bring your latest CAD, test data, and risk register.

Your review should cover:
1. Problem framing and updated requirements
2. Feasibility analysis and trade-off decisions
3. Prototype demo or simulation results
4. Test plan for the next sprint
5. Open risks and support needed from instructors

Book your slot on the course calendar by Friday. Late sign-ups may be moved to overflow sessions.`,
    time: "Yesterday 10:00",
    isPinned: true,
  },
  {
    id: "all-2",
    title: "Lab safety checklist",
    content: `Complete the lab safety checklist before using shared fabrication or GPU facilities this week.

Required before access:
- Signed safety waiver on file
- Completed online PPE training (Module 3)
- Buddy system arranged for after-hours shop use
- Emergency contact posted on your team board

Labs that fail inspection may be closed until issues are resolved. See the checklist on the course site.`,
    time: "Today 09:00",
    isPinned: true,
  },
  {
    id: "all-9",
    title: "GPU allocation for training",
    content: `GPU hour requests for next week are due Friday at 5 PM. Each team is capped at 8 hours per day on the lab cluster.

Cluster specs:
- 4× NVIDIA A100 (40 GB)
- 256 GB system RAM per node
- Shared NVMe scratch (clean up after jobs)
- PyTorch 2.x and CUDA 12 pre-installed

Submit requests via the course form. Include expected runtime and checkpoint storage needs. Non-course workloads are not permitted.`,
    time: "Today 14:00",
    isPinned: true,
  },
  {
    id: "all-10",
    title: "Final presentation schedule posted",
    content: `Final design presentations move to the week of April 28. Sessions run in ENG-101 and ENG-204.

Each team receives 20 minutes (15 present + 5 Q&A). Industry mentors will join Thursday afternoon.

Confirm your team slot and upload slides 24 hours before your session. Questions? Email the course TA.`,
    time: "Today 11:30",
    isPinned: true,
  },
  {
    id: "all-3",
    title: "Fabrication shop orientation",
    content: `New to the shop? Attend a 45-minute orientation this Wednesday at 2 PM in the MECH fabrication lab.

Topics:
1. Shop layout and tool checkout
2. CNC and laser cutter booking
3. Material storage and waste disposal
4. Buddy system for after-hours access

Closed-toe shoes required. Orientation is mandatory before independent shop access.`,
    time: "3 days ago",
    isPinned: false,
  },
  {
    id: "all-4",
    title: "Updated coding standards",
    content: `Firmware and embedded submissions must follow the updated MISRA-C style guide posted on the course site.

Key expectations:
1. No blocking calls in ISR context
2. Document public APIs with Doxygen comments
3. Conventional commit messages (feat/fix/docs)
4. clang-format and clang-tidy configs provided
5. Feature branches merged via pull request

Normalize your repos before the next milestone. TAs will review during lab hours.`,
    time: "2 days ago",
    isPinned: false,
  },
  {
    id: "all-5",
    title: "Peer showcase opens Friday",
    content: `Publish your feasibility review block to the project showcase by Thursday night so other teams can leave feedback before Friday's studio session.

Showcase tips:
- Include diagrams, not just bullet lists
- State assumptions and test evidence
- Respond to at least two peer teams before Monday

Unpublished work will not appear in peer feedback or analytics.`,
    time: "4 days ago",
    isPinned: false,
  },
  {
    id: "all-6",
    title: "Prototype milestone rubric",
    content: `The prototyping milestone is weighted 25% of your project grade. Rubric categories:

1. Functional prototype or validated simulation (35%)
2. Test methodology and results (25%)
3. Design iteration evidence (20%)
4. Team process and documentation (10%)
5. Studio presentation (10%)

Submit your test log and demo video link with the milestone. Extensions require instructor approval.`,
    time: "1 week ago",
    isPinned: false,
  },
  {
    id: "all-7",
    title: "Industry mentor office hours",
    content: `Industry mentors hold open office hours this month for capstone teams.

Available slots:
- Autonomous systems: Tuesdays 3–5 PM (virtual)
- Biomedical devices: Wednesdays 1–3 PM (ENG-302)
- ML deployment: Thursdays 10 AM–12 PM (virtual)

Sign up on the shared calendar. Come prepared with specific technical questions and your latest block diagram.`,
    time: "1 week ago",
    isPinned: false,
  },
  {
    id: "all-8",
    title: "TA office hours update",
    content: `In-person TA hours are Tuesday and Thursday 2–5 PM in ENG-302.

Post questions in the course discussion anytime — TAs aim to reply within 24 hours on weekdays.

Contacts:
- TA Martinez: teams 1–5, martinez_ta@university.edu
- TA Kim: teams 6–10, kim_ta@university.edu

For urgent lab access issues, email with [LAB] in the subject line.`,
    time: "2 weeks ago",
    isPinned: false,
  },
]

const allAnnouncementsData = [...rawAnnouncementsData].sort((a, b) => {
  if (a.isPinned && !b.isPinned) return -1
  if (!a.isPinned && b.isPinned) return 1
  return 0
})

interface CourseHomeProps {
  courseId: string
  onBack: () => void
  onProjectClick?: (project: CourseProject) => void
}

function AnnouncementListItem({
  announcement,
  isSelected,
  onClick,
  isRead = false,
}: {
  announcement: Announcement
  isSelected: boolean
  onClick: () => void
  isRead?: boolean
}) {
  return (
    <div
      className={`
        group flex flex-col gap-1.5 p-3 cursor-pointer transition-colors border-b border-border/30 last:border-b-0
        ${isSelected
          ? "bg-primary/10 border-l-2 border-l-primary"
          : announcement.isPinned
            ? "bg-amber-50/30 hover:bg-amber-50/50 dark:bg-amber-950/10 dark:hover:bg-amber-950/20"
            : "hover:bg-muted/50"
        }
      `}
      onClick={onClick}
      suppressHydrationWarning
    >
      <div className="flex items-center gap-2" suppressHydrationWarning>
        {!isRead && (
          <span className="size-2 rounded-full bg-blue-500 shrink-0" />
        )}
        {announcement.isPinned && (
          <Badge
            variant="secondary"
            className="text-[10px] h-4 px-1 bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-400 shrink-0"
            suppressHydrationWarning
          >
            <Pin className="size-2 mr-0.5" />
            <span suppressHydrationWarning>Pinned</span>
          </Badge>
        )}
        <h4
          className={`text-sm leading-tight truncate ${
            isSelected
              ? "font-semibold text-primary"
              : isRead
                ? "font-normal text-muted-foreground"
                : "font-semibold text-foreground"
          }`}
          suppressHydrationWarning
        >
          {announcement.title}
        </h4>
      </div>
      <span className="text-[11px] text-muted-foreground" suppressHydrationWarning>
        {announcement.time}
      </span>
    </div>
  )
}

function AnnouncementItem({
  announcement,
  onClick,
  isRead = false,
}: {
  announcement: Announcement
  onClick?: () => void
  isRead?: boolean
}) {
  const bgClass = announcement.isPinned
    ? "bg-amber-50/50 hover:bg-amber-100/70 active:bg-amber-100 dark:bg-amber-950/20 dark:hover:bg-amber-950/40 dark:active:bg-amber-950/50"
    : "hover:bg-muted/50 active:bg-muted/70"

  return (
    <div
      className={`group flex items-start justify-between gap-3 p-4 cursor-pointer transition-colors ${bgClass}`}
      onClick={onClick}
      suppressHydrationWarning
    >
      <div className="flex-1 min-w-0 space-y-1" suppressHydrationWarning>
        <div className="flex items-center gap-2 flex-wrap" suppressHydrationWarning>
          {!isRead && (
            <span className="size-2 rounded-full bg-blue-500 shrink-0" />
          )}
          {announcement.isPinned && (
            <Badge
              variant="secondary"
              className="text-[10px] h-5 px-1.5 bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-400 shrink-0"
              suppressHydrationWarning
            >
              <Pin className="size-2.5 mr-0.5" />
              <span suppressHydrationWarning>Pinned</span>
            </Badge>
          )}
          <h4
            className={`text-sm leading-tight truncate ${
              isRead
                ? "font-normal text-muted-foreground"
                : "font-semibold text-foreground"
            }`}
            suppressHydrationWarning
          >
            {announcement.title}
          </h4>
        </div>
        <p className="text-xs text-muted-foreground truncate leading-relaxed" suppressHydrationWarning>
          {announcement.content}
        </p>
      </div>
      <div className="flex items-center gap-2 shrink-0" suppressHydrationWarning>
        <span className="text-[11px] text-muted-foreground whitespace-nowrap" suppressHydrationWarning>
          {announcement.time}
        </span>
        <ChevronRight className="size-4 text-muted-foreground/50 group-hover:text-primary transition-colors" />
      </div>
    </div>
  )
}

function ProjectCard({ project, onClick }: { project: CourseProject; onClick?: () => void }) {
  const isActive = project.status === STUDENT_PROJECT_STATUS.inProgress
  const isCompleted = project.status === STUDENT_PROJECT_STATUS.completed

  return (
    <Card
      className="group cursor-pointer border border-border transition-all duration-200 hover:border-primary/30 hover:shadow-lg hover:-translate-y-1"
      onClick={onClick}
    >
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between gap-2">
          <CardTitle className="text-base font-semibold text-foreground leading-tight">
            {project.name}
          </CardTitle>
          <Badge
            variant={isActive ? "default" : "secondary"}
            className={
              isActive
                ? "bg-[oklch(0.65_0.2_145)] hover:bg-[oklch(0.6_0.2_145)] shrink-0"
                : isCompleted
                  ? "bg-muted text-muted-foreground shrink-0"
                  : "shrink-0"
            }
          >
            {project.status}
          </Badge>
        </div>
      </CardHeader>
      <CardContent>
        <p className="text-sm text-muted-foreground leading-relaxed line-clamp-2">
          {project.description}
        </p>
      </CardContent>
    </Card>
  )
}

export function CourseHome({ courseId, onBack, onProjectClick }: CourseHomeProps) {
  const fallbackCourse = courseDetailData[courseId]

  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [selectedAnnouncementId, setSelectedAnnouncementId] = useState<string | null>(null)
  const [course, setCourse] = useState<CourseData | null>(fallbackCourse ?? null)
  const [announcements, setAnnouncements] = useState<Announcement[]>(allAnnouncementsData)

  useEffect(() => {
    let active = true
    Promise.all([getCourseDetail(courseId), getCourseAnnouncements(courseId)])
      .then(([courseRes, announcementRes]) => {
        if (!active) return
        setCourse({
          id: courseRes.course.id,
          name: courseRes.course.name,
          teacher: courseRes.course.teacher,
          description: courseRes.course.description,
          startDate: courseRes.course.startDate,
          endDate: courseRes.course.endDate,
          projects: courseRes.course.projects.map((project) => ({
            ...project,
            status: toDisplayStatus(project.status),
          })),
          announcements: announcementRes.announcements,
        })
        setAnnouncements(announcementRes.announcements)
      })
      .catch(() => {
        // Keep mock data as a graceful fallback.
      })

    return () => {
      active = false
    }
  }, [courseId])

  const markAsRead = (announcementId: string) => {
    setAnnouncements((prev) =>
      prev.map((item) => (item.id === announcementId ? { ...item, isRead: true } : item)),
    )
    setCourse((prev) => {
      if (!prev) return prev
      return {
        ...prev,
        announcements: prev.announcements.map((item) =>
          item.id === announcementId ? { ...item, isRead: true } : item,
        ),
      }
    })
    markAnnouncementRead(courseId, announcementId).catch(() => {
      // ignore network errors; UI already optimistic
    })
  }

  const isRead = (announcementId: string) => {
    return Boolean(announcements.find((item) => item.id === announcementId)?.isRead)
  }

  const sortedAnnouncements = [...announcements].sort((a, b) => {
    if (a.isPinned && !b.isPinned) return -1
    if (!a.isPinned && b.isPinned) return 1
    return 0
  })
  const pinnedCount = sortedAnnouncements.filter((announcement) => announcement.isPinned).length
  const selectedAnnouncement = sortedAnnouncements.find(a => a.id === selectedAnnouncementId) || null

  const handleOpenDialog = (announcementId?: string) => {
    const targetId = announcementId || sortedAnnouncements[0]?.id || null
    setSelectedAnnouncementId(targetId)
    setIsDialogOpen(true)
    if (targetId) {
      markAsRead(targetId)
    }
  }

  const handleSelectAnnouncement = (announcementId: string) => {
    setSelectedAnnouncementId(announcementId)
    markAsRead(announcementId)
  }

  if (!course) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <p className="text-muted-foreground">Course not found</p>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-50 border-b border-border bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/80">
        <div className="mx-auto flex h-14 max-w-7xl items-center px-4 sm:px-6 lg:px-8">
          <Button
            variant="ghost"
            onClick={onBack}
            className="gap-2 text-muted-foreground hover:text-foreground hover:bg-secondary"
          >
            <ArrowLeft className="size-4" />
            Back to dashboard
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <div className="space-y-8">
          <section className="rounded-xl bg-gradient-to-br from-primary/5 via-card to-accent/5 p-6 sm:p-8 border border-border">
            <div className="space-y-4">
              <h1 className="text-2xl font-bold text-foreground sm:text-3xl text-balance">
                {course.name}
              </h1>
              <div className="flex items-center gap-4 flex-wrap text-muted-foreground">
                <div className="flex items-center gap-2">
                  <User className="size-4" />
                  <span>Instructor: {course.teacher}</span>
                </div>
                <div className="flex items-center gap-2">
                  <CalendarDays className="size-4" />
                  <span>
                    {course.startDate && course.endDate
                      ? `${formatCourseDate(course.startDate)} - ${formatCourseDate(course.endDate)}`
                      : "Not set"}
                  </span>
                </div>
              </div>
              <p className="text-muted-foreground leading-relaxed max-w-3xl">
                {course.description}
              </p>
            </div>
          </section>

          <section suppressHydrationWarning>
            <Card className="shadow-sm" suppressHydrationWarning>
              <CardHeader className="pb-3 border-b border-border/50" suppressHydrationWarning>
                <div className="flex items-center justify-between">
                  <CardTitle className="flex items-center gap-2 text-base font-semibold" suppressHydrationWarning>
                    <Megaphone className="size-4 text-primary" />
                    <span suppressHydrationWarning>Announcements</span>
                  </CardTitle>
                  <button
                    onClick={() => handleOpenDialog()}
                    className="text-xs text-primary hover:underline cursor-pointer flex items-center gap-1 font-medium"
                    suppressHydrationWarning
                  >
                    <span suppressHydrationWarning>View all ({sortedAnnouncements.length})</span>
                    <ChevronRight className="size-3.5" />
                  </button>
                </div>
              </CardHeader>

              <CardContent className="p-0" suppressHydrationWarning>
                {pinnedCount > 3 && (
                  <div
                    className="flex items-center gap-2 px-4 py-2.5 bg-amber-50 border-b border-amber-200 cursor-pointer hover:bg-amber-100 transition-colors dark:bg-amber-950/30 dark:border-amber-900/50 dark:hover:bg-amber-950/50"
                    onClick={() => handleOpenDialog()}
                    suppressHydrationWarning
                  >
                    <AlertTriangle className="size-4 text-amber-600 dark:text-amber-500 shrink-0" />
                    <p className="text-xs text-amber-700 dark:text-amber-400 leading-snug" suppressHydrationWarning>
                      There are <span className="font-semibold">{pinnedCount}</span> pinned announcements; only the first 3 show here. Open all announcements so you do not miss lab or review updates.
                    </p>
                    <ChevronRight className="size-4 text-amber-600 dark:text-amber-500 shrink-0 ml-auto" />
                  </div>
                )}

                <div className="divide-y divide-border/50" suppressHydrationWarning>
                  {sortedAnnouncements.slice(0, 3).map((announcement) => (
                    <AnnouncementItem
                      key={announcement.id}
                      announcement={announcement}
                      onClick={() => handleOpenDialog(announcement.id)}
                      isRead={isRead(announcement.id)}
                    />
                  ))}
                </div>
              </CardContent>
            </Card>
          </section>

          <section className="space-y-4">
            <h2 className="text-lg font-semibold text-foreground">Course projects</h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {course.projects.map((project) => (
                <ProjectCard
                  key={project.id}
                  project={project}
                  onClick={() => onProjectClick?.(project)}
                />
              ))}
            </div>
          </section>
        </div>
      </main>

      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent
          className="flex max-w-5xl h-[80vh] flex-col p-0 gap-0 overflow-hidden"
          suppressHydrationWarning
        >
          <DialogDescription className="sr-only">
            Course announcement details
          </DialogDescription>
          <div className="flex h-full min-h-0 min-w-0" suppressHydrationWarning>
            <div className="flex w-[35%] shrink-0 flex-col border-r border-border bg-muted/20" suppressHydrationWarning>
              <DialogHeader className="px-4 py-3 border-b border-border shrink-0" suppressHydrationWarning>
                <DialogTitle className="flex items-center gap-2 text-base" suppressHydrationWarning>
                  <Megaphone className="size-4 text-primary" />
                  <span suppressHydrationWarning>Announcements</span>
                </DialogTitle>
              </DialogHeader>

              <div className="flex-1 overflow-y-auto" suppressHydrationWarning>
                {sortedAnnouncements.map((announcement) => (
                  <AnnouncementListItem
                    key={announcement.id}
                    announcement={announcement}
                    isSelected={selectedAnnouncementId === announcement.id}
                    onClick={() => handleSelectAnnouncement(announcement.id)}
                    isRead={isRead(announcement.id)}
                  />
                ))}
              </div>
            </div>

            <div className="flex min-w-0 flex-1 flex-col" suppressHydrationWarning>
              {selectedAnnouncement ? (
                <>
                  <div className="shrink-0 border-b border-border px-6 py-4 pr-12" suppressHydrationWarning>
                    <div className="mb-2 flex items-center gap-2" suppressHydrationWarning>
                      {selectedAnnouncement.isPinned && (
                        <Badge
                          variant="secondary"
                          className="h-5 bg-amber-100 px-1.5 text-[10px] text-amber-700 dark:bg-amber-900/50 dark:text-amber-400"
                          suppressHydrationWarning
                        >
                          <Pin className="mr-0.5 size-2.5" />
                          <span suppressHydrationWarning>Pinned</span>
                        </Badge>
                      )}
                    </div>
                    <h2 className="mb-3 break-words text-xl font-bold text-foreground" suppressHydrationWarning>
                      {selectedAnnouncement.title}
                    </h2>
                    <div className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground" suppressHydrationWarning>
                      <div className="flex items-center gap-1.5" suppressHydrationWarning>
                        <User className="size-3.5 shrink-0" />
                        <span suppressHydrationWarning>{course.teacher}</span>
                      </div>
                      <div className="flex items-center gap-1.5" suppressHydrationWarning>
                        <Calendar className="size-3.5 shrink-0" />
                        <span suppressHydrationWarning>{selectedAnnouncement.time}</span>
                      </div>
                    </div>
                  </div>

                  <div className="min-h-0 min-w-0 flex-1 overflow-y-auto p-6" suppressHydrationWarning>
                    <div className="prose prose-sm max-w-none break-words" suppressHydrationWarning>
                      <p className="break-words whitespace-pre-wrap leading-relaxed text-foreground" suppressHydrationWarning>
                        {selectedAnnouncement.content}
                      </p>
                    </div>
                  </div>
                </>
              ) : (
                <div className="flex flex-1 items-center justify-center text-muted-foreground" suppressHydrationWarning>
                  <p suppressHydrationWarning>Select an announcement on the left to view details</p>
                </div>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
