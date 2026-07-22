"use client"

import { useEffect, useState } from "react"
import { MoreHorizontal, LogOut, BookOpenCheck } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle, CardAction } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { getMyCourses, leaveCourse } from "@/lib/api-client"
import { toast } from "sonner"

export interface Course {
  id: string
  name: string
  teacher: string
}

const sampleCourses: Course[] = [
  {
    id: "1",
    name: "Engineering Design Studio",
    teacher: "Prof. Martinez",
  },
  {
    id: "2",
    name: "Software Engineering Capstone",
    teacher: "Dr. Patel",
  },
  {
    id: "3",
    name: "Applied Machine Learning",
    teacher: "Prof. Kim",
  },
]

interface CourseListProps {
  onCourseClick?: (course: Course) => void
  onGoJoin?: () => void
  onCourseLeft?: (courseId: string) => void
}

export function CourseList({ onCourseClick, onGoJoin, onCourseLeft }: CourseListProps) {
  const [courses, setCourses] = useState<Course[]>(sampleCourses)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    getMyCourses()
      .then((response) => {
        if (active) {
          setCourses(response.courses)
        }
      })
      .catch(() => {
        // Keep fallback mock data when backend not ready.
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  return (
    <section className="space-y-4">
      <h2 className="text-lg font-semibold text-foreground">My courses</h2>
      {!loading && courses.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center gap-3 py-10 text-center">
            <BookOpenCheck className="size-10 text-muted-foreground/60" />
            <div className="space-y-1">
              <p className="font-medium text-foreground">No courses yet</p>
              <p className="text-sm text-muted-foreground">Ask your instructor for the course code, then join above. Codes are case-sensitive.</p>
            </div>
            <Button onClick={onGoJoin}>Enter course code</Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {courses.map((course) => (
            <CourseCard
              key={course.id}
              course={course}
              onClick={() => onCourseClick?.(course)}
              onLeft={() => {
                setCourses((prev) => prev.filter((c) => c.id !== course.id))
                onCourseLeft?.(course.id)
              }}
            />
          ))}
        </div>
      )}
    </section>
  )
}

function CourseCard({
  course,
  onClick,
  onLeft,
}: {
  course: Course
  onClick?: () => void
  onLeft?: () => void
}) {
  const handleLeave = async (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    try {
      await leaveCourse(course.id)
      toast.success("Left course")
      onLeft?.()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't leave course")
    }
  }

  return (
    <Card 
      className="group cursor-pointer border border-border transition-all duration-200 hover:border-primary/30 hover:shadow-lg hover:-translate-y-1"
      onClick={onClick}
    >
      <CardHeader className="pb-2">
        <CardTitle className="text-base font-semibold text-foreground leading-tight">
          {course.name}
        </CardTitle>
        <CardAction>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon-sm"
                className="opacity-0 transition-opacity group-hover:opacity-100"
              >
                <MoreHorizontal className="size-4 text-muted-foreground" />
                <span className="sr-only">More actions</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
              <DropdownMenuItem variant="destructive" className="gap-2" onClick={handleLeave}>
                <LogOut className="size-4" />
                Leave course
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </CardAction>
      </CardHeader>
      <CardContent>
        <p className="text-sm text-muted-foreground">Instructor: {course.teacher}</p>
      </CardContent>
    </Card>
  )
}
