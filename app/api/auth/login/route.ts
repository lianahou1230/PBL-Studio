import bcrypt from "bcryptjs"
import { UserRole } from "@prisma/client"
import { z } from "zod"
import { createSession } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { fail, ok } from "@/lib/http"
import { touchUserLastActive } from "@/lib/user-activity"

const loginSchema = z.object({
  email: z.string().trim().min(1),
  password: z.string().min(1),
  role: z.enum(["student", "teacher"]).optional(),
})

export async function POST(request: Request) {
  const body = await request.json().catch(() => null)
  const parsed = loginSchema.safeParse(body)
  if (!parsed.success) {
    return fail("Invalid request parameters", 400)
  }

  const { email, password, role } = parsed.data
  const user = await prisma.user.findUnique({ where: { email } })
  if (!user) {
    return fail("Email or password is incorrect", 401)
  }

  const validPassword = await bcrypt.compare(password, user.passwordHash)
  if (!validPassword) {
    return fail("Email or password is incorrect", 401)
  }

  if (role) {
    const expectedRole = role === "teacher" ? UserRole.TEACHER : UserRole.STUDENT
    if (user.role !== expectedRole) {
      return fail("This account is registered as a different role", 403)
    }
  }

  await createSession(user.id)
  await touchUserLastActive(user.id)

  return ok({
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role.toLowerCase(),
    },
  })
}
