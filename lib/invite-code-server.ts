import { randomBytes } from "node:crypto"

/** Invite-code random segment alphabet (mixed case + digits); compared case-sensitively with DB. */
const INVITE_SUFFIX_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789"

/**
 * Generate a prefixed invite code with a cryptographically random, case-sensitive segment.
 */
export function randomInviteCode(prefix: string, suffixLength = 6): string {
  const bytes = randomBytes(suffixLength)
  let suffix = ""
  for (let i = 0; i < suffixLength; i += 1) {
    suffix += INVITE_SUFFIX_ALPHABET[bytes[i]! % INVITE_SUFFIX_ALPHABET.length]!
  }
  return `${prefix}${suffix}`
}

/**
 * Retry while `exists` returns true (code taken) until a free code is found.
 */
export async function allocateUniqueInviteCode(
  prefix: string,
  exists: (code: string) => Promise<boolean>,
  options: { suffixLength?: number; maxAttempts?: number } = {},
): Promise<string> {
  const suffixLength = options.suffixLength ?? 6
  const maxAttempts = options.maxAttempts ?? 20
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const code = randomInviteCode(prefix, suffixLength)
    if (!(await exists(code))) return code
  }
  throw new Error("Failed to generate course code. Try again.")
}
