"use client"

import { useEffect, useRef, useState } from "react"
import { FileText, Upload, Trash2, Loader2, BookOpen, CheckCircle2, AlertCircle } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  getTeacherCourseLectures,
  uploadTeacherCourseLecture,
  deleteTeacherCourseLecture,
  type TeacherLectureFile,
} from "@/lib/api-client"

interface LectureFileManagerProps {
  courseId: string
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function LectureFileManager({ courseId }: LectureFileManagerProps) {
  const [files, setFiles] = useState<TeacherLectureFile[]>([])
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const loadFiles = async () => {
    setLoading(true)
    try {
      const data = await getTeacherCourseLectures(courseId)
      setFiles(data.files)
    } catch {
      toast.error("Failed to load lecture files")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadFiles()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courseId])

  const handleUpload = async (file: File | null) => {
    if (!file) return
    setUploading(true)
    try {
      const data = await uploadTeacherCourseLecture(courseId, file)
      setFiles((prev) => [data.file, ...prev])
      toast.success(`Uploaded "${data.file.fileName}"`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Upload failed")
    } finally {
      setUploading(false)
      // Reset file input
      if (fileInputRef.current) fileInputRef.current.value = ""
    }
  }

  const handleDelete = async (fileId: string) => {
    setDeletingId(fileId)
    try {
      await deleteTeacherCourseLecture(courseId, fileId)
      setFiles((prev) => prev.filter((f) => f.id !== fileId))
      toast.success("File removed")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Delete failed")
    } finally {
      setDeletingId(null)
    }
  }

  const supportedFormats = [".txt", ".md", ".docx"]

  return (
    <section suppressHydrationWarning>
      <div className="flex items-center gap-2 mb-5" suppressHydrationWarning>
        <BookOpen className="size-5 text-primary" />
        <h2 className="text-lg font-bold text-foreground" suppressHydrationWarning>
          Lecture files
        </h2>
        <Badge variant="secondary" className="text-xs" suppressHydrationWarning>
          AI knowledge base
        </Badge>
      </div>

      <Card suppressHydrationWarning>
        <CardHeader className="pb-3" suppressHydrationWarning>
          <div className="flex items-center justify-between gap-4" suppressHydrationWarning>
            <div suppressHydrationWarning>
              <CardTitle className="text-base font-semibold" suppressHydrationWarning>
                Course materials
              </CardTitle>
              <p className="text-xs text-muted-foreground mt-0.5" suppressHydrationWarning>
                Upload course lecture slides, guides, or reference docs. The AI Tutor uses these to give course-specific guidance. Supported: {supportedFormats.join(", ")}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0" suppressHydrationWarning>
              <input
                ref={fileInputRef}
                type="file"
                className="hidden"
                accept=".txt,.md,.docx"
                onChange={(e) => handleUpload(e.target.files?.[0] ?? null)}
              />
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                suppressHydrationWarning
              >
                {uploading ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Upload className="size-4" />
                )}
                <span suppressHydrationWarning>{uploading ? "Uploading..." : "Upload file"}</span>
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent suppressHydrationWarning>
          {loading ? (
            <div className="flex items-center justify-center py-8" suppressHydrationWarning>
              <Loader2 className="size-6 animate-spin text-muted-foreground" />
            </div>
          ) : files.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-8 text-center" suppressHydrationWarning>
              <FileText className="size-10 text-muted-foreground/30 mb-3" />
              <p className="text-sm text-muted-foreground" suppressHydrationWarning>
                No lecture files yet. Upload course materials to power the AI Tutor&apos;s knowledge base.
              </p>
            </div>
          ) : (
            <div className="space-y-2" suppressHydrationWarning>
              {files.map((file) => (
                <div
                  key={file.id}
                  className="flex items-center justify-between rounded-lg border border-border p-3 gap-3"
                  suppressHydrationWarning
                >
                  <div className="flex items-center gap-3 min-w-0" suppressHydrationWarning>
                    <FileText className="size-5 text-muted-foreground shrink-0" />
                    <div className="min-w-0" suppressHydrationWarning>
                      <p className="text-sm font-medium text-foreground truncate" suppressHydrationWarning>
                        {file.fileName}
                      </p>
                      <div className="flex items-center gap-2 mt-0.5" suppressHydrationWarning>
                        <span className="text-xs text-muted-foreground" suppressHydrationWarning>
                          {formatSize(file.size)}
                        </span>
                        <span className="text-xs text-muted-foreground">·</span>
                        <span className="text-xs text-muted-foreground" suppressHydrationWarning>
                          {new Date(file.createdAt).toLocaleDateString("en-US")}
                        </span>
                        {file.hasExtractedText ? (
                          <Badge className="text-[10px] h-4 px-1 gap-0.5 bg-emerald-500/10 text-emerald-600 border-0" suppressHydrationWarning>
                            <CheckCircle2 className="size-3" />
                            Text extracted
                          </Badge>
                        ) : (
                          <Badge className="text-[10px] h-4 px-1 gap-0.5 bg-amber-500/10 text-amber-600 border-0" suppressHydrationWarning>
                            <AlertCircle className="size-3" />
                            No text
                          </Badge>
                        )}
                      </div>
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-destructive hover:text-destructive hover:bg-destructive/10 h-8 px-2 shrink-0"
                    disabled={deletingId === file.id}
                    onClick={() => handleDelete(file.id)}
                    suppressHydrationWarning
                  >
                    {deletingId === file.id ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Trash2 className="size-4" />
                    )}
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </section>
  )
}
