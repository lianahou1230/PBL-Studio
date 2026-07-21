"use client"

import { useEffect, useState } from "react"
import { Clock, FolderPlus } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { getMyProjects } from "@/lib/api-client"
import {
  normalizeStudentProjectStatus,
  STUDENT_PROJECT_STATUS,
  type StudentProjectDisplayStatus,
} from "@/lib/ui-labels"

interface Project {
  id: string
  courseId: string
  name: string
  groupName: string
  currentStage: string
  studentStatus: StudentProjectDisplayStatus
  updatedAt: string
}

interface ProjectListProps {
  onProjectClick?: (project: Pick<Project, "id" | "courseId">) => void
  onGoJoin?: () => void
  refreshKey?: number
}

export function ProjectList({ onProjectClick, onGoJoin, refreshKey = 0 }: ProjectListProps) {
  const [projects, setProjects] = useState<Project[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    setLoading(true)
    getMyProjects()
      .then((response) => {
        if (!active) return
        setProjects(
          response.projects.map((project) => ({
            id: project.id,
            courseId: project.courseId,
            name: project.name,
            groupName: project.groupName ?? "Unnamed team",
            currentStage: project.currentStage ?? STUDENT_PROJECT_STATUS.notStarted,
            studentStatus:
              normalizeStudentProjectStatus(project.studentStatus) === STUDENT_PROJECT_STATUS.completed
                ? STUDENT_PROJECT_STATUS.completed
                : STUDENT_PROJECT_STATUS.inProgress,
            updatedAt: project.updatedAtText ?? "No updates yet",
          })),
        )
      })
      .catch(() => {
        if (active) setProjects([])
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [refreshKey])

  return (
    <section className="space-y-4">
      <h2 className="text-lg font-semibold text-foreground">My projects</h2>
      {!loading && projects.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center gap-3 py-10 text-center">
            <FolderPlus className="size-10 text-muted-foreground/60" />
            <div className="space-y-1">
              <p className="font-medium text-foreground">No project teams yet</p>
              <p className="text-sm text-muted-foreground">Open a course, pick a project, then create or join a team. Active projects appear here.</p>
            </div>
            <Button onClick={onGoJoin}>Enter course code</Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((project) => (
            <ProjectCard key={project.id} project={project} onClick={() => onProjectClick?.({ id: project.id, courseId: project.courseId })} />
          ))}
        </div>
      )}
    </section>
  )
}

function ProjectCard({ project, onClick }: { project: Project; onClick?: () => void }) {
  const isCompleted = project.studentStatus === STUDENT_PROJECT_STATUS.completed

  return (
    <Card
      className="group cursor-pointer border border-border transition-all hover:border-primary/30 hover:shadow-md"
      onClick={onClick}
    >
      <CardHeader className="pb-2">
        <CardTitle className="text-base font-semibold text-foreground leading-tight line-clamp-1">
          {project.name}
        </CardTitle>
        <CardDescription className="text-sm">Team: {project.groupName}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <Badge
          variant="secondary"
          className={
            isCompleted
              ? "bg-muted text-muted-foreground border-0 font-medium"
              : "bg-primary/10 text-primary border-0 font-medium"
          }
        >
          {isCompleted ? STUDENT_PROJECT_STATUS.completed : `Stage: ${project.currentStage}`}
        </Badge>
        <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <Clock className="size-3.5" />
            <span>{project.updatedAt}</span>
          </span>
          <span className="text-primary/80 group-hover:text-primary">Open workspace</span>
        </div>
      </CardContent>
    </Card>
  )
}
