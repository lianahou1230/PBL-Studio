const STORAGE_KEY = "pbl-teacher-intervention-templates-v1"
const MAX_TEMPLATES = 40

export type InterventionTemplate = {
  id: string
  title: string
  content: string
  createdAt: string
}

function isTemplate(value: unknown): value is InterventionTemplate {
  if (typeof value !== "object" || value === null) return false
  const o = value as Record<string, unknown>
  return (
    typeof o.id === "string" &&
    typeof o.title === "string" &&
    typeof o.content === "string" &&
    typeof o.createdAt === "string"
  )
}

export function loadInterventionTemplates(): InterventionTemplate[] {
  if (typeof window === "undefined") return []
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const data = JSON.parse(raw) as unknown
    if (!Array.isArray(data)) return []
    return data.filter(isTemplate).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
  } catch {
    return []
  }
}

export function addInterventionTemplate(title: string, content: string): InterventionTemplate {
  const trimmedTitle = title.trim() || "Untitled feedback template"
  const trimmedContent = content.trim()
  const item: InterventionTemplate = {
    id: typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `tpl-${Date.now()}`,
    title: trimmedTitle,
    content: trimmedContent,
    createdAt: new Date().toISOString(),
  }
  const next = [item, ...loadInterventionTemplates()].slice(0, MAX_TEMPLATES)
  localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  return item
}

export function removeInterventionTemplate(id: string): void {
  if (typeof window === "undefined") return
  const next = loadInterventionTemplates().filter((t) => t.id !== id)
  localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
}
