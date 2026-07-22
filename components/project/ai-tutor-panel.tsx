"use client"

import { useEffect, useRef, useState } from "react"
import { ChevronDown, ChevronUp, Lightbulb, ListChecks, Loader2, Monitor, Send, Sparkles } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"
import { chatWithAITutor, loadAITutorHistory, type AITutorMessage, type AITutorRole } from "@/lib/api-client"

interface AITutorPanelProps {
  projectId: string
  stageId: string
  stageName: string
}

// ─── Role definitions ────────────────────────────────────────

interface TutorRoleDef {
  key: AITutorRole
  label: string
  shortLabel: string
  icon: React.ReactNode
  color: string        // tailwind color class for accents
  bg: string           // light tinted bg
  border: string       // border color
  tabBg: string        // active tab background
  welcome: string
  questions: string[]
}

const ROLES: TutorRoleDef[] = [
  {
    key: "pm",
    label: "Product Manager",
    shortLabel: "PM",
    icon: <Lightbulb className="size-4" />,
    color: "text-amber-600",
    bg: "bg-amber-50",
    border: "border-amber-200",
    tabBg: "bg-amber-50 border-amber-200",
    welcome: "I'm your Product Manager mentor. I help with user research, problem definition, feature scoping, and product strategy. Ask me about your users, your value proposition, or how to prioritize features.",
    questions: [
      "Who are our core users and what do they really need?",
      "How do we scope an MVP for this stage?",
      "What user research should we do right now?",
      "How do we know if our solution actually solves the problem?",
    ],
  },
  {
    key: "pj",
    label: "Project Manager",
    shortLabel: "PjM",
    icon: <ListChecks className="size-4" />,
    color: "text-blue-600",
    bg: "bg-blue-50",
    border: "border-blue-200",
    tabBg: "bg-blue-50 border-blue-200",
    welcome: "I'm your Project Manager coach. I help with task breakdown, timeline planning, risk management, and team coordination. Ask me about milestones, dependencies, or how to keep the team on track.",
    questions: [
      "How should we break down this stage into tasks?",
      "What's a realistic timeline for this deliverable?",
      "What risks should we plan for right now?",
      "How do we divide work across the team effectively?",
    ],
  },
  {
    key: "tech",
    label: "Tech Mentor",
    shortLabel: "Tech",
    icon: <Monitor className="size-4" />,
    color: "text-emerald-600",
    bg: "bg-emerald-50",
    border: "border-emerald-200",
    tabBg: "bg-emerald-50 border-emerald-200",
    welcome: "I'm your Technical Mentor. I help with system design, technology choices, debugging approaches, and code quality. Ask me about architecture, tools, or how to approach a technical challenge.",
    questions: [
      "What tech stack makes sense for this project?",
      "How should we architect this feature?",
      "What's the simplest approach to test this idea?",
      "How do we evaluate the technical trade-offs here?",
    ],
  },
]

// ─── Component ────────────────────────────────────────────────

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

  const currentRole = ROLES.find((r) => r.key === activeRole) ?? ROLES[0]
  const messages = roleMessages[activeRole]

  // Load conversation history from DB
  const loadHistory = async (role: AITutorRole) => {
    if (loadedRolesRef.current.has(role)) return
    setLoadingHistory(true)
    try {
      const data = await loadAITutorHistory(projectId, stageId, role)
      if (data.messages.length > 0) {
        setRoleMessages((prev) => ({ ...prev, [role]: data.messages }))
      }
      loadedRolesRef.current.add(role)
    } catch {
      // Silently fail — user can still chat fresh
    } finally {
      setLoadingHistory(false)
    }
  }

  // Reload history when stage changes
  useEffect(() => {
    loadedRolesRef.current.clear()
    setRoleMessages(EMPTY_ROLE_RECORD)
    if (isOpen) {
      void loadHistory(activeRole)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stageId])

  // When panel opens, load history for active role (no scroll jump)
  useEffect(() => {
    if (isOpen) {
      requestAnimationFrame(() => {
        inputRef.current?.focus({ preventScroll: true })
      })
      void loadHistory(activeRole)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen])

  // Scroll to bottom when messages change
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" })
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
      const result = await chatWithAITutor(projectId, {
        stageId,
        role: activeRole,
        messages: updatedMessages,
      })
      setRoleMessages((prev) => ({
        ...prev,
        [activeRole]: [
          ...prev[activeRole],
          { role: "assistant", content: result.reply.content },
        ],
      }))
    } catch (error) {
      const message = error instanceof Error ? error.message : "AI Tutor is unavailable right now"
      toast.error(message)
      setRoleMessages((prev) => ({
        ...prev,
        [activeRole]: prev[activeRole].slice(0, -1),
      }))
    } finally {
      setIsLoading(false)
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault()
      void handleSend()
    }
  }

  const handleRoleSwitch = (role: AITutorRole) => {
    if (role === activeRole || isLoading) return
    setActiveRole(role)
    void loadHistory(role)
  }

  return (
    <div className="border-2 border-primary/20 rounded-2xl bg-gradient-to-b from-primary/5 to-background shadow-lg shadow-primary/5 overflow-hidden">
      {/* Header */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="w-full flex items-center justify-between gap-3 px-6 py-4 bg-gradient-to-r from-primary/10 via-accent/5 to-primary/10 hover:from-primary/15 hover:to-primary/15 transition-colors"
      >
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-gradient-to-br from-primary to-accent shadow-md shadow-primary/20">
            <Sparkles className="size-5 text-primary-foreground" />
          </div>
          <div className="text-left">
            <h3 className="font-bold text-foreground flex items-center gap-2 text-base">
              AI Tutor
              <span className="text-[11px] font-medium text-primary bg-primary/10 px-2 py-0.5 rounded-full">
                AI Powered
              </span>
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              {isOpen
                ? `Asking as ${currentRole.shortLabel} · Stage: ${stageName}`
                : "Product, Project & Tech mentors — ask anything"}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {!isOpen && (
            <span className="text-xs text-primary font-medium bg-primary/10 px-3 py-1 rounded-full">
              Click to open
            </span>
          )}
          {isOpen ? (
            <ChevronUp className="size-5 text-primary shrink-0" />
          ) : (
            <ChevronDown className="size-5 text-primary shrink-0" />
          )}
        </div>
      </button>

      {/* Chat body */}
      {isOpen && (
        <div>
          {/* Role tabs — colorful accent backgrounds */}
          <div className="flex border-b-2 border-primary/10 bg-muted/30 px-2 pt-2 gap-1">
            {ROLES.map((role) => {
              const isActive = activeRole === role.key
              return (
                <button
                  key={role.key}
                  type="button"
                  disabled={isLoading}
                  onClick={() => handleRoleSwitch(role.key)}
                  className={cn(
                    "flex-1 flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-semibold rounded-t-lg transition-all",
                    isActive
                      ? `${role.bg} ${role.color} border border-b-0 ${role.border} shadow-sm -mb-[2px] relative z-10`
                      : "text-muted-foreground hover:text-foreground hover:bg-muted/50 border border-transparent",
                  )}
                >
                  <span className={isActive ? "" : "opacity-50"}>{role.icon}</span>
                  <span className="hidden sm:inline">{role.label}</span>
                  <span className="sm:hidden">{role.shortLabel}</span>
                  {roleMessages[role.key].length > 0 && (
                    <span className={cn(
                      "text-[10px] px-1.5 py-0.5 rounded-full leading-none font-bold",
                      isActive ? "bg-foreground/10" : "bg-muted-foreground/15",
                    )}>
                      {roleMessages[role.key].length}
                    </span>
                  )}
                </button>
              )
            })}
          </div>

          {/* Messages area — taller */}
          <div className="h-[460px] overflow-y-auto px-6 py-5 space-y-4 bg-gradient-to-b from-muted/5 to-muted/10">
            {loadingHistory ? (
              <div className="flex flex-col items-center justify-center h-full gap-3">
                <Loader2 className="size-8 animate-spin text-primary/40" />
                <span className="text-sm text-muted-foreground">Loading conversation...</span>
              </div>
            ) : messages.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full text-center gap-5">
                <div className={cn(
                  "p-4 rounded-2xl shadow-sm",
                  currentRole.bg, currentRole.border, "border"
                )}>
                  <span className={currentRole.color}>{currentRole.icon}</span>
                </div>
                <div className="max-w-sm">
                  <p className="text-base font-bold text-foreground mb-1.5">
                    <span className={currentRole.color}>{currentRole.label}</span> Mentor
                  </p>
                  <p className="text-sm text-muted-foreground mb-5 leading-relaxed">
                    {currentRole.welcome}
                  </p>
                  <div className="flex flex-wrap gap-2 justify-center">
                    {currentRole.questions.map((question) => (
                      <button
                        key={question}
                        type="button"
                        className={cn(
                          "text-xs px-3.5 py-2 rounded-xl border-2 text-left transition-all hover:shadow-sm",
                          currentRole.border, currentRole.color,
                          "bg-background hover:border-current",
                        )}
                        style={{ maxWidth: 260 }}
                        onClick={() => {
                          setInput(question)
                          inputRef.current?.focus({ preventScroll: true })
                        }}
                      >
                        {question}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <>
                {messages.map((msg, idx) => (
                  <div
                    key={idx}
                    className={cn(
                      "flex gap-3",
                      msg.role === "user" ? "justify-end" : "justify-start",
                    )}
                  >
                    {msg.role === "assistant" && (
                      <div className={cn(
                        "p-2 rounded-xl shrink-0 self-start mt-1 shadow-sm",
                        currentRole.bg, currentRole.border, "border"
                      )}>
                        <span className={currentRole.color}>{currentRole.icon}</span>
                      </div>
                    )}
                    <div
                      className={cn(
                        "rounded-2xl px-5 py-3.5 max-w-[78%] text-sm leading-relaxed shadow-sm",
                        msg.role === "user"
                          ? "bg-gradient-to-br from-primary to-accent text-primary-foreground"
                          : `${currentRole.bg} ${currentRole.border} border`,
                      )}
                    >
                      <p className="whitespace-pre-wrap">{msg.content}</p>
                    </div>
                  </div>
                ))}
              </>
            )}

            {isLoading && (
              <div className="flex gap-3 justify-start">
                <div className={cn(
                  "p-2 rounded-xl shrink-0 shadow-sm",
                  currentRole.bg, currentRole.border, "border"
                )}>
                  <span className={currentRole.color}>{currentRole.icon}</span>
                </div>
                <div className={cn("rounded-2xl px-5 py-3.5 shadow-sm", currentRole.bg, currentRole.border, "border")}>
                  <div className="flex items-center gap-2">
                    <Loader2 className="size-4 animate-spin text-muted-foreground" />
                    <span className="text-sm text-muted-foreground font-medium">Thinking...</span>
                  </div>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Input area */}
          <div className="p-4 border-t-2 border-primary/10 bg-gradient-to-r from-primary/5 to-accent/5">
            <div className="flex gap-3">
              <Textarea
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={`Ask the ${currentRole.label} mentor...`}
                className="min-h-[56px] max-h-[140px] resize-none text-sm border-2 border-primary/20 focus-visible:border-primary focus-visible:ring-primary/20 rounded-xl"
                rows={2}
                disabled={isLoading}
              />
              <Button
                type="button"
                size="icon"
                className="shrink-0 h-[56px] w-[56px] rounded-xl bg-gradient-to-br from-primary to-accent hover:from-primary/90 hover:to-accent/90 shadow-md shadow-primary/20 transition-all hover:shadow-lg hover:shadow-primary/30"
                disabled={!input.trim() || isLoading}
                onClick={() => void handleSend()}
              >
                {isLoading ? (
                  <Loader2 className="size-5 animate-spin" />
                ) : (
                  <Send className="size-5" />
                )}
              </Button>
            </div>
            <p className="text-[11px] text-muted-foreground mt-2.5 text-center">
              AI responses are generated. Switch tabs above to get different perspectives. Use as a learning aid only.
            </p>
          </div>
        </div>
      )}
    </div>
  )
}
