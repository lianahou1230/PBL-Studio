import { z } from "zod"
import { ok } from "@/lib/http"

const schema = z.object({
  email: z.string().trim().min(1),
})

export async function POST(request: Request) {
  const body = await request.json().catch(() => null)
  const parsed = schema.safeParse(body)
  if (!parsed.success) {
    return Response.json(
      { success: false, error: { message: "Invalid request parameters" } },
      { status: 400 },
    )
  }

  // Placeholder: no mail service configured. Same success message whether or not the account exists.
  return ok({
    message: "If an account exists for this email, password reset instructions are on the way. (Demo: email is not wired up yet — contact your instructor or admin.)",
  })
}
