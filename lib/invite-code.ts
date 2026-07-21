/** Trim user input only; preserve letter case (invite codes are case-sensitive end-to-end). */
export function normalizeInviteCodeInput(raw: string): string {
  return raw.trim()
}
