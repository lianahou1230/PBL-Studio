import type { CollabHealthLabel, StudentProjectDisplayStatus } from "@/lib/ui-labels"

export type ApiSuccess<T> = {
  success: true
  data: T
}

export type ApiFailure = {
  success: false
  error?: { message?: string }
}

type ApiResponse<T> = ApiSuccess<T> | ApiFailure

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  })
  const rawText = await response.text()
  let payload: ApiResponse<T> | null = null

  if (rawText.trim().length > 0) {
    try {
      payload = JSON.parse(rawText) as ApiResponse<T>
    } catch {
      // Keep payload as null and fall back to HTTP-level error handling below.
    }
  }

  if (!response.ok) {
    const message =
      payload && !payload.success
        ? payload.error?.message || "Something went wrong"
        : `Something went wrong (HTTP ${response.status})`
    throw new Error(message)
  }

  if (!payload || !payload.success) {
    throw new Error(
      payload && !payload.success ? payload.error?.message || "Something went wrong" : "Unexpected server response",
    )
  }
  return payload.data
}

export type LoginResponse = {
  user: {
    id: string
    name: string
    email: string
    role: "student" | "teacher"
  }
}

export async function login(payload: { email: string; password: string; role: "student" | "teacher" }) {
  return request<LoginResponse>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify(payload),
  })
}

export async function register(payload: {
  email: string
  password: string
  role: "student" | "teacher"
  name: string
}) {
  return request<LoginResponse>("/api/auth/register", {
    method: "POST",
    body: JSON.stringify(payload),
  })
}

export async function getMe() {
  return request<LoginResponse>("/api/auth/me")
}

export async function getMyCourses() {
  return request<{
    courses: Array<{
      id: string
      name: string
      teacher: string
    }>
  }>("/api/me/courses")
}

export async function getMyProjects() {
  return request<{
    projects: Array<{
      id: string
      name: string
      description: string
      status: "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED"
      courseId: string
      courseName: string
      groupName: string | null
      currentStage: string | null
      updatedAtText: string | null
      studentStatus: StudentProjectDisplayStatus | null
    }>
  }>("/api/me/projects")
}

export async function getCourseDetail(courseId: string) {
  return request<{
    course: {
      id: string
      name: string
      teacher: string
      description: string
      startDate: string
      endDate: string
      projects: Array<{
        id: string
        name: string
        description: string
        status: StudentProjectDisplayStatus
      }>
    }
  }>(`/api/courses/${courseId}`)
}

export async function getProjectDetail(projectId: string) {
  return request<{
    project: {
      id: string
      name: string
      description: string
      timeline: string
      goal: string
      background: string
      maxGroupSize: number
      status: "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED"
      stages: Array<{ id: string; name: string; description: string | null; order: number }>
    }
  }>(`/api/projects/${projectId}`)
}

export async function getCourseAnnouncements(courseId: string) {
  return request<{
    announcements: Array<{
      id: string
      title: string
      content: string
      time: string
      isPinned: boolean
      isRead: boolean
    }>
  }>(`/api/courses/${courseId}/announcements`)
}

export async function markAnnouncementRead(courseId: string, announcementId: string) {
  return request<{ read: true }>(
    `/api/courses/${courseId}/announcements/${announcementId}/read`,
    { method: "POST" },
  )
}

export async function createTeacherCourse(payload: {
  name: string
  description: string
  startDate: string
  endDate: string
}) {
  return request<{
    course: {
      id: string
      name: string
      inviteCode: string
    }
  }>("/api/teacher/courses", {
    method: "POST",
    body: JSON.stringify(payload),
  })
}

export async function getTeacherCourses() {
  return request<{
    courses: Array<{
      id: string
      name: string
      inviteCode: string
      studentCount: number
      projectCount: number
    }>
  }>("/api/teacher/courses")
}

export async function createTeacherProject(payload: {
  courseId: string
  name: string
  description: string
  startDate: string
  endDate: string
  maxGroupSize: number
  stages: Array<{
    name: string
    description?: string
    guideText?: string
    exampleAssetUrl?: string
    aiTutorEnabled?: boolean
  }>
}) {
  return request<{
    project: {
      id: string
      name: string
    }
  }>("/api/teacher/projects", {
    method: "POST",
    body: JSON.stringify(payload),
  })
}

export async function uploadFile(file: File) {
  const formData = new FormData()
  formData.append("file", file)
  const response = await fetch("/api/uploads", {
    method: "POST",
    body: formData,
  })
  const payload = await response.json().catch(() => null)
  if (!response.ok || !payload?.success) {
    throw new Error(payload?.error?.message || "Upload failed")
  }
  return payload.data as {
    upload: {
      id: string
      url: string
      mimeType: string
      size: number
      originalName: string
    }
  }
}

export async function getTeacherProjects() {
  return request<{
    projects: Array<{
      id: string
      name: string
      status: "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED"
      courseId: string
      courseName: string
      totalGroups: number
    }>
  }>("/api/teacher/projects")
}

export type TeacherPendingReminder = {
  id: string
  type: "mention" | "reply"
  title: string
  message: string
  time: string
  projectId: string
  groupId: string
  projectName: string
  groupName: string
  source: string | null
}

export type TeacherDashboardRiskItem = {
  id: string
  type: "system" | "help"
  message: string
  time: string
  priority: "danger" | "warning"
  projectId: string
  groupId: string
  projectName: string
  groupName: string
  updateStatusLabel: string
  lastUpdateDays: number | null
}

export type TeacherDashboardData = {
  stats: Array<{ label: string; value: string; kind: string }>
  analyticsPreview: { popularStageName: string; mostActiveStudent: string }
  /** Top at-risk teams (legacy alerts shape) */
  alerts: Array<{
    id: string
    type: "system" | "help"
    message: string
    time: string
    priority: "danger" | "warning"
    projectId?: string
    groupId?: string
  }>
  /** Unread reminders: student @instructor, replies to instructor */
  pendingReminders: TeacherPendingReminder[]
  /** At-risk + slow teams, sorted: danger first, then by days since update desc */
  riskQueue: TeacherDashboardRiskItem[]
  courses: Array<{ id: string; name: string; projectCount: number; studentCount: number }>
  projects: Array<{ id: string; name: string; courseName: string; totalGroups: number; activeGroups: number }>
}

export async function getTeacherDashboard() {
  return request<TeacherDashboardData>("/api/teacher/dashboard")
}

export async function markTeacherReminderRead(notificationId: string) {
  return request<{ read: boolean }>(`/api/teacher/reminders/${notificationId}/read`, {
    method: "POST",
  })
}

export type GroupCollaborationHealth = {
  score: number
  label: CollabHealthLabel
  discussionPosts30d: number
  discussionReplies30d: number
  draftSnapshots7d: number
  stageWorkComments30d: number
  interventions30d: number
  publishedStages: number
  completedStages: number
  inactiveMemberCount: number
}

export type TeacherProjectMonitorData = {
  project: { id: string; name: string; courseName: string }
  stages: Array<{ id: string; name: string; groupsEnteredPercent: number; completionPercent: number; isActive: boolean }>
  groups: Array<{
    id: string
    name: string
    currentStage: string
    progressPercent: number
    completedStages: number
    totalStages: number
    updateStatus: "normal" | "warning" | "danger"
    updateStatusLabel: string
    lastUpdateDays: number | null
    memberCount: number
    members: Array<{ id: string; name: string; isLeader: boolean }>
    health: GroupCollaborationHealth
  }>
}

export async function getTeacherProjectMonitor(projectId: string) {
  return request<TeacherProjectMonitorData>(`/api/teacher/projects/${projectId}/monitor`)
}

/** Download instructor project archive CSV (UTF-8 BOM, includes collaboration health counters) */
export async function downloadTeacherProjectExportCsv(projectId: string): Promise<void> {
  const res = await fetch(`/api/teacher/projects/${projectId}/export`, {
    credentials: "include",
  })
  if (!res.ok) {
    let message = `Export failed (HTTP ${res.status})`
    try {
      const j = JSON.parse(await res.text()) as ApiFailure
      if (!j.success && j.error?.message) message = j.error.message
    } catch {
      /* ignore */
    }
    throw new Error(message)
  }
  const blob = await res.blob()
  const dispo = res.headers.get("Content-Disposition")
  let filename = `pbl-export-${projectId.slice(0, 8)}.csv`
  const m = dispo?.match(/filename="([^"]+)"/)
  if (m?.[1]) filename = m[1]
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = filename
  a.rel = "noopener"
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

export type TeacherGroupDetailData = {
  group: {
    id: string
    name: string
    projectId: string
    projectName: string
    courseName: string
    lastActivityAt: string | null
    updateStatus: "normal" | "warning" | "danger"
    updateStatusLabel: string
    members: Array<{ id: string; name: string; email: string; isLeader: boolean; lastActive: string; isInactive: boolean }>
    summary: {
      completedTasks: number
      totalTasks: number
      progressPercent: number
      currentStage: string
      keyProgress: string[]
      risks: string[]
      suggestions: string
    }
    stages: Array<{
      id: string
      name: string
      order: number
      stageWorkId: string | null
      status: "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED"
      draftContent: string
      publicContent: string | null
      attachmentUrl: string | null
      attachmentName: string | null
      isPublished: boolean
      updatedAt: string | null
      likes: number
      comments: number
    }>
    discussions: WorkspaceDiscussion[]
    interventions: Array<{ id: string; stageId: string | null; stageName: string | null; teacher: string; content: string; time: string; attachmentUrl: string | null; attachmentName: string | null; linkUrl: string | null }>
    crossGroupInteractions: StageWorkDetail["interactions"]
  }
}

export async function getTeacherGroupDetail(groupId: string) {
  return request<TeacherGroupDetailData>(`/api/teacher/groups/${groupId}`)
}

// ─── AI Group Summary ────────────────────────────────────────

export type AIGroupSummary = {
  id: string
  content: string
  createdAt: string
  usage?: { promptTokens: number; completionTokens: number; totalTokens: number }
}

export async function loadAIGroupSummary(groupId: string) {
  return request<{ summary: AIGroupSummary | null }>(`/api/teacher/groups/${groupId}/ai-summary`)
}

export async function generateAIGroupSummary(groupId: string) {
  return request<{ summary: AIGroupSummary }>(`/api/teacher/groups/${groupId}/ai-summary`, {
    method: "POST",
  })
}

// ─── Thinking Analysis (teacher evaluation) ──────────────────

export type ThinkingRubric = { id: string; name: string; criteria: string; updatedAt: string }
export type StudentThinkingResult = { id: string; studentName: string; studentEmail: string; stageId: string; content: string; createdAt: string }
export type AIInteraction = { id: string; studentName: string; studentEmail: string; projectId: string; stageId: string; role: string; type: string; content: string; time: string; createdAt: string }

export async function getThinkingRubric(courseId: string) {
  return request<{ rubric: ThinkingRubric | null }>(`/api/teacher/courses/${courseId}/rubric`)
}

export async function saveThinkingRubric(courseId: string, payload: { name: string; criteria: string }) {
  return request<{ rubric: ThinkingRubric }>(`/api/teacher/courses/${courseId}/rubric`, {
    method: "PUT",
    body: JSON.stringify(payload),
  })
}

export async function getThinkingAnalyses(courseId: string, studentId?: string) {
  const qs = studentId ? `?studentId=${studentId}` : ""
  return request<{ analyses: StudentThinkingResult[] }>(`/api/teacher/courses/${courseId}/thinking-analysis${qs}`)
}

export function getThinkingAnalysisExportUrl(courseId: string, studentId?: string) {
  const qs = studentId ? `?studentId=${studentId}&format=csv` : "?format=csv"
  return `/api/teacher/courses/${courseId}/thinking-analysis${qs}`
}

export function getAIInteractionsExportUrl(courseId: string, studentId?: string, stageId?: string) {
  const params = new URLSearchParams({ format: "csv" })
  if (studentId) params.set("studentId", studentId)
  if (stageId) params.set("stageId", stageId)
  return `/api/teacher/courses/${courseId}/ai-interactions?${params.toString()}`
}

export async function generateThinkingAnalysis(courseId: string, payload: { studentId: string; stageId: string }) {
  return request<{ analysis: StudentThinkingResult }>(`/api/teacher/courses/${courseId}/thinking-analysis`, {
    method: "POST",
    body: JSON.stringify(payload),
  })
}

export async function getAIInteractions(courseId: string, studentId?: string, stageId?: string) {
  const params = new URLSearchParams()
  if (studentId) params.set("studentId", studentId)
  if (stageId) params.set("stageId", stageId)
  const qs = params.toString()
  return request<{ interactions: AIInteraction[] }>(`/api/teacher/courses/${courseId}/ai-interactions${qs ? `?${qs}` : ""}`)
}

export async function sendTeacherIntervention(
  groupId: string,
  payload: {
    content: string
    kind?: "reminder" | "intervention"
    stageId?: string
    recipientUserIds?: string[]
    linkUrl?: string
    attachmentUrl?: string
    attachmentName?: string
  },
) {
  return request<{ intervention: { id: string } }>(`/api/teacher/groups/${groupId}/interventions`, {
    method: "POST",
    body: JSON.stringify(payload),
  })
}

export type TeacherAnalyticsData = {
  filters: {
    courses: Array<{ id: string; name: string }>
    projects: Array<{ id: string; name: string; courseId: string }>
    stages: Array<{ id: string; name: string; order: number }>
  }
  overview: { publishedCount: number; totalLikes: number; totalComments: number; activeStudents: number }
  contentLeaderboard: Array<{
    rank: number
    id: string
    course: string
    project: string
    group: string
    groupId: string
    phase: string
    likes: number
    comments: number
  }>
  studentLeaderboard: Array<{ rank: number; id: string; name: string; group: string; groupId: string; comments: number; replies: number; likesGiven: number; likes: number }>
}

export async function getTeacherAnalytics(params: { courseId?: string; projectId?: string; stageId?: string } = {}) {
  const query = new URLSearchParams()
  if (params.courseId) query.set("courseId", params.courseId)
  if (params.projectId) query.set("projectId", params.projectId)
  if (params.stageId) query.set("stageId", params.stageId)
  const qs = query.toString()
  return request<TeacherAnalyticsData>(`/api/teacher/analytics${qs ? `?${qs}` : ""}`)
}

export type MyTodoItem = {
  id: string
  message: string
  detail: string
  type: "feedback" | "reply" | "cross_group" | "reminder" | "team" | "announcement"
  notificationType: string
  source: string | null
  projectId: string | null
  courseId: string | null
  groupId: string | null
  stageId: string | null
  time: string
  attachmentUrl: string | null
  attachmentName: string | null
  linkUrl: string | null
  stickyUntilResolved?: boolean
}

export async function getMyTodos() {
  return request<{ todos: MyTodoItem[] }>("/api/me/todos")
}

export async function markMyTodoRead(notificationId: string) {
  return request<{ read: boolean }>(`/api/me/todos/${notificationId}/read`, {
    method: "POST",
  })
}

export async function getProjectTeams(projectId: string) {
  return request<{
    teams: Array<{
      id: string
      name: string
      researchDirection?: string | null
      maxMembers: number
      memberCount: number
      members: Array<{ name: string; isLeader: boolean }>
      userStatus: "none" | "joined" | "pending" | "rejected"
      isProjectCompleted?: boolean
      healthStatus?: string
      lastActivityAt?: string | null
      pendingApplications?: Array<{ userId: string; name: string }>
    }>
    joinedTeamId: string | null
    joinedAsLeader: boolean
  }>(`/api/projects/${projectId}/teams`)
}

export type WorkspaceSelfCheckItem = { id: string; label: string }
export type WorkspaceSelfCheckState = { checkedIds: string[]; note: string }

export type GroupTimelineEvent = {
  id: string
  at: string
  kind: "snapshot" | "publish" | "complete" | "discussion" | "intervention" | "comment"
  title: string
  detail?: string
  stageName: string | null
  actor: string | null
}

export async function getGroupProcessTimeline(projectId: string, groupId: string) {
  return request<{ events: GroupTimelineEvent[] }>(`/api/projects/${projectId}/groups/${groupId}/timeline`)
}

export type WorkspaceStage = {
  id: string
  name: string
  description: string | null
  guideText: string | null
  exampleAssetUrl: string | null
  aiTutorEnabled: boolean
  order: number
  selfCheckItems: WorkspaceSelfCheckItem[]
  work: {
    id: string
    status: "not_started" | "in_progress" | "completed"
    draftContent: string
    publicContent: string | null
    attachmentUrl: string | null
    attachmentName: string | null
    isPublished: boolean
    publishedAt: string | null
    completedAt: string | null
    updatedAt: string
    lastSavedText: string
    likes: number
    comments: number
    snapshots: number
    isLiked: boolean
    selfCheck: WorkspaceSelfCheckState
  } | null
}

export type WorkspaceIntervention = {
  id: string
  stageId: string | null
  stageName: string | null
  teacher: string
  content: string
  time: string
  attachmentUrl: string | null
  attachmentName: string | null
  linkUrl: string | null
}

export type WorkspaceDiscussion = {
  id: string
  stageId: string | null
  author: string
  authorRole: "STUDENT" | "TEACHER"
  content: string
  attachmentUrl: string | null
  attachmentName: string | null
  time: string
  likes: number
  isLiked: boolean
  replies: Array<{
    id: string
    author: string
    authorRole: "STUDENT" | "TEACHER"
    aiRole: string | null
    content: string
    attachmentUrl: string | null
    attachmentName: string | null
    time: string
    likes: number
    isLiked: boolean
  }>
}

export async function getProjectWorkspace(projectId: string) {
  return request<{
    project: { id: string; name: string; description: string; courseName: string }
    team: {
      id: string
      name: string
      projectCompletedAt: string | null
      isProjectCompleted: boolean
      members: Array<{ id: string; name: string; isLeader: boolean }>
    }
    stages: WorkspaceStage[]
    discussions: WorkspaceDiscussion[]
    interventions: WorkspaceIntervention[]
  }>(`/api/projects/${projectId}/workspace`)
}

export async function completeProject(projectId: string) {
  return request<{ completed: boolean; projectCompletedAt: string }>(`/api/projects/${projectId}/complete`, {
    method: "POST",
  })
}

export async function updateStageWork(
  projectId: string,
  stageId: string,
  payload: {
    action: "save" | "publish" | "unpublish" | "complete"
    draftContent?: string
    recordDraftSave?: boolean
    attachmentUrl?: string | null
    attachmentName?: string | null
    selfCheck?: { checkedIds: string[]; note?: string }
  },
) {
  return request<{ work: NonNullable<WorkspaceStage["work"]> }>(`/api/projects/${projectId}/stages/${stageId}/work`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  })
}

export async function createProjectDiscussion(
  projectId: string,
  payload: { content: string; groupId?: string; stageId?: string; attachmentUrl?: string; attachmentName?: string },
) {
  return request<{ post: { id: string } }>(`/api/projects/${projectId}/discussions`, {
    method: "POST",
    body: JSON.stringify(payload),
  })
}

export async function replyToDiscussion(
  postId: string,
  payload: { content: string; asAiRole?: "pm" | "pj" | "tech"; attachmentUrl?: string; attachmentName?: string },
) {
  return request<{ reply: { id: string } }>(`/api/discussions/${postId}/replies`, {
    method: "POST",
    body: JSON.stringify(payload),
  })
}

export async function toggleDiscussionLike(postId: string) {
  return request<{ liked: boolean; likes: number }>(`/api/discussions/${postId}/like`, {
    method: "POST",
  })
}

export type CoCreationItem = {
  id: string
  groupId: string
  teamName: string
  stageId: string
  stageName: string
  blockTitle: string
  summary: string
  content: string
  attachmentUrl: string | null
  attachmentName: string | null
  likes: number
  comments: number
  isLiked: boolean
  publishedAt: string | null
  time: string
  isMine: boolean
}

export async function getCoCreationItems(
  projectId: string,
  params: { stageId?: string; q?: string; sort?: "latest" | "popular" } = {},
) {
  const query = new URLSearchParams()
  if (params.stageId) query.set("stageId", params.stageId)
  if (params.q) query.set("q", params.q)
  if (params.sort) query.set("sort", params.sort)
  const qs = query.toString()
  return request<{
    stages: Array<{ id: string; name: string }>
    myGroupId: string | null
    items: CoCreationItem[]
  }>(`/api/projects/${projectId}/co-creation${qs ? `?${qs}` : ""}`)
}

export type StageWorkDetail = CoCreationItem & {
  projectId: string
  title: string
  guideText: string | null
  interactions: Array<{
    id: string
    stageId?: string
    stageName?: string
    groupId: string | null
    author: string
    authorRole: "STUDENT" | "TEACHER"
    groupName: string
    content: string
    attachmentUrl: string | null
    attachmentName: string | null
    time: string
    likes: number
    isLiked: boolean
    replies: Array<{
      id: string
      author: string
      authorRole: "STUDENT" | "TEACHER"
      groupName: string
      content: string
      attachmentUrl: string | null
      attachmentName: string | null
      time: string
      likes: number
      isLiked: boolean
    }>
  }>
}

export async function getStageWorkDetail(stageWorkId: string) {
  return request<{ item: StageWorkDetail }>(`/api/stage-works/${stageWorkId}`)
}

export async function toggleStageWorkLike(stageWorkId: string) {
  return request<{ liked: boolean; likes: number }>(`/api/stage-works/${stageWorkId}/like`, {
    method: "POST",
  })
}

export async function createStageWorkComment(
  stageWorkId: string,
  payload: { content: string; parentId?: string; attachmentUrl?: string; attachmentName?: string },
) {
  return request<{ comment: { id: string } }>(`/api/stage-works/${stageWorkId}/comments`, {
    method: "POST",
    body: JSON.stringify(payload),
  })
}

// ─── AI Compare (showcase peer analysis) ────────────────────

export type AICompareResult = {
  content: string
  comparedTeam: string
  usage?: { promptTokens: number; completionTokens: number; totalTokens: number }
}

export async function compareStageWorkWithAI(stageWorkId: string) {
  return request<{ analysis: AICompareResult }>(`/api/stage-works/${stageWorkId}/ai-compare`, {
    method: "POST",
  })
}

export async function toggleStageWorkCommentLike(commentId: string) {
  return request<{ liked: boolean; likes: number }>(`/api/stage-work-comments/${commentId}/like`, {
    method: "POST",
  })
}

export async function createProjectTeam(
  projectId: string,
  payload: { name: string; researchDirection?: string; maxMembers?: number },
) {
  return request<{
    team: {
      id: string
      name: string
      researchDirection?: string | null
      maxMembers: number
    }
  }>(`/api/projects/${projectId}/teams`, {
    method: "POST",
    body: JSON.stringify(payload),
  })
}

export async function leaveProjectTeam(projectId: string) {
  return request<{ message: string; groupDeleted: boolean }>(`/api/projects/${projectId}/teams/leave`, {
    method: "POST",
  })
}

export async function leaveCourse(courseId: string) {
  return request<{ left: true }>(`/api/courses/${courseId}/leave`, {
    method: "POST",
  })
}

export async function applyToTeam(projectId: string, teamId: string) {
  return request<{ application: unknown }>(`/api/projects/${projectId}/teams/${teamId}/apply`, {
    method: "POST",
  })
}

export async function cancelMyGroupApplication(projectId: string) {
  return request<{ cancelled: boolean }>(`/api/projects/${projectId}/my-application`, {
    method: "DELETE",
  })
}

export async function approveTeamApplication(projectId: string, teamId: string, applicantUserId: string) {
  return request<{ approved: boolean }>(
    `/api/projects/${projectId}/teams/${teamId}/applications/${applicantUserId}/approve`,
    { method: "POST" },
  )
}

export async function rejectTeamApplication(projectId: string, teamId: string, applicantUserId: string) {
  return request<{ rejected: boolean }>(
    `/api/projects/${projectId}/teams/${teamId}/applications/${applicantUserId}/reject`,
    { method: "POST" },
  )
}

export async function getTeacherCourseDetail(courseId: string) {
  return request<{
    course: {
      id: string
      name: string
      description: string
      inviteCode: string
      startDate: string
      endDate: string
      teacherName: string
      studentCount: number
      students: Array<{
        id: string
        name: string
        email: string
        joinedAt: string
      }>
      projects: Array<{
        id: string
        name: string
        description: string
        status: string
        groupCount: number
        stages: Array<{
          id: string
          name: string
          description: string | null
          order: number
          guideText: string | null
          exampleAssetUrl: string | null
          aiTutorEnabled: boolean
        }>
      }>
      announcements: Array<{
        id: string
        title: string
        content: string
        isPinned: boolean
        createdAt: string
      }>
    }
  }>(`/api/teacher/courses/${courseId}`)
}

export async function createTeacherAnnouncement(
  courseId: string,
  payload: { title: string; content: string; isPinned?: boolean },
) {
  return request<{ announcement: { id: string } }>(`/api/teacher/courses/${courseId}/announcements`, {
    method: "POST",
    body: JSON.stringify(payload),
  })
}

export async function updateTeacherAnnouncementPin(
  courseId: string,
  announcementId: string,
  isPinned: boolean,
) {
  return request<{ announcement: { id: string; isPinned: boolean } }>(
    `/api/teacher/courses/${courseId}/announcements/${announcementId}`,
    {
      method: "PATCH",
      body: JSON.stringify({ isPinned }),
    },
  )
}

export type TeacherProjectStageRow = {
  id: string
  projectId: string
  name: string
  description: string | null
  order: number
  guideText: string | null
  exampleAssetUrl: string | null
  aiTutorEnabled: boolean
  selfCheckItems?: unknown
}

// ─── AI Tutor ──────────────────────────────────────────────

export type AITutorMessage = {
  role: "user" | "assistant"
  content: string
}

export type AITutorReply = {
  reply: {
    role: "assistant"
    content: string
  }
  usage?: {
    promptTokens: number
    completionTokens: number
    totalTokens: number
  }
}

export type AITutorRole = "pm" | "pj" | "tech"

export async function loadAITutorHistory(projectId: string, stageId: string, role: AITutorRole) {
  return request<{ messages: AITutorMessage[] }>(
    `/api/projects/${projectId}/ai-tutor?stageId=${stageId}&role=${role}`,
  )
}

export async function chatWithAITutor(
  projectId: string,
  payload: {
    stageId: string
    role?: AITutorRole
    messages: AITutorMessage[]
  },
) {
  return request<AITutorReply>(`/api/projects/${projectId}/ai-tutor`, {
    method: "POST",
    body: JSON.stringify(payload),
  })
}

// ─── Lecture Files (teacher course materials) ────────────────

export type TeacherLectureFile = {
  id: string
  fileName: string
  originalName: string
  mimeType: string
  size: number
  hasExtractedText: boolean
  createdAt: string
}

export async function getTeacherCourseLectures(courseId: string) {
  return request<{ files: TeacherLectureFile[] }>(`/api/teacher/courses/${courseId}/lectures`)
}

export async function uploadTeacherCourseLecture(courseId: string, file: File) {
  const formData = new FormData()
  formData.append("file", file)
  const response = await fetch(`/api/teacher/courses/${courseId}/lectures`, {
    method: "POST",
    body: formData,
  })
  const payload = await response.json().catch(() => null)
  if (!response.ok || !payload?.success) {
    throw new Error(payload?.error?.message || "Upload failed")
  }
  return payload.data as { file: TeacherLectureFile }
}

export async function deleteTeacherCourseLecture(courseId: string, fileId: string) {
  return request<{ deleted: boolean }>(`/api/teacher/courses/${courseId}/lectures`, {
    method: "DELETE",
    body: JSON.stringify({ fileId }),
  })
}

export async function patchTeacherProjectStages(
  projectId: string,
  payload: {
    stages: Array<{
      id: string
      guideText?: string | null
      exampleAssetUrl?: string | null
      aiTutorEnabled?: boolean
      selfCheckItems?: Array<{ id: string; label: string }> | null
    }>
  },
) {
  return request<{ stages: TeacherProjectStageRow[] }>(`/api/teacher/projects/${projectId}/stages`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  })
}
