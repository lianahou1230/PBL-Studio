import type { Prisma } from "@prisma/client"

export type SelfCheckItem = { id: string; label: string }

export type SelfCheckState = { checkedIds: string[]; note: string }

export function parseSelfCheckItems(value: Prisma.JsonValue | null | undefined): SelfCheckItem[] {
  if (value === null || value === undefined) return []
  if (!Array.isArray(value)) return []
  const out: SelfCheckItem[] = []
  for (const row of value) {
    if (typeof row !== "object" || row === null) continue
    const o = row as Record<string, unknown>
    const id = typeof o.id === "string" && o.id.trim() ? o.id.trim() : ""
    const label = typeof o.label === "string" ? o.label.trim() : ""
    if (!label) continue
    out.push({ id: id || `sc-${out.length + 1}`, label: label.slice(0, 200) })
  }
  return out.slice(0, 12)
}

export function parseSelfCheckState(value: Prisma.JsonValue | null | undefined): SelfCheckState {
  if (value === null || value === undefined) return { checkedIds: [], note: "" }
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return { checkedIds: [], note: "" }
  }
  const o = value as Record<string, unknown>
  const checkedIds = Array.isArray(o.checkedIds) ? o.checkedIds.filter((x): x is string => typeof x === "string") : []
  const note = typeof o.note === "string" ? o.note.slice(0, 2000) : ""
  return { checkedIds, note }
}

export function toSelfCheckJson(state: SelfCheckState): Prisma.InputJsonValue {
  return {
    checkedIds: state.checkedIds,
    note: state.note.trim(),
  }
}
