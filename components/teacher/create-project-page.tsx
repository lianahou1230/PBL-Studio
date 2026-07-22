"use client"

import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { 
  ChevronLeft, 
  Rocket, 
  Plus, 
  Trash2, 
  Calendar,
  Upload,
  CheckCircle,
  BookOpen,
  Home,
  Save,
} from "lucide-react"
import { toast } from "sonner"
import { createTeacherProject, getTeacherCourses, uploadFile } from "@/lib/api-client"

interface CreateProjectPageProps {
  onBack: () => void
  onGoToProjectHome?: (projectId: string, projectName: string) => void
  defaultCourseId?: string
  backLabel?: string
}

interface Stage {
  id: string
  name: string
  guideText: string
  enableExample: boolean
  enableAITutor: boolean
  exampleAssetUrl: string
  exampleAssetName: string
  savedAt?: string
}

const DEFAULT_STAGE_NAMES = [
  "Problem framing",
  "Concept generation",
  "Feasibility review",
  "Prototyping",
  "Test & reflect",
]

const defaultStages: Stage[] = DEFAULT_STAGE_NAMES.map((name, idx) => ({
  id: `stage-${idx + 1}`,
  name,
  guideText: "",
  enableExample: false,
  enableAITutor: true,
  exampleAssetUrl: "",
  exampleAssetName: "",
}))

type CourseOption = { id: string; name: string }

export function CreateProjectPage({
  onBack,
  onGoToProjectHome,
  defaultCourseId,
  backLabel = "Back to instructor workspace",
}: CreateProjectPageProps) {
  const [isSubmitted, setIsSubmitted] = useState(false)
  const [projectName, setProjectName] = useState("")
  const [selectedCourse, setSelectedCourse] = useState(defaultCourseId ?? "")
  const [startDate, setStartDate] = useState("")
  const [endDate, setEndDate] = useState("")
  const [maxGroupSize, setMaxGroupSize] = useState("5")
  const [projectDescription, setProjectDescription] = useState("")
  const [stages, setStages] = useState<Stage[]>(defaultStages)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [uploadingStageId, setUploadingStageId] = useState<string | null>(null)
  const [coursesOptions, setCoursesOptions] = useState<CourseOption[]>([])
  const [createdProjectId, setCreatedProjectId] = useState("")

  useEffect(() => {
    let active = true
    getTeacherCourses()
      .then((response) => {
        if (!active) return
        setCoursesOptions(response.courses.map((course) => ({ id: course.id, name: course.name })))
        if (!defaultCourseId && response.courses.length > 0) {
          setSelectedCourse(response.courses[0].id)
        }
      })
      .catch(() => {
        // Keep empty and let UI hint user.
      })
    return () => {
      active = false
    }
  }, [defaultCourseId])

  const handleAddStage = () => {
    const newStage: Stage = {
      id: `stage-${Date.now()}`,
      name: "",
      guideText: "",
      enableExample: false,
      enableAITutor: true,
      exampleAssetUrl: "",
      exampleAssetName: "",
    }
    setStages((prev) => [...prev, newStage])
  }

  const handleDeleteStage = (stageId: string) => {
    if (stages.length <= 1) {
      toast.error("At least one stage is required")
      return
    }
    setStages((prev) => prev.filter((s) => s.id !== stageId))
  }

  const handleUpdateStage = (stageId: string, updates: Partial<Stage>) => {
    setStages((prev) =>
      prev.map((stage) => {
        if (stage.id === stageId) {
          return { ...stage, ...updates }
        }
        return stage
      }),
    )
  }

  const handleSaveStage = (stageId: string) => {
    const stage = stages.find((s) => s.id === stageId)
    if (!stage?.name.trim()) {
      toast.error("Stage name cannot be empty")
      return
    }
    handleUpdateStage(stageId, { savedAt: new Date().toLocaleString("en-US") })
    toast.success(`Saved stage "${stage.name}"`)
  }

  const handleUploadExample = async (stageId: string, file: File | null) => {
    if (!file) return
    try {
      setUploadingStageId(stageId)
      const res = await uploadFile(file)
      handleUpdateStage(stageId, {
        exampleAssetUrl: res.upload.url,
        exampleAssetName: res.upload.originalName,
      })
      toast.success("Example file uploaded")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Upload failed")
    } finally {
      setUploadingStageId(null)
    }
  }

  const handleSubmit = async () => {
    if (!projectName.trim()) {
      toast.error("Enter a project name")
      return
    }
    if (!selectedCourse) {
      toast.error("Select a course")
      return
    }
    if (!startDate || !endDate) {
      toast.error("Select project start and end dates")
      return
    }
    const groupSize = Number(maxGroupSize)
    if (!Number.isInteger(groupSize) || groupSize < 1) {
      toast.error("Maximum team size must be at least 1")
      return
    }
    if (stages.some((s) => !s.name.trim())) {
      toast.error("Fill in every stage name")
      return
    }

    setIsSubmitting(true)
    try {
      const response = await createTeacherProject({
        courseId: selectedCourse,
        name: projectName.trim(),
        description: projectDescription.trim() || "No project description",
        startDate,
        endDate,
        maxGroupSize: groupSize,
        stages: stages.map((stage) => ({
          name: stage.name.trim(),
          description: stage.guideText.trim(),
          guideText: stage.guideText.trim(),
          exampleAssetUrl: stage.enableExample ? stage.exampleAssetUrl || undefined : undefined,
          aiTutorEnabled: stage.enableAITutor,
        })),
      })
      setCreatedProjectId(response.project.id)
      setIsSubmitted(true)
      toast.success("Project published")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't create project")
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleGoToProjectHome = () => {
    if (onGoToProjectHome) {
      onGoToProjectHome(createdProjectId || `project-${Date.now()}`, projectName)
    }
  }

  if (isSubmitted) {
    return (
      <div className="min-h-screen bg-[oklch(0.97_0.005_260)] flex items-center justify-center p-4" suppressHydrationWarning>
        <div className="w-full max-w-lg">
          <div className="bg-background rounded-2xl border border-border shadow-xl p-8 text-center">
            <div className="flex justify-center mb-6">
              <div className="p-4 bg-[oklch(0.95_0.1_145)] rounded-full animate-pulse">
                <CheckCircle className="size-12 text-[oklch(0.55_0.2_145)]" />
              </div>
            </div>
            <h1 className="text-2xl font-bold text-foreground mb-2" suppressHydrationWarning>
              Project published
            </h1>
            <div className="mb-8" suppressHydrationWarning>
              <p className="font-semibold text-foreground mb-1" suppressHydrationWarning>
                {projectName} is ready
              </p>
              <p className="text-sm text-muted-foreground" suppressHydrationWarning>
                After students join the course, they can find this project on the course home and form teams.
              </p>
            </div>
            <div className="space-y-3">
              <Button onClick={handleGoToProjectHome} className="w-full h-12 text-base gap-2 bg-primary hover:bg-primary/90" suppressHydrationWarning>
                <BookOpen className="size-5" />
                <span suppressHydrationWarning>Go to project monitor</span>
              </Button>
              <Button variant="outline" onClick={onBack} className="w-full h-12 text-base gap-2" suppressHydrationWarning>
                <Home className="size-5" />
                <span suppressHydrationWarning>Back to instructor workspace</span>
              </Button>
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[oklch(0.97_0.005_260)] pb-24" suppressHydrationWarning>
      <header className="sticky top-0 z-50 bg-background/95 backdrop-blur-sm border-b border-border">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center h-16">
            <Button variant="ghost" onClick={onBack} className="gap-2 text-muted-foreground hover:text-foreground -ml-2" suppressHydrationWarning>
              <ChevronLeft className="size-4" />
              <span suppressHydrationWarning>{backLabel}</span>
            </Button>
          </div>
        </div>
      </header>
      <main className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="space-y-6">
          <div className="mb-8">
            <h1 className="text-2xl font-bold text-foreground" suppressHydrationWarning>Create new project</h1>
            <p className="text-muted-foreground mt-1" suppressHydrationWarning>Set up a team project and define its PBL stages</p>
          </div>

          <div className="bg-background rounded-xl border border-border shadow-sm p-6">
            <h2 className="text-lg font-semibold text-foreground mb-6" suppressHydrationWarning>Project basics</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
              <div className="space-y-2">
                <Label htmlFor="project-name" suppressHydrationWarning>Project name <span className="text-destructive">*</span></Label>
                <Input id="project-name" placeholder="e.g. Capstone: Autonomous Systems Lab" value={projectName} onChange={(e) => setProjectName(e.target.value)} className="h-11" suppressHydrationWarning />
              </div>
              <div className="space-y-2">
                <Label suppressHydrationWarning>Course <span className="text-destructive">*</span></Label>
                <Select value={selectedCourse} onValueChange={setSelectedCourse}>
                  <SelectTrigger className="h-11 w-full" suppressHydrationWarning>
                    <SelectValue placeholder="Select a course" />
                  </SelectTrigger>
                  <SelectContent>
                    {coursesOptions.map((course) => (
                      <SelectItem key={course.id} value={course.id} suppressHydrationWarning>{course.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
              <div className="space-y-2">
                <Label htmlFor="start-date" suppressHydrationWarning>Start date</Label>
                <div className="relative">
                  <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                  <Input id="start-date" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="h-11 pl-10" suppressHydrationWarning />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="end-date" suppressHydrationWarning>End date</Label>
                <div className="relative">
                  <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                  <Input id="end-date" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="h-11 pl-10" suppressHydrationWarning />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="max-group" suppressHydrationWarning>Max team size <span className="text-destructive">*</span></Label>
                <Input id="max-group" type="number" min={1} max={20} value={maxGroupSize} onChange={(e) => setMaxGroupSize(e.target.value)} className="h-11" suppressHydrationWarning />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="description" suppressHydrationWarning>Description</Label>
              <Textarea id="description" placeholder="Describe the design brief, deliverables, and assessment criteria..." value={projectDescription} onChange={(e) => setProjectDescription(e.target.value)} className="min-h-[100px] resize-none" suppressHydrationWarning />
            </div>
          </div>

          <div className="bg-background rounded-xl border border-border shadow-sm p-6">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-lg font-semibold text-foreground" suppressHydrationWarning>Stage setup</h2>
              <Button onClick={handleAddStage} className="gap-2" suppressHydrationWarning>
                <Plus className="size-4" />
                <span suppressHydrationWarning>Add stage</span>
              </Button>
            </div>
            <div className="space-y-4">
              {stages.map((stage, index) => (
                <div key={stage.id} className="bg-[oklch(0.97_0.005_260)] rounded-lg border border-border p-5 space-y-4">
                  <div className="flex items-center justify-between" suppressHydrationWarning>
                    <span className="text-sm font-medium text-muted-foreground" suppressHydrationWarning>Stage {index + 1}</span>
                    <Button variant="ghost" size="sm" onClick={() => handleDeleteStage(stage.id)} className="text-destructive hover:text-destructive hover:bg-destructive/10 gap-1 h-8" suppressHydrationWarning>
                      <Trash2 className="size-4" />
                      <span suppressHydrationWarning>Delete stage</span>
                    </Button>
                  </div>
                  <div className="space-y-2">
                    <Label suppressHydrationWarning>Stage name <span className="text-destructive">*</span></Label>
                    <Input value={stage.name} onChange={(e) => handleUpdateStage(stage.id, { name: e.target.value })} placeholder="e.g. Problem framing" className="h-10" suppressHydrationWarning />
                  </div>
                  <div className="space-y-2">
                    <Label suppressHydrationWarning>Stage description / guiding questions</Label>
                    <Textarea value={stage.guideText} onChange={(e) => handleUpdateStage(stage.id, { guideText: e.target.value })} placeholder="Add guiding questions or rubric notes for this stage..." className="min-h-[80px] resize-none" suppressHydrationWarning />
                  </div>
                  <div className="flex flex-wrap items-center gap-6 pt-3 border-t border-border">
                    <div className="flex items-center gap-3">
                      <Switch id={`example-${stage.id}`} checked={stage.enableExample} onCheckedChange={(checked) => handleUpdateStage(stage.id, { enableExample: checked })} />
                      <Label htmlFor={`example-${stage.id}`} className="text-sm font-normal cursor-pointer" suppressHydrationWarning>Enable View example</Label>
                    </div>
                    <div className="flex items-center gap-3">
                      <Switch id={`ai-${stage.id}`} checked={stage.enableAITutor} onCheckedChange={(checked) => handleUpdateStage(stage.id, { enableAITutor: checked })} />
                      <Label htmlFor={`ai-${stage.id}`} className="text-sm font-normal cursor-pointer" suppressHydrationWarning>Enable AI Tutor</Label>
                    </div>
                  </div>
                  {stage.enableExample && (
                    <div className="pt-2 space-y-2">
                      <label className="w-full flex items-center justify-center gap-2 py-3 px-4 border-2 border-dashed border-border rounded-lg text-muted-foreground hover:border-primary hover:text-primary transition-colors cursor-pointer">
                        <Upload className="size-4" />
                        <span suppressHydrationWarning>{uploadingStageId === stage.id ? "Uploading..." : "Upload example file"}</span>
                        <input
                          type="file"
                          className="hidden"
                          onChange={(e) => handleUploadExample(stage.id, e.target.files?.[0] ?? null)}
                          disabled={uploadingStageId === stage.id}
                        />
                      </label>
                      {stage.exampleAssetName ? (
                        <p className="text-xs text-muted-foreground" suppressHydrationWarning>
                          Uploaded: {stage.exampleAssetName}
                        </p>
                      ) : null}
                    </div>
                  )}
                  <div className="flex items-center justify-between pt-2">
                    <p className="text-xs text-muted-foreground" suppressHydrationWarning>
                      {stage.savedAt ? `Last saved: ${stage.savedAt}` : "Not saved"}
                    </p>
                    <Button variant="outline" size="sm" onClick={() => handleSaveStage(stage.id)} className="gap-1.5" suppressHydrationWarning>
                      <Save className="size-3.5" />
                      Save
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </main>

      <div className="fixed bottom-0 left-0 right-0 bg-background border-t border-border shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.1)]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between gap-4">
          <Button variant="ghost" onClick={onBack} className="gap-2 text-muted-foreground hover:text-foreground" suppressHydrationWarning>
            <ChevronLeft className="size-4" />
            <span suppressHydrationWarning>{backLabel}</span>
          </Button>
          <Button onClick={handleSubmit} disabled={isSubmitting || !projectName || !selectedCourse} className="gap-2 px-8 h-12 text-base bg-gradient-to-r from-primary to-accent text-primary-foreground" suppressHydrationWarning>
            <Rocket className="size-5" />
            <span suppressHydrationWarning>{isSubmitting ? "Publishing..." : "Publish project"}</span>
          </Button>
        </div>
      </div>
    </div>
  )
}
