"use client"

import { useEffect, useRef, useState } from "react"
import { ChevronDown, ChevronUp, Lightbulb, ListChecks, Loader2, Monitor, Send, Sparkles } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"
import { AiCornerDecorations, AiShimmerBar } from "@/components/shared/ai-decorations"
import { CursorSprite } from "@/components/shared/cursor-sprite"
import { chatWithAITutor, loadAITutorHistory, type AITutorMessage, type AITutorRole } from "@/lib/api-client"

interface AITutorPanelProps {
  projectId: string
  stageId: string
  stageName: string
}

interface TutorRoleDef {
  key: AITutorRole
  label: string
  shortLabel: string
  icon: React.ReactNode
  color: string
  glow: string
  bg: string
  border: string
  tabBg: string
  welcome: string
  questions: string[]
}

const ROLES: TutorRoleDef[] = [
  {
    key: "pm", label: "Product Manager", shortLabel: "PM",
    icon: <Lightbulb className="size-4" />,
    color: "text-amber-500", glow: "shadow-amber-500/20",
    bg: "bg-amber-50/90", border: "border-amber-200/60",
    tabBg: "bg-amber-50 border-amber-200",
    welcome: "I'm your Product Manager mentor. I help with user research, problem definition, feature scoping, and product strategy.",
    questions: ["Who are our core users and what do they really need?", "How do we scope an MVP for this stage?", "What user research should we do right now?"],
  },
  {
    key: "pj", label: "Project Manager", shortLabel: "PjM",
    icon: <ListChecks className="size-4" />,
    color: "text-blue-500", glow: "shadow-blue-500/20",
    bg: "bg-blue-50/90", border: "border-blue-200/60",
    tabBg: "bg-blue-50 border-blue-200",
    welcome: "I'm your Project Manager coach. I help with task breakdown, timeline planning, risk management, and team coordination.",
    questions: ["How should we break down this stage into tasks?", "What's a realistic timeline for this deliverable?", "How do we divide work across the team?"],
  },
  {
    key: "tech", label: "Tech Mentor", shortLabel: "Tech",
    icon: <Monitor className="size-4" />,
    color: "text-emerald-500", glow: "shadow-emerald-500/20",
    bg: "bg-emerald-50/90", border: "border-emerald-200/60",
    tabBg: "bg-emerald-50 border-emerald-200",
    welcome: "I'm your Technical Mentor. I help with system design, technology choices, debugging approaches, and code quality.",
    questions: ["What tech stack makes sense for this project?", "How should we architect this feature?", "How do we evaluate the technical trade-offs?"],
  },
]

const EMPTY_ROLE_RECORD: Record<AITutorRole, AITutorMessage[]> = { pm: [], pj: [], tech: [] }

export function AITutorPanel({ projectId, stageId, stageName }: AITutorPanelProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [activeRole, setActiveRole] = useState<AITutorRole>("pm")
  const [roleMessages, setRoleMessages] = useState<Record<AITutorRole, AITutorMessage[]>>(EMPTY_ROLE_RECORD)
  const [input, setInput] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  const [loadingHistory, setLoadingHistory] = useState(false)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const loadedRolesRef = useRef<Set<string>>(new Set())
  const panelRef = useRef<HTMLDivElement>(null)

  const currentRole = ROLES.find((r) => r.key === activeRole) ?? ROLES[0]
  const messages = roleMessages[activeRole]

  const loadHistory = async (role: AITutorRole) => {
    if (loadedRolesRef.current.has(role)) return
    setLoadingHistory(true)
    try {
      const data = await loadAITutorHistory(projectId, stageId, role)
      if (data.messages.length > 0) setRoleMessages((prev) => ({ ...prev, [role]: data.messages }))
      loadedRolesRef.current.add(role)
    } catch { /* silent */ }
    finally { setLoadingHistory(false) }
  }

  useEffect(() => {
    loadedRolesRef.current.clear()
    setRoleMessages(EMPTY_ROLE_RECORD)
    if (isOpen) void loadHistory(activeRole)
  }, [stageId])

  useEffect(() => {
    if (isOpen) {
      requestAnimationFrame(() => inputRef.current?.focus({ preventScroll: true }))
      void loadHistory(activeRole)
    }
  }, [isOpen])

  useEffect(() => {
    if (messages.length > 0) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" })
    }
  }, [messages, isLoading])

  const handleSend = async () => {
    const trimmed = input.trim()
    if (!trimmed || isLoading) return
    const userMessage: AITutorMessage = { role: "user", content: trimmed }
    const updatedMessages = [...messages, userMessage]
    setRoleMessages((prev) => ({ ...prev, [activeRole]: updatedMessages }))
    setInput("")
    setIsLoading(true)
    try {
      const result = await chatWithAITutor(projectId, { stageId, role: activeRole, messages: updatedMessages })
      setRoleMessages((prev) => ({ ...prev, [activeRole]: [...prev[activeRole], { role: "assistant", content: result.reply.content }] }))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "AI Tutor is unavailable right now")
      setRoleMessages((prev) => ({ ...prev, [activeRole]: prev[activeRole].slice(0, -1) }))
    } finally { setIsLoading(false) }
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void handleSend() }
  }

  const handleRoleSwitch = (role: AITutorRole) => {
    if (role === activeRole || isLoading) return
    setActiveRole(role); void loadHistory(role)
  }

  return (
    <div ref={panelRef} className="relative rounded-2xl overflow-visible border-2 border-violet-300/80 shadow-lg shadow-violet-500/5">
      {/* Cursor-following sprite */}
      <CursorSprite containerRef={panelRef} active={isOpen} />
      {/* Corner decorations */}
      <AiCornerDecorations />
      <AiShimmerBar />
      {/* Animated gradient border glow */}
      <div className="absolute inset-0 rounded-2xl bg-gradient-to-br from-violet-400/5 via-fuchsia-400/5 to-indigo-400/5 pointer-events-none" />
      <div className="absolute -inset-px rounded-2xl bg-gradient-to-r from-violet-400/20 via-fuchsia-400/20 to-indigo-400/20 opacity-0 hover:opacity-100 transition-opacity duration-700 pointer-events-none" />

      <div className="relative z-10">
        {/* Header */}
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          className="w-full flex items-center justify-between gap-4 px-6 py-4 bg-gradient-to-r from-violet-500/[0.08] via-fuchsia-500/[0.06] to-indigo-500/[0.08] hover:from-violet-500/[0.14] hover:to-indigo-500/[0.14] transition-all duration-300"
        >
          <div className="flex items-center gap-4 shrink-0">
            <div className="relative">
              <div className="absolute inset-0 rounded-xl bg-gradient-to-br from-violet-400 to-indigo-500 blur-md opacity-40" />
              <div className="relative p-3 rounded-xl bg-gradient-to-br from-violet-500 to-indigo-600 shadow-lg shadow-violet-500/30">
                <Sparkles className="size-6 text-white" />
              </div>
            </div>
            <div className="text-left">
              <div className="flex items-center gap-2.5">
                <h3 className="font-bold text-foreground text-lg">AI Tutor</h3>
                <span className="text-[10px] font-semibold tracking-wide uppercase text-violet-600 bg-violet-100 px-2.5 py-1 rounded-full flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-violet-500 animate-pulse" />
                  AI Powered
                </span>
              </div>
              {isOpen && <p className="text-sm text-muted-foreground mt-0.5">Asking as {currentRole.shortLabel} · {stageName}</p>}
            </div>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            {!isOpen && (
              <span className="text-sm font-semibold text-violet-600 bg-violet-100/80 px-4 py-2 rounded-full animate-pulse hidden sm:inline">
                Tap to ask AI
              </span>
            )}
            {isOpen ? (
              <div className="p-1.5 rounded-full bg-violet-100"><ChevronUp className="size-5 text-violet-500 shrink-0" /></div>
            ) : (
              <div className="p-1.5 rounded-full bg-violet-100"><ChevronDown className="size-5 text-violet-500 shrink-0" /></div>
            )}
          </div>
        </button>

        {/* Unified role switcher — pills when collapsed, full tabs when expanded */}
        <div className={cn(
          "flex gap-1.5 transition-all duration-[1200ms] ease-in-out bg-gradient-to-r from-violet-50/20 via-white to-violet-50/20",
          isOpen
            ? "px-3 pt-3 border-t border-violet-200/70"
            : "px-6 pb-4 pt-1 border-t border-transparent"
        )}>
          {ROLES.map((role) => {
            const active = activeRole === role.key
            return (
              <button
                key={role.key} type="button" disabled={isLoading}
                onClick={() => {
                  if (!isOpen) { setIsOpen(true); setActiveRole(role.key) }
                  else handleRoleSwitch(role.key)
                }}
                className={cn(
                  "transition-all duration-[1200ms] ease-in-out",
                  isOpen
                    ? cn(
                        "flex-1 flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-semibold rounded-t-xl",
                        active
                          ? `${role.bg} ${role.color} ${role.border} border border-b-white shadow-sm -mb-px relative z-10`
                          : "text-muted-foreground/70 hover:text-foreground hover:bg-muted/50 border border-transparent",
                      )
                    : cn(
                        "inline-flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-full border font-semibold hover:scale-105 hover:shadow-sm",
                        role.border, role.color, role.bg,
                      ) + " transition-all duration-[1200ms] ease-in-out"
                )}
              >
                <span className={cn("transition-transform duration-[1200ms]", active && isOpen && "scale-110")}>{role.icon}</span>
                <span className={cn("transition-all duration-[1200ms]", isOpen ? "inline" : "inline")}>
                  {isOpen ? (
                    <span className="hidden sm:inline">{role.label}</span>
                  ) : role.shortLabel}
                </span>
                {isOpen && <span className="sm:hidden">{role.shortLabel}</span>}
                {roleMessages[role.key].length > 0 && (
                  <span className={cn("text-[10px] px-1.5 py-0.5 rounded-full leading-none font-bold transition-all duration-[1200ms]",
                    active && isOpen ? "bg-black/5" : "bg-muted-foreground/10"
                  )}>
                    {roleMessages[role.key].length}
                  </span>
                )}
              </button>
            )
          })}
        </div>

        {isOpen && (
          <div>

            {/* Messages */}
            <div className="h-[460px] overflow-y-auto px-5 py-4 space-y-4 bg-gradient-to-b from-violet-50/15 via-white to-indigo-50/10">
              {loadingHistory ? (
                <div className="flex flex-col items-center justify-center h-full gap-3">
                  <div className="relative">
                    <div className="absolute inset-0 rounded-full bg-violet-400 blur-md opacity-20 animate-pulse" />
                    <Loader2 className="size-8 animate-spin text-violet-400 relative" />
                  </div>
                  <span className="text-sm text-muted-foreground">Loading your conversations...</span>
                </div>
              ) : messages.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-center gap-5">
                  <div className={cn("relative p-4 rounded-2xl shadow-lg", currentRole.bg, currentRole.border, "border", currentRole.glow)}>
                    <div className="absolute inset-0 rounded-2xl bg-gradient-to-br from-white/50 to-transparent" />
                    <span className={cn("relative", currentRole.color)}>{currentRole.icon}</span>
                  </div>
                  <div className="max-w-sm">
                    <p className="text-base font-bold text-foreground mb-1.5">
                      <span className={currentRole.color}>{currentRole.label}</span> Mentor
                    </p>
                    <p className="text-sm text-muted-foreground mb-5 leading-relaxed">{currentRole.welcome}</p>
                    <div className="flex flex-wrap gap-2 justify-center">
                      {currentRole.questions.map((question) => (
                        <button
                          key={question} type="button"
                          className={cn("text-xs px-3.5 py-2 rounded-xl border-2 text-left transition-all duration-200 hover:scale-[1.02]", currentRole.border, currentRole.color, "bg-white hover:shadow-md", currentRole.glow)}
                          style={{ maxWidth: 260 }}
                          onClick={() => { setInput(question); inputRef.current?.focus({ preventScroll: true }) }}
                        >{question}</button>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <>{messages.map((msg, idx) => (
                  <div key={idx} className={cn("flex gap-3", msg.role === "user" ? "justify-end" : "justify-start")}>
                    {msg.role === "assistant" && (
                      <div className={cn("relative p-2 rounded-xl shrink-0 self-start mt-1 shadow-md", currentRole.bg, currentRole.border, "border", currentRole.glow)}>
                        <span className={currentRole.color}>{currentRole.icon}</span>
                      </div>
                    )}
                    <div className={cn("rounded-2xl px-5 py-3.5 max-w-[78%] text-sm leading-relaxed shadow-md",
                      msg.role === "user"
                        ? "bg-gradient-to-br from-violet-500 to-indigo-600 text-white shadow-violet-500/20"
                        : `${currentRole.bg} ${currentRole.border} border backdrop-blur-sm`
                    )}>
                      <p className="whitespace-pre-wrap">{msg.content}</p>
                    </div>
                  </div>
                ))}</>
              )}
              {isLoading && (
                <div className="flex gap-3 justify-start">
                  <div className={cn("p-2 rounded-xl shrink-0 shadow-md", currentRole.bg, currentRole.border, "border")}>
                    <span className={currentRole.color}>{currentRole.icon}</span>
                  </div>
                  <div className={cn("rounded-2xl px-5 py-3.5 shadow-md flex items-center gap-2.5", currentRole.bg, currentRole.border, "border")}>
                    <div className="flex gap-1">
                      <span className="w-2 h-2 rounded-full bg-violet-400 animate-bounce" style={{ animationDelay: "0ms" }} />
                      <span className="w-2 h-2 rounded-full bg-violet-400 animate-bounce" style={{ animationDelay: "150ms" }} />
                      <span className="w-2 h-2 rounded-full bg-violet-400 animate-bounce" style={{ animationDelay: "300ms" }} />
                    </div>
                    <span className="text-sm text-muted-foreground font-medium">AI thinking...</span>
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Input */}
            <div className="p-4 bg-gradient-to-r from-violet-50/30 via-white to-indigo-50/20 border-t border-violet-200/70">
              <div className="flex gap-3">
                <Textarea
                  ref={inputRef} value={input}
                  onChange={(e) => setInput(e.target.value)} onKeyDown={handleKeyDown}
                  placeholder={`Ask the ${currentRole.label} mentor...`}
                  className="min-h-[54px] max-h-[140px] resize-none text-sm border-violet-200/80 focus-visible:border-violet-400 focus-visible:ring-violet-200 rounded-xl transition-all duration-200"
                  rows={2} disabled={isLoading}
                />
                <Button type="button" size="icon"
                  className="shrink-0 h-[54px] w-[54px] rounded-xl bg-gradient-to-br from-violet-500 to-indigo-600 hover:from-violet-600 hover:to-indigo-700 shadow-lg shadow-violet-500/25 hover:shadow-violet-500/40 transition-all duration-200 hover:scale-[1.02]"
                  disabled={!input.trim() || isLoading} onClick={() => void handleSend()}
                >
                  {isLoading ? <Loader2 className="size-5 animate-spin" /> : <Send className="size-5" />}
                </Button>
              </div>
              <p className="text-[10px] text-muted-foreground/60 mt-2.5 text-center tracking-wide">
                AI responses are generated · Switch tabs for different perspectives · Use as a learning aid only
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
