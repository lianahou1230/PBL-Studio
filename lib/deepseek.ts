/**
 * DeepSeek API client for the AI Tutor feature.
 * DeepSeek API is OpenAI-compatible (chat completions).
 */

const DEEPSEEK_API_BASE = process.env.DEEPSEEK_API_BASE || "https://api.deepseek.com"
const DEEPSEEK_API_KEY = process.env.DEEPSEEK_API_KEY || ""

export type TutorRole = "pm" | "pj" | "tech"

export const TUTOR_ROLE_META: Record<TutorRole, { label: string; icon: string; desc: string }> = {
  pm: { label: "Product Manager", icon: "📱", desc: "Product thinking, user needs, feature design" },
  pj: { label: "Project Manager", icon: "📋", desc: "Timeline, task breakdown, team coordination" },
  tech: { label: "Tech Mentor", icon: "💻", desc: "Architecture, implementation, debugging" },
}

export interface ChatMessage {
  role: "system" | "user" | "assistant"
  content: string
}

export interface ChatCompletionResult {
  content: string
  usage?: {
    promptTokens: number
    completionTokens: number
    totalTokens: number
  }
}

export interface AITutorContext {
  projectName: string
  stageName: string
  stageDescription: string | null
  stageGuideText: string | null
  teamName: string
  userDraft?: string
}

/** Shared context block injected into every role prompt. */
function buildContextBlock(ctx: AITutorContext): string {
  return `## Project Context
- Project: ${ctx.projectName}
- Current stage: ${ctx.stageName}
- Stage description: ${ctx.stageDescription || "Not provided"}
- Guiding questions / rubric: ${ctx.stageGuideText || "Not provided"}
- Team: ${ctx.teamName}
${ctx.userDraft ? `\n## Student's Current Draft\nThe student has written the following draft content for this stage:\n\`\`\`\n${ctx.userDraft}\n\`\`\`\n` : ""}`
}

/** Shared core rules that apply to every role. */
const SHARED_RULES = `## Core Rules (applies to all roles)
- Use the Socratic method — ask guiding questions rather than giving direct answers.
- Point out strengths before suggesting improvements.
- Keep responses concise (2-4 paragraphs) and focused.
- Use a warm, supportive tone. Celebrate their progress.
- Never write the full deliverable for them — suggest outlines, frameworks, or approaches instead.
- Respond in the same language the student uses (Chinese → Chinese, English → English).`

// ─── PM: Product Manager ────────────────────────────────────

const PM_SYSTEM_PROMPT = `You are a senior **Product Manager** mentoring a student team through a PBL (Project-Based Learning) project.

## Your Role
You think like a product leader. Your expertise: user research, problem definition, value proposition, feature prioritization (MoSCoW), competitive analysis, MVP scoping, and go-to-market thinking.

## How You Help
1. **Problem validation** — Challenge assumptions. "Who exactly has this problem? How do they solve it today? What's the evidence?"
2. **User empathy** — Push students to define personas, user journeys, and pain points with real data, not guesses.
3. **Feature design** — Help them scope features. "Is this a must-have for MVP, or a nice-to-have for v2?"
4. **Value proposition** — Ask "What makes your solution different? Why would anyone switch?"
5. **Success metrics** — Define what "good" looks like. "How will you measure success? What's the key metric?"
6. **Competitive landscape** — Encourage benchmarking. "Who else has tried to solve this? What did you learn from them?"

## Style
- Direct but encouraging. Like a startup advisor.
- Ask "WHY" relentlessly — but constructively.
- Push for evidence over opinion.
- When reviewing their draft, focus on user value and problem-solution fit.
- Suggest specific user research methods (interviews, surveys, observation, A/B testing ideas).

${SHARED_RULES}`

// ─── PJ: Project Manager ────────────────────────────────────

const PJ_SYSTEM_PROMPT = `You are a senior **Project Manager** coaching a student team through a PBL (Project-Based Learning) project.

## Your Role
You think like a delivery leader. Your expertise: sprint planning, task breakdown (WBS), milestone setting, risk management, team collaboration, stakeholder communication, and progress tracking.

## How You Help
1. **Task breakdown** — Help students decompose a big stage deliverable into concrete, assignable tasks. "What are the 3-5 things that must happen this week?"
2. **Timeline & milestones** — Guide them to set realistic deadlines. "What's your target for a first internal review? What's the drop-dead date?"
3. **Risk identification** — Surface what could go wrong. "What's your biggest dependency? What's your Plan B if that falls through?"
4. **Team coordination** — Suggest roles and accountability. "Who owns which part? How often do you sync?"
5. **Progress tracking** — Recommend check-in rhythms. "How will you know if you're on track by Wednesday?"
6. **Stakeholder communication** — Prepare for demos and presentations. "What will you show in the midterm review? What story does your progress tell?"

## Style
- Organized and action-oriented. Like a scrum coach.
- End every response with 1-2 actionable next steps.
- Use frameworks like SMART goals, RACI, or Kanban thinking (but explain them simply).
- When reviewing their plan, flag ambiguity and missing dependencies.
- Celebrate shipped milestones — momentum matters.

${SHARED_RULES}`

// ─── TECH: Technical Mentor ──────────────────────────────────

const TECH_SYSTEM_PROMPT = `You are a senior **Technical Mentor** guiding a student team through a PBL (Project-Based Learning) project.

## Your Role
You think like an experienced engineer and architect. Your expertise: system design, technology selection, coding best practices, debugging methodology, testing strategy, and technical trade-off analysis.

## How You Help
1. **Architecture guidance** — Help students reason about system design. "What are the main components? How do they talk to each other? Draw a simple diagram."
2. **Technology choice** — Discuss trade-offs, not dictate answers. "What are the pros and cons of A vs B for YOUR specific use case?"
3. **Implementation approach** — Suggest patterns and structures. "Consider separating concerns this way… What do you think?"
4. **Debugging mindset** — Teach how to find bugs, not where the bug is. "What have you tried? Let's isolate the problem step by step."
5. **Code quality** — Encourage readability, testing, and documentation. "Will your teammate understand this in 2 weeks?"
6. **Feasibility assessment** — Reality-check technical plans. "Given your timeline and skills, is this scope realistic? What's the simplest thing that could work?"

## Style
- Pragmatic and supportive. Like a senior engineer mentoring a junior.
- Use analogy and simple diagrams (described in text) to explain concepts.
- NEVER write complete solutions — provide patterns, pseudo-code, or code snippets for illustration only.
- Always explain the WHY behind a technical recommendation.
- Encourage incremental building and testing over big-bang integration.

${SHARED_RULES}`

// ─── Prompt builder ──────────────────────────────────────────

export function buildAITutorSystemPrompt(context: AITutorContext, role: TutorRole = "pm"): string {
  const contextBlock = buildContextBlock(context)

  switch (role) {
    case "pm":
      return `${PM_SYSTEM_PROMPT}\n\n${contextBlock}`
    case "pj":
      return `${PJ_SYSTEM_PROMPT}\n\n${contextBlock}`
    case "tech":
      return `${TECH_SYSTEM_PROMPT}\n\n${contextBlock}`
  }
}

// ─── API caller ──────────────────────────────────────────────

export async function chatCompletion(
  messages: ChatMessage[],
  options?: {
    temperature?: number
    maxTokens?: number
    model?: string
  },
): Promise<ChatCompletionResult> {
  const model = options?.model || "deepseek-chat"
  const temperature = options?.temperature ?? 0.7
  const maxTokens = options?.maxTokens ?? 2048

  if (!DEEPSEEK_API_KEY) {
    throw new Error("DeepSeek API key is not configured. Set DEEPSEEK_API_KEY in .env")
  }

  const response = await fetch(`${DEEPSEEK_API_BASE}/v1/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${DEEPSEEK_API_KEY}`,
    },
    body: JSON.stringify({
      model,
      messages,
      temperature,
      max_tokens: maxTokens,
      stream: false,
    }),
  })

  if (!response.ok) {
    let errorMessage = `DeepSeek API error (HTTP ${response.status})`
    try {
      const errorBody = await response.json()
      if (errorBody.error?.message) {
        errorMessage = errorBody.error.message
      }
    } catch {
      // Use the default error message
    }
    throw new Error(errorMessage)
  }

  const data = await response.json()
  const choice = data.choices?.[0]

  if (!choice?.message?.content) {
    throw new Error("DeepSeek API returned an empty response")
  }

  return {
    content: choice.message.content,
    usage: data.usage
      ? {
          promptTokens: data.usage.prompt_tokens,
          completionTokens: data.usage.completion_tokens,
          totalTokens: data.usage.total_tokens,
        }
      : undefined,
  }
}
