"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { 
  ChevronLeft,
  CheckCircle,
  Copy,
  Rocket,
  BookOpen,
  Home
} from "lucide-react"
import { toast } from "sonner"
import { createTeacherCourse } from "@/lib/api-client"

interface CreateCoursePageProps {
  onBack: () => void
  onGoToCourseHome?: (courseId: string, courseName: string, courseDescription: string, startDate: string, endDate: string) => void
}

export function CreateCoursePage({ onBack, onGoToCourseHome }: CreateCoursePageProps) {
  const [isSubmitted, setIsSubmitted] = useState(false)
  const [courseName, setCourseName] = useState("")
  const [courseDescription, setCourseDescription] = useState("")
  const [startDate, setStartDate] = useState("")
  const [endDate, setEndDate] = useState("")
  const [generatedCode, setGeneratedCode] = useState("")
  const [createdCourseId, setCreatedCourseId] = useState("")
  const [isSubmitting, setIsSubmitting] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!courseName.trim()) {
      toast.error("Enter a course name")
      return
    }
    if (!startDate || !endDate) {
      toast.error("Select course start and end dates")
      return
    }

    setIsSubmitting(true)
    try {
      const response = await createTeacherCourse({
        name: courseName,
        description: courseDescription || "No course description",
        startDate,
        endDate,
      })
      setCreatedCourseId(response.course.id)
      setGeneratedCode(response.course.inviteCode)
      setIsSubmitted(true)
      toast.success("Course created")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't create course")
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleCopyCode = () => {
    navigator.clipboard.writeText(generatedCode)
    toast.success("Course code copied to clipboard")
  }

  const handleGoToCourseHome = () => {
    if (onGoToCourseHome) {
      onGoToCourseHome(createdCourseId || `course-${Date.now()}`, courseName, courseDescription, startDate, endDate)
    }
  }

  // Success View
  if (isSubmitted) {
    return (
      <div className="min-h-screen bg-[oklch(0.97_0.005_260)] flex items-center justify-center p-4" suppressHydrationWarning>
        <div className="w-full max-w-lg">
          {/* Success Card */}
          <div className="bg-background rounded-2xl border border-border shadow-xl p-8 text-center">
            {/* Success Icon */}
            <div className="flex justify-center mb-6">
              <div className="p-4 bg-[oklch(0.95_0.1_145)] rounded-full">
                <CheckCircle className="size-12 text-[oklch(0.55_0.2_145)]" />
              </div>
            </div>

            {/* Success Title */}
            <h1 className="text-2xl font-bold text-foreground mb-2" suppressHydrationWarning>
              Course created
            </h1>
            <p className="text-muted-foreground mb-8" suppressHydrationWarning>
              Share the course code with students so they can join
            </p>

            {/* Invite Code Box */}
            <div className="bg-[oklch(0.97_0.01_260)] border-2 border-dashed border-[oklch(0.8_0.05_260)] rounded-xl p-6 mb-8">
              <p className="text-sm text-muted-foreground mb-2" suppressHydrationWarning>Course code</p>
              <p className="text-xs text-muted-foreground mb-3" suppressHydrationWarning>The course code is case-sensitive. Copy or share it exactly with students.</p>
              <div className="flex items-center justify-center gap-4">
                <span className="text-3xl font-bold font-mono tracking-wide text-foreground" suppressHydrationWarning>
                  {generatedCode}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleCopyCode}
                  className="gap-1.5"
                  suppressHydrationWarning
                >
                  <Copy className="size-4" />
                  <span suppressHydrationWarning>Copy course code</span>
                </Button>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="space-y-3">
              <Button
                onClick={handleGoToCourseHome}
                className="w-full h-12 text-base gap-2 bg-primary hover:bg-primary/90"
                suppressHydrationWarning
              >
                <BookOpen className="size-5" />
                <span suppressHydrationWarning>Go to course home</span>
              </Button>
              <Button
                variant="outline"
                onClick={onBack}
                className="w-full h-12 text-base gap-2"
                suppressHydrationWarning
              >
                <Home className="size-5" />
                <span suppressHydrationWarning>Back to instructor workspace</span>
              </Button>
            </div>
          </div>
        </div>
      </div>
    )
  }

  // Form View
  return (
    <div className="min-h-screen bg-[oklch(0.97_0.005_260)]" suppressHydrationWarning>
      <header className="sticky top-0 z-50 bg-background/95 backdrop-blur-sm border-b border-border">
        <div className="max-w-lg mx-auto px-4 sm:px-6">
          <div className="flex items-center h-16">
            <Button
              variant="ghost"
              onClick={onBack}
              className="gap-2 text-muted-foreground hover:text-foreground -ml-2"
              suppressHydrationWarning
            >
              <ChevronLeft className="size-4" />
              <span suppressHydrationWarning>Back to instructor workspace</span>
            </Button>
          </div>
        </div>
      </header>

      {/* Form Card */}
      <div className="max-w-lg mx-auto px-4 py-8 pb-16">
        <div className="bg-background rounded-2xl border border-border shadow-xl p-8">
          {/* Header */}
          <div className="text-center mb-8">
            <h1 className="text-2xl font-bold text-foreground mb-2" suppressHydrationWarning>
              Create new course
            </h1>
            <p className="text-muted-foreground" suppressHydrationWarning>
              Set up a course space for your PBL studio or lab section
            </p>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Course Name */}
            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground" suppressHydrationWarning>
                Course name <span className="text-destructive">*</span>
              </label>
              <Input
                type="text"
                value={courseName}
                onChange={(e) => setCourseName(e.target.value)}
                placeholder="e.g. ENGR 489: Senior Capstone Design"
                className="h-12 text-base transition-all focus:ring-2 focus:ring-primary/20 focus:border-primary"
                suppressHydrationWarning
              />
            </div>

            {/* Course Description */}
            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground" suppressHydrationWarning>
                Course description
              </label>
              <Textarea
                value={courseDescription}
                onChange={(e) => setCourseDescription(e.target.value)}
                placeholder="Briefly describe learning outcomes, lab hours, and project expectations..."
                className="min-h-[120px] text-base resize-none transition-all focus:ring-2 focus:ring-primary/20 focus:border-primary"
                suppressHydrationWarning
              />
            </div>

            {/* Date Range */}
            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground" suppressHydrationWarning>
                Schedule
              </label>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <span className="text-xs text-muted-foreground" suppressHydrationWarning>Start date</span>
                  <Input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="h-11 transition-all focus:ring-2 focus:ring-primary/20 focus:border-primary"
                    suppressHydrationWarning
                  />
                </div>
                <div className="space-y-1.5">
                  <span className="text-xs text-muted-foreground" suppressHydrationWarning>End date</span>
                  <Input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="h-11 transition-all focus:ring-2 focus:ring-primary/20 focus:border-primary"
                    suppressHydrationWarning
                  />
                </div>
              </div>
            </div>

            {/* Submit Button */}
            <Button
              type="submit"
              disabled={isSubmitting}
              className="w-full h-14 text-lg gap-2 bg-gradient-to-r from-primary to-accent text-primary-foreground shadow-lg hover:shadow-xl transition-shadow mt-8"
              suppressHydrationWarning
            >
              <Rocket className="size-5" />
              <span suppressHydrationWarning>{isSubmitting ? "Creating..." : "Create course & generate course code"}</span>
            </Button>
          </form>
        </div>
      </div>
    </div>
  )
}
