"use client"

import { useEffect, useState } from "react"
import { Bot, Brain, Download, FileDown, Loader2, MessageCircle, Save, Search, Sparkles, User } from "lucide-react"
import { AiCornerDecorations, AiShimmerBar } from "@/components/shared/ai-decorations"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Textarea } from "@/components/ui/textarea"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  generateThinkingAnalysis, getAIInteractions, getAIInteractionsExportUrl,
  getThinkingAnalyses, getThinkingAnalysisExportUrl, getThinkingRubric, saveThinkingRubric,
  type AIInteraction, type StudentThinkingResult, type ThinkingRubric,
} from "@/lib/api-client"

interface ThinkingAnalysisProps { courseId: string }

export function ThinkingAnalysis({ courseId }: ThinkingAnalysisProps) {
  const [rubric, setRubric] = useState<ThinkingRubric | null>(null)
  const [rubricName, setRubricName] = useState("")
  const [rubricCriteria, setRubricCriteria] = useState("")
  const [savingRubric, setSavingRubric] = useState(false)
  const [showRubricEditor, setShowRubricEditor] = useState(false)
  const [students, setStudents] = useState<Array<{ id: string; name: string }>>([])
  const [stages, setStages] = useState<Array<{ id: string; name: string }>>([])
  const [selectedStudent, setSelectedStudent] = useState("")
  const [selectedStage, setSelectedStage] = useState("")
  const [analyzing, setAnalyzing] = useState(false)
  const [analyses, setAnalyses] = useState<StudentThinkingResult[]>([])
  const [interactions, setInteractions] = useState<AIInteraction[]>([])
  const [loadingInteractions, setLoadingInteractions] = useState(false)

  useEffect(() => {
    getThinkingRubric(courseId).then((r) => { if (r.rubric) { setRubric(r.rubric); setRubricName(r.rubric.name); setRubricCriteria(r.rubric.criteria) } }).catch(() => {})
  }, [courseId])

  useEffect(() => {
    import("@/lib/api-client").then(({ getTeacherCourseDetail }) => {
      getTeacherCourseDetail(courseId).then(({ course }) => {
        setStudents(course.students.map((s: { id: string; name: string }) => ({ id: s.id, name: s.name })))
        const seen = new Map<string, { id: string; name: string }>()
        course.projects.forEach((p: { name: string; stages: Array<{ id: string; name: string }> }) => {
          p.stages.forEach((s) => { const k = s.name.toLowerCase().replace(/\s+/g, "_"); if (!seen.has(k)) seen.set(k, s) })
        })
        setStages([...seen.values()])
      }).catch(() => {})
    })
    getThinkingAnalyses(courseId).then((r) => setAnalyses(r.analyses)).catch(() => {})
  }, [courseId])

  const handleSaveRubric = async () => {
    if (!rubricName.trim() || !rubricCriteria.trim()) { toast.error("Fill in name and criteria"); return }
    setSavingRubric(true)
    try { const r = await saveThinkingRubric(courseId, { name: rubricName, criteria: rubricCriteria }); setRubric(r.rubric); setShowRubricEditor(false); toast.success("Rubric saved") }
    catch (e) { toast.error(e instanceof Error ? e.message : "Save failed") }
    finally { setSavingRubric(false) }
  }

  const handleAnalyze = async () => {
    if (!selectedStudent || !selectedStage) { toast.error("Select student and stage"); return }
    if (!rubric) { toast.error("Set up rubric first"); return }
    setAnalyzing(true)
    try { const r = await generateThinkingAnalysis(courseId, { studentId: selectedStudent, stageId: selectedStage }); setAnalyses((prev) => [r.analysis, ...prev]); toast.success("Analysis complete") }
    catch (e) { toast.error(e instanceof Error ? e.message : "Analysis failed") }
    finally { setAnalyzing(false) }
  }

  const handleViewInteractions = async () => {
    if (!selectedStudent) return; setLoadingInteractions(true)
    try { setInteractions((await getAIInteractions(courseId, selectedStudent, selectedStage || undefined)).interactions) }
    catch { toast.error("Failed to load") }
    finally { setLoadingInteractions(false) }
  }

  const roleBadge = (role: string) => role === "pm" ? "PM" : role === "pj" ? "PjM" : "Tech"

  return (
    <section suppressHydrationWarning>
      <div className="flex items-center gap-2 mb-5" suppressHydrationWarning>
        <div className="relative">
          <div className="absolute inset-0 rounded-lg bg-gradient-to-br from-violet-400 to-indigo-500 blur-sm opacity-20" />
          <div className="relative p-1.5 rounded-lg bg-gradient-to-br from-violet-500/10 to-indigo-500/10">
            <Brain className="size-5 text-violet-600" />
          </div>
        </div>
        <h2 className="text-lg font-bold text-foreground">Thinking Analysis</h2>
        <Badge className="text-[10px] font-semibold tracking-wide bg-gradient-to-r from-violet-100 to-indigo-100 text-violet-700 border-violet-300/70 gap-1">
          <Sparkles className="size-3" /> AI Powered
        </Badge>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left column */}
        <div className="space-y-4">
          {/* Rubric card */}
          <Card className="relative overflow-visible border-violet-300/70 shadow-md shadow-violet-500/5">
            <AiCornerDecorations />
            <AiShimmerBar />
            <div className="absolute inset-0 rounded-xl bg-gradient-to-br from-violet-50/40 via-white to-indigo-50/40 pointer-events-none" />
            <div className="relative">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base flex items-center gap-2">
                    <Sparkles className="size-4 text-violet-500" />
                    Evaluation Rubric
                  </CardTitle>
                  <Button variant="ghost" size="sm" className="text-violet-600 hover:bg-violet-50 text-xs h-7" onClick={() => setShowRubricEditor((v) => !v)}>
                    {rubric ? "Edit" : "Create"}
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                {rubric && !showRubricEditor ? (
                  <div className="text-sm space-y-2">
                    <p className="font-semibold text-foreground">{rubric.name}</p>
                    <p className="text-muted-foreground whitespace-pre-wrap leading-relaxed text-xs">{rubric.criteria}</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <Input placeholder="Rubric name" value={rubricName} onChange={(e) => setRubricName(e.target.value)} className="h-9 text-sm border-violet-300 focus-visible:border-violet-400" />
                    <Textarea placeholder="Define evaluation criteria..." value={rubricCriteria} onChange={(e) => setRubricCriteria(e.target.value)} className="min-h-[200px] text-sm resize-none border-violet-300 focus-visible:border-violet-400" />
                    <Button size="sm" onClick={handleSaveRubric} disabled={savingRubric} className="w-full gap-1.5 bg-gradient-to-r from-violet-500 to-indigo-600 hover:from-violet-600 hover:to-indigo-700 shadow-md shadow-violet-500/20 transition-all duration-200">
                      {savingRubric ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />} Save Rubric
                    </Button>
                  </div>
                )}
              </CardContent>
            </div>
          </Card>

          {/* Analyze card */}
          <Card className="relative overflow-visible border-violet-300/70 shadow-md shadow-violet-500/5">
            <AiCornerDecorations />
            <div className="absolute inset-0 rounded-xl bg-gradient-to-br from-violet-50/30 via-white to-indigo-50/30 pointer-events-none" />
            <div className="relative">
              <CardHeader className="pb-2">
                <CardTitle className="text-base flex items-center gap-2">
                  <Bot className="size-4 text-violet-500" /> Analyze Student
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <Select value={selectedStudent} onValueChange={setSelectedStudent}>
                  <SelectTrigger className="h-9 text-sm border-violet-300/80"><SelectValue placeholder="Select student" /></SelectTrigger>
                  <SelectContent>{students.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
                </Select>
                <Select value={selectedStage} onValueChange={setSelectedStage}>
                  <SelectTrigger className="h-9 text-sm border-violet-300/80"><SelectValue placeholder="Select stage" /></SelectTrigger>
                  <SelectContent>{stages.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
                </Select>
                <div className="flex gap-2">
                  <Button size="sm" className="flex-1 gap-1.5 bg-gradient-to-r from-violet-500 to-indigo-600 hover:from-violet-600 hover:to-indigo-700 shadow-md shadow-violet-500/20 transition-all duration-200" disabled={analyzing || !selectedStudent || !selectedStage} onClick={handleAnalyze}>
                    {analyzing ? <Loader2 className="size-4 animate-spin" /> : <Brain className="size-4" />}
                    {analyzing ? "Analyzing..." : "Analyze Thinking"}
                  </Button>
                  <Button size="sm" variant="outline" className="gap-1.5 border-violet-300 text-violet-700 hover:bg-violet-50 transition-all duration-200" disabled={!selectedStudent} onClick={handleViewInteractions}>
                    <MessageCircle className="size-4" /> Chats
                  </Button>
                </div>
                <div className="flex gap-2 pt-1">
                  <a href={getThinkingAnalysisExportUrl(courseId, selectedStudent || undefined)} className="flex-1" target="_blank" rel="noreferrer">
                    <Button size="sm" variant="outline" className="w-full gap-1 text-xs border-violet-300 text-violet-700 hover:bg-violet-50" disabled={analyses.length === 0}>
                      <Download className="size-3.5" /> Analysis CSV
                    </Button>
                  </a>
                  <a href={getAIInteractionsExportUrl(courseId, selectedStudent || undefined, selectedStage || undefined)} className="flex-1" target="_blank" rel="noreferrer">
                    <Button size="sm" variant="outline" className="w-full gap-1 text-xs border-violet-300 text-violet-700 hover:bg-violet-50">
                      <FileDown className="size-3.5" /> Chats CSV
                    </Button>
                  </a>
                </div>
              </CardContent>
            </div>
          </Card>
        </div>

        {/* Right column */}
        <div className="lg:col-span-2 space-y-4">
          {interactions.length > 0 && (
            <Card className="relative overflow-hidden border-violet-300/70 shadow-md">
              <div className="absolute inset-0 bg-gradient-to-br from-violet-50/20 via-white to-indigo-50/20 pointer-events-none" />
              <div className="relative">
                <CardHeader className="pb-2">
                  <CardTitle className="text-base flex items-center justify-between">
                    <span className="flex items-center gap-2"><MessageCircle className="size-4 text-violet-500" /> AI Tutor Interactions ({interactions.length})</span>
                    <Button variant="ghost" size="sm" className="text-xs h-7" onClick={() => setInteractions([])}>Clear</Button>
                  </CardTitle>
                </CardHeader>
                <CardContent className="max-h-[400px] overflow-y-auto space-y-2">
                  {interactions.map((m) => (
                    <div key={m.id} className={`rounded-xl border p-3 text-sm transition-all duration-200 ${m.type === "user" ? "bg-violet-50/50 border-violet-300/70" : "bg-white/80 border-indigo-100/60 backdrop-blur-sm"}`}>
                      <div className="flex items-center gap-2 mb-1.5">
                        {m.type === "user" ? <User className="size-3 text-violet-400" /> : <Bot className="size-3 text-indigo-400" />}
                        <span className="font-semibold text-xs">{m.studentName}</span>
                        <Badge className="text-[10px] h-4 px-1 bg-gradient-to-r from-violet-100 to-indigo-100 text-violet-700 border-0 font-medium">{roleBadge(m.role)}</Badge>
                        <span className="text-[10px] text-muted-foreground ml-auto">{m.time}</span>
                      </div>
                      <p className="text-xs leading-relaxed whitespace-pre-wrap text-muted-foreground">{m.content.slice(0, 300)}</p>
                    </div>
                  ))}
                </CardContent>
              </div>
            </Card>
          )}

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm text-foreground">Analysis Results ({analyses.length})</h3>
              {analyses.length > 0 && (
                <a href={getThinkingAnalysisExportUrl(courseId)} target="_blank" rel="noreferrer">
                  <Button size="sm" variant="outline" className="gap-1 text-xs border-violet-300 text-violet-700 hover:bg-violet-50"><Download className="size-3.5" /> Export All</Button>
                </a>
              )}
            </div>
            {analyses.length === 0 ? (
              <Card className="border-dashed border-violet-300/70">
                <CardContent className="flex flex-col items-center py-8 text-center">
                  <div className="p-3 rounded-xl bg-violet-50 mb-3"><Brain className="size-8 text-violet-200" /></div>
                  <p className="text-sm text-muted-foreground">No analyses yet. Select a student and stage, then click Analyze Thinking.</p>
                </CardContent>
              </Card>
            ) : (
              analyses.map((a) => (
                <Card key={a.id} className="relative overflow-hidden border-violet-200/70 shadow-sm hover:shadow-md hover:border-violet-300 transition-all duration-200">
                  <div className="absolute inset-0 bg-gradient-to-br from-violet-50/20 via-white to-white pointer-events-none" />
                  <CardContent className="relative pt-4">
                    <div className="flex items-center gap-2 mb-3">
                      <Badge variant="outline" className="gap-1 border-violet-300 text-violet-700"><User className="size-3" />{a.studentName}</Badge>
                      <Badge variant="secondary" className="text-xs">{a.stageId?.slice(0, 8) ?? "N/A"}</Badge>
                      <span className="text-xs text-muted-foreground ml-auto">{new Date(a.createdAt).toLocaleString("en-US")}</span>
                    </div>
                    <div className="text-sm leading-relaxed whitespace-pre-wrap">{a.content}</div>
                  </CardContent>
                </Card>
              ))
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
