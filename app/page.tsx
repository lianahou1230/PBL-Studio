"use client"

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import { Header } from "@/components/dashboard/header"
import { TodoSection } from "@/components/dashboard/todo-section"
import { JoinSection } from "@/components/dashboard/join-section"
import { CourseList, type Course } from "@/components/dashboard/course-list"
import { ProjectList } from "@/components/dashboard/project-list"
import { CourseHome, type CourseProject } from "@/components/course/course-home"
import { ProjectIntro } from "@/components/project/project-intro"
import { ProjectWorkspace } from "@/components/project/project-workspace"
import { CoCreationHub } from "@/components/project/co-creation-hub"
import { ViewDetail } from "@/components/project/view-detail"
import { TeacherDashboard } from "@/components/teacher/teacher-dashboard"
import { CreateCoursePage } from "@/components/teacher/create-course-page"
import { CreateProjectPage } from "@/components/teacher/create-project-page"
import { ProjectMonitorPage } from "@/components/teacher/project-monitor-page"
import { GroupDetailTeacher } from "@/components/teacher/group-detail-teacher"
import { CoCreationAnalytics } from "@/components/teacher/co-creation-analytics"
import { TeacherCourseDetails } from "@/components/teacher/teacher-course-details"
import { getMe, type LoginResponse, type MyTodoItem } from "@/lib/api-client"
import {
  isApplicationApprovedTitle,
  isApplicationRejectedTitle,
  isInstructorReminderTitle,
} from "@/lib/ui-labels"

type ViewState =
  | { type: "teacher-dashboard" }
  | { type: "create-course" }
  | { type: "create-project"; courseId?: string }
  | { type: "project-monitor"; projectId: string }
  | { type: "group-detail-teacher"; groupId: string; projectId: string }
  | { type: "co-creation-analytics" }
  | {
      type: "teacher-course-details"
      courseId: string
      courseName?: string
      courseDescription?: string
      startDate?: string
      endDate?: string
      isNewCourse?: boolean
    }
  | { type: "dashboard" }
  | { type: "course"; courseId: string }
  | { type: "project"; projectId: string; courseId: string }
  | { type: "workspace"; projectId: string; courseId: string; stageId?: string }
  | { type: "cocreation"; projectId: string; courseId: string }
  | { type: "viewdetail"; cardId: string; projectId: string; courseId: string }

export default function DashboardPage() {
  const router = useRouter()
  const [bootstrapping, setBootstrapping] = useState(true)
  const [currentView, setCurrentView] = useState<ViewState>({ type: "dashboard" })
  const [currentUser, setCurrentUser] = useState<LoginResponse["user"] | null>(null)
  const [dashboardListRefreshKey, setDashboardListRefreshKey] = useState(0)

  useEffect(() => {
    let active = true
    getMe()
      .then(({ user }) => {
        if (!active) return
        setCurrentUser(user)
        setCurrentView(user.role === "teacher" ? { type: "teacher-dashboard" } : { type: "dashboard" })
      })
      .catch(() => {
        router.replace("/login")
      })
      .finally(() => {
        if (active) setBootstrapping(false)
      })

    return () => {
      active = false
    }
  }, [router])

  const handleCourseClick = (course: Course) => {
    setCurrentView({ type: "course", courseId: course.id })
  }

  const handleProjectClick = (project: CourseProject, courseId: string) => {
    setCurrentView({ type: "project", projectId: project.id, courseId })
  }

  const handleDashboardProjectClick = (projectId: string, courseId: string) => {
    setCurrentView({ type: "workspace", projectId, courseId })
  }

  const handleTodoNavigate = (todo: MyTodoItem) => {
    if (todo.type === "reminder" || isInstructorReminderTitle(todo.message)) return
    if (todo.notificationType === "COURSE_ANNOUNCEMENT" && todo.courseId) {
      setCurrentView({ type: "course", courseId: todo.courseId })
      return
    }
    if (
      (todo.notificationType === "GROUP_APPLICATION_APPROVED" || isApplicationApprovedTitle(todo.message)) &&
      todo.projectId &&
      todo.courseId
    ) {
      setCurrentView({
        type: "workspace",
        projectId: todo.projectId,
        courseId: todo.courseId,
      })
      return
    }
    if (
      (todo.notificationType === "GROUP_APPLICATION_PENDING" ||
        todo.notificationType === "GROUP_APPLICATION_REJECTED" ||
        isApplicationRejectedTitle(todo.message)) &&
      todo.projectId &&
      todo.courseId
    ) {
      setCurrentView({ type: "project", projectId: todo.projectId, courseId: todo.courseId })
      return
    }
    if (!todo.projectId || !todo.courseId) return
    setCurrentView({
      type: "workspace",
      projectId: todo.projectId,
      courseId: todo.courseId,
      stageId: todo.stageId ?? undefined,
    })
  }

  const handleBackToDashboard = () => {
    setCurrentView({ type: "dashboard" })
  }

  const handleBackToCourse = (courseId: string) => {
    setCurrentView({ type: "course", courseId })
  }

  const handleBackToProject = (projectId: string, courseId: string) => {
    setCurrentView({ type: "project", projectId, courseId })
  }

  const handleStartProject = (projectId: string, courseId: string) => {
    setCurrentView({ type: "workspace", projectId, courseId })
  }

  const handleBackToWorkspace = (projectId: string, courseId: string) => {
    setCurrentView({ type: "workspace", projectId, courseId })
  }

  const handleGoToCoCreation = (projectId: string, courseId: string) => {
    setCurrentView({ type: "cocreation", projectId, courseId })
  }

  const handleViewDetail = (cardId: string, projectId: string, courseId: string) => {
    setCurrentView({ type: "viewdetail", cardId, projectId, courseId })
  }

  const handleBackToCoCreation = (projectId: string, courseId: string) => {
    setCurrentView({ type: "cocreation", projectId, courseId })
  }

  const handleTeacherLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined)
    setCurrentUser(null)
    router.replace("/login")
  }

  const handleStudentLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined)
    setCurrentUser(null)
    router.replace("/login")
  }

  const scrollToJoinSection = () => {
    const el = document.getElementById("join-section")
    el?.scrollIntoView({ behavior: "smooth", block: "center" })
  }

  const handleGoToCreateCourse = () => {
    setCurrentView({ type: "create-course" })
  }

  const handleBackToTeacherDashboard = () => {
    setCurrentView({ type: "teacher-dashboard" })
  }

  const handleGoToCreateProject = () => {
    setCurrentView({ type: "create-project" })
  }

  const handleGoToCreateProjectInCourse = (courseId: string) => {
    setCurrentView({ type: "create-project", courseId })
  }

  const handleGoToProjectMonitor = (projectId: string) => {
    setCurrentView({ type: "project-monitor", projectId })
  }

  const handleGoToGroupDetail = (groupId: string, projectId: string) => {
    setCurrentView({ type: "group-detail-teacher", groupId, projectId })
  }

  const handleBackToProjectMonitor = (projectId: string) => {
    setCurrentView({ type: "project-monitor", projectId })
  }

  const handleGoToCoCreationAnalytics = () => {
    setCurrentView({ type: "co-creation-analytics" })
  }

  const handleGoToGroupWorkspaceFromAnalytics = (groupId: string) => {
    setCurrentView({ type: "group-detail-teacher", groupId, projectId: "" })
  }

  const handleGoToTeacherCourseDetails = (courseId: string) => {
    setCurrentView({ type: "teacher-course-details", courseId })
  }

  const handleGoToNewCourseDetails = (
    courseId: string,
    courseName: string,
    courseDescription: string,
    startDate: string,
    endDate: string,
  ) => {
    setCurrentView({
      type: "teacher-course-details",
      courseId,
      courseName,
      courseDescription,
      startDate,
      endDate,
      isNewCourse: true,
    })
  }

  const handleGoToNewProjectMonitor = (projectId: string) => {
    setCurrentView({ type: "project-monitor", projectId })
  }

  if (bootstrapping) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background text-muted-foreground">
        Loading…
      </div>
    )
  }

  if (currentView.type === "teacher-dashboard") {
    return (
      <TeacherDashboard
        onLogout={handleTeacherLogout}
        onCreateCourse={handleGoToCreateCourse}
        onCreateProject={handleGoToCreateProject}
        onProjectClick={handleGoToProjectMonitor}
        onGroupDetail={handleGoToGroupDetail}
        onCourseClick={handleGoToTeacherCourseDetails}
        onViewAnalytics={handleGoToCoCreationAnalytics}
        teacherName={currentUser?.name}
      />
    )
  }

  if (currentView.type === "create-course") {
    return (
      <CreateCoursePage onBack={handleBackToTeacherDashboard} onGoToCourseHome={handleGoToNewCourseDetails} />
    )
  }

  if (currentView.type === "create-project") {
    return (
      <CreateProjectPage
        onBack={() =>
          currentView.courseId
            ? setCurrentView({ type: "teacher-course-details", courseId: currentView.courseId })
            : handleBackToTeacherDashboard()
        }
        onGoToProjectHome={handleGoToNewProjectMonitor}
        defaultCourseId={currentView.courseId}
        backLabel={currentView.courseId ? "Back to course" : "Back to instructor workspace"}
      />
    )
  }

  if (currentView.type === "project-monitor") {
    return (
      <ProjectMonitorPage
        projectId={currentView.projectId}
        onBack={handleBackToTeacherDashboard}
        onViewGroup={(groupId) => handleGoToGroupDetail(groupId, currentView.projectId)}
      />
    )
  }

  if (currentView.type === "group-detail-teacher") {
    const fromAnalytics = !currentView.projectId
    return (
      <GroupDetailTeacher
        groupId={currentView.groupId}
        backLabel={fromAnalytics ? "Back to showcase analytics" : "Back to project monitor"}
        onBack={() =>
          fromAnalytics
            ? setCurrentView({ type: "co-creation-analytics" })
            : handleBackToProjectMonitor(currentView.projectId)
        }
      />
    )
  }

  if (currentView.type === "co-creation-analytics") {
    return (
      <CoCreationAnalytics
        onBack={handleBackToTeacherDashboard}
        onGoToGroupWorkspace={handleGoToGroupWorkspaceFromAnalytics}
      />
    )
  }

  if (currentView.type === "teacher-course-details") {
    return (
      <TeacherCourseDetails
        courseId={currentView.courseId}
        courseName={currentView.courseName}
        courseDescription={currentView.courseDescription}
        startDate={currentView.startDate}
        endDate={currentView.endDate}
        isNewCourse={currentView.isNewCourse}
        onBack={handleBackToTeacherDashboard}
        onProjectClick={handleGoToProjectMonitor}
        onCreateProject={handleGoToCreateProjectInCourse}
      />
    )
  }

  if (currentView.type === "viewdetail") {
    return (
      <ViewDetail
        cardId={currentView.cardId}
        onBack={() => handleBackToCoCreation(currentView.projectId, currentView.courseId)}
        onGoToWorkspace={() => handleBackToWorkspace(currentView.projectId, currentView.courseId)}
      />
    )
  }

  if (currentView.type === "cocreation") {
    return (
      <CoCreationHub
        projectId={currentView.projectId}
        onBack={() => handleBackToWorkspace(currentView.projectId, currentView.courseId)}
        onViewDetail={(cardId) => handleViewDetail(cardId, currentView.projectId, currentView.courseId)}
      />
    )
  }

  if (currentView.type === "workspace") {
    return (
      <ProjectWorkspace
        projectId={currentView.projectId}
        initialStageId={currentView.stageId}
        onBack={handleBackToDashboard}
        onGoToCoCreation={() => handleGoToCoCreation(currentView.projectId, currentView.courseId)}
      />
    )
  }

  if (currentView.type === "project") {
    return (
      <ProjectIntro
        projectId={currentView.projectId}
        onBack={() => handleBackToCourse(currentView.courseId)}
        onStartProject={() => handleStartProject(currentView.projectId, currentView.courseId)}
      />
    )
  }

  if (currentView.type === "course") {
    return (
      <CourseHome
        courseId={currentView.courseId}
        onBack={handleBackToDashboard}
        onProjectClick={(project) => handleProjectClick(project, currentView.courseId)}
      />
    )
  }

  return (
    <div className="min-h-screen bg-background">
      <Header onLogout={handleStudentLogout} user={currentUser} />

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <div className="space-y-8">
          <TodoSection onTodoNavigate={handleTodoNavigate} />

          <div id="join-section">
            <JoinSection
              onJoinedCourse={(courseId) => setCurrentView({ type: "course", courseId })}
            />
          </div>

          <CourseList
            onCourseClick={handleCourseClick}
            onGoJoin={scrollToJoinSection}
            onCourseLeft={() => setDashboardListRefreshKey((key) => key + 1)}
          />

          <ProjectList
            refreshKey={dashboardListRefreshKey}
            onProjectClick={(project) => handleDashboardProjectClick(project.id, project.courseId)}
            onGoJoin={scrollToJoinSection}
          />
        </div>
      </main>
    </div>
  )
}
