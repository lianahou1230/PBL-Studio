"use client"

import { useEffect, useRef, useState } from "react"
import { FileText, Upload, Trash2, Loader2, BookOpen, CheckCircle2, AlertCircle, Sparkles, Brain } from "lucide-react"
import { AiCornerDecorations, AiShimmerBar } from "@/components/shared/ai-decorations"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { getTeacherCourseLectures, uploadTeacherCourseLecture, deleteTeacherCourseLecture, type TeacherLectureFile } from "@/lib/api-client"

interface LectureFileManagerProps { courseId: string }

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
    try { setFiles((await getTeacherCourseLectures(courseId)).files) }
    catch { toast.error("Failed to load lecture files") }
    finally { setLoading(false) }
  }

  useEffect(() => { void loadFiles() }, [courseId])

  const handleUpload = async (file: File | null) => {
    if (!file) return; setUploading(true)
    try { const data = await uploadTeacherCourseLecture(courseId, file); setFiles((prev) => [data.file, ...prev]); toast.success(`Uploaded "${data.file.fileName}"`) }
    catch (error) { toast.error(error instanceof Error ? error.message : "Upload failed") }
    finally { setUploading(false); if (fileInputRef.current) fileInputRef.current.value = "" }
  }

  const handleDelete = async (fileId: string) => {
    setDeletingId(fileId)
    try { await deleteTeacherCourseLecture(courseId, fileId); setFiles((prev) => prev.filter((f) => f.id !== fileId)); toast.success("File removed") }
    catch (error) { toast.error(error instanceof Error ? error.message : "Delete failed") }
    finally { setDeletingId(null) }
  }

  const supportedFormats = [".txt", ".md", ".docx", ".pdf"]

  return (
    <section suppressHydrationWarning>
      <div className="flex items-center gap-2 mb-5" suppressHydrationWarning>
        <div className="relative">
          <div className="absolute inset-0 rounded-lg bg-gradient-to-br from-violet-400 to-indigo-500 blur-sm opacity-20" />
          <div className="relative p-1.5 rounded-lg bg-gradient-to-br from-violet-500/10 to-indigo-500/10">
            <Brain className="size-5 text-violet-600" />
          </div>
        </div>
        <h2 className="text-lg font-bold text-foreground" suppressHydrationWarning>Lecture files</h2>
        <Badge className="text-[10px] font-semibold tracking-wide bg-gradient-to-r from-violet-100 to-indigo-100 text-violet-700 border-violet-300/70 gap-1" suppressHydrationWarning>
          <Sparkles className="size-3" /> AI Knowledge Base
        </Badge>
      </div>

      <Card className="relative overflow-visible border-violet-300/70 shadow-md shadow-violet-500/5" suppressHydrationWarning>
        <AiCornerDecorations />
        <AiShimmerBar />
        <div className="absolute inset-0 rounded-xl bg-gradient-to-br from-violet-50/30 via-white to-indigo-50/30 pointer-events-none" />
        <div className="relative">
          <CardHeader className="pb-3" suppressHydrationWarning>
            <div className="flex items-center justify-between gap-4" suppressHydrationWarning>
              <div suppressHydrationWarning>
                <CardTitle className="text-base font-bold flex items-center gap-2" suppressHydrationWarning>
                  <BookOpen className="size-4 text-violet-500" />
                  Course materials
                </CardTitle>
                <p className="text-xs text-muted-foreground mt-1" suppressHydrationWarning>
                  Upload slides, guides, or reference docs. AI Tutor uses these for course-specific guidance. Supports {supportedFormats.join(", ")}.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0" suppressHydrationWarning>
                <input ref={fileInputRef} type="file" className="hidden" accept=".txt,.md,.docx,.pdf" onChange={(e) => handleUpload(e.target.files?.[0] ?? null)} />
                <Button variant="outline" size="sm" className="gap-1.5 h-8 border-violet-300 text-violet-700 hover:bg-violet-50 hover:border-violet-300 transition-all duration-200" disabled={uploading} onClick={() => fileInputRef.current?.click()} suppressHydrationWarning>
                  {uploading ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}
                  <span suppressHydrationWarning>{uploading ? "Uploading..." : "Upload file"}</span>
                </Button>
              </div>
            </div>
          </CardHeader>

          <CardContent suppressHydrationWarning>
            {loading ? (
              <div className="flex items-center justify-center py-8"><Loader2 className="size-6 animate-spin text-violet-300" /></div>
            ) : files.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-8 text-center" suppressHydrationWarning>
                <div className="p-3 rounded-xl bg-violet-50 mb-3"><FileText className="size-8 text-violet-200" /></div>
                <p className="text-sm text-muted-foreground">No lecture files yet. Upload course materials to power the AI Tutor's knowledge base.</p>
              </div>
            ) : (
              <div className="space-y-2" suppressHydrationWarning>
                {files.map((file) => (
                  <div key={file.id} className="flex items-center justify-between rounded-xl border border-violet-200/70 bg-white/80 backdrop-blur-sm p-3 gap-3 hover:border-violet-300 hover:shadow-sm transition-all duration-200" suppressHydrationWarning>
                    <div className="flex items-center gap-3 min-w-0" suppressHydrationWarning>
                      <div className="p-1.5 rounded-lg bg-violet-50 shrink-0"><FileText className="size-4 text-violet-400" /></div>
                      <div className="min-w-0" suppressHydrationWarning>
                        <p className="text-sm font-medium text-foreground truncate" suppressHydrationWarning>{file.fileName}</p>
                        <div className="flex items-center gap-2 mt-0.5" suppressHydrationWarning>
                          <span className="text-xs text-muted-foreground">{formatSize(file.size)}</span>
                          <span className="text-xs text-muted-foreground">·</span>
                          <span className="text-xs text-muted-foreground">{new Date(file.createdAt).toLocaleDateString("en-US")}</span>
                          {file.hasExtractedText ? (
                            <Badge className="text-[10px] h-4 px-1.5 gap-0.5 bg-emerald-50 text-emerald-600 border-emerald-200 font-medium" suppressHydrationWarning>
                              <CheckCircle2 className="size-3" /> Text extracted
                            </Badge>
                          ) : (
                            <Badge className="text-[10px] h-4 px-1.5 gap-0.5 bg-amber-50 text-amber-600 border-amber-200 font-medium" suppressHydrationWarning>
                              <AlertCircle className="size-3" /> No text
                            </Badge>
                          )}
                        </div>
                      </div>
                    </div>
                    <Button variant="ghost" size="sm" className="text-muted-foreground hover:text-red-500 hover:bg-red-50 h-8 px-2 shrink-0 transition-colors duration-200" disabled={deletingId === file.id} onClick={() => handleDelete(file.id)} suppressHydrationWarning>
                      {deletingId === file.id ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </div>
      </Card>
    </section>
  )
}
