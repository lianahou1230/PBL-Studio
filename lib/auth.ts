import { randomUUID } from "crypto"
import { cookies } from "next/headers"
import { UserRole } from "@prisma/client"
import { prisma } from "@/lib/db"
import { SESSION_COOKIE_NAME } from "@/lib/session-constants"
import { touchUserLastActive } from "@/lib/user-activity"
const SESSION_EXPIRE_DAYS = 7

export type SessionUser = {
  id: string
  name: string
  email: string
  role: UserRole
}

function getSessionExpireDate() {
  const date = new Date()
  date.setDate(date.getDate() + SESSION_EXPIRE_DAYS)
  return date
}

export async function createSession(userId: string) {
  const token = randomUUID()
  const expiresAt = getSessionExpireDate()

  await prisma.session.create({
    data: { token, userId, expiresAt },
  })

  const cookieStore = await cookies()
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  })
}

export async function clearSession() {
  const cookieStore = await cookies()
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value
  if (token) {
    await prisma.session.deleteMany({ where: { token } })
  }
  cookieStore.delete(SESSION_COOKIE_NAME)
}

export async function getCurrentUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies()
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value
  if (!token) {
    return null
  }

  const session = await prisma.session.findUnique({
    where: { token },
    include: { user: true },
  })

  if (!session || session.expiresAt < new Date()) {
    if (session) {
      await prisma.session.delete({ where: { token } })
    }
    cookieStore.delete(SESSION_COOKIE_NAME)
    return null
  }

  await touchUserLastActive(session.user.id)

  return {
    id: session.user.id,
    name: session.user.name,
    email: session.user.email,
    role: session.user.role,
  }
}

export async function requireAuth() {
  return getCurrentUser()
}

export async function requireRole(role: UserRole) {
  const user = await getCurrentUser()
  if (!user) {
    return null
  }
  if (user.role !== role) {
    return "forbidden"
  }
  return user
}
