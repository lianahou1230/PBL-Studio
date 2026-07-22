import bcrypt from "bcryptjs"
import { UserRole } from "@prisma/client"
import { z } from "zod"
import { createSession } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { fail, ok } from "@/lib/http"

const registerSchema = z.object({
  email: z.string().trim().min(1),
  password: z.string().min(6),
  role: z.enum(["student", "teacher"]),
  name: z.string().trim().min(1).max(64),
})

export async function POST(request: Request) {
  const body = await request.json().catch(() => null)
  const parsed = registerSchema.safeParse(body)
  if (!parsed.success) {
    return fail("Invalid request parameters", 400)
  }

  const { email, password, role, name } = parsed.data
  const existing = await prisma.user.findUnique({ where: { email } })
  if (existing) {
    return fail("This account is already registered", 409)
  }

  const user = await prisma.user.create({
    data: {
      email,
      passwordHash: await bcrypt.hash(password, 10),
      name: name.trim(),
      role: role === "teacher" ? UserRole.TEACHER : UserRole.STUDENT,
    },
  })

  await createSession(user.id)

  return ok({
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role.toLowerCase(),
    },
  }, 201)
}
