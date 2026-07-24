import { PrismaClient, UserRole } from "@prisma/client"
import bcrypt from "bcryptjs"

const DEFAULT_COUNT = 2
const TEST_PASSWORD = "student123"
const BCRYPT_ROUNDS = 10

const prisma = new PrismaClient()

function readCountArgument(args: string[]) {
  let rawCount: string | undefined

  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index]

    if (argument === "--count") {
      rawCount = args[index + 1]
      index += 1
      continue
    }

    if (argument.startsWith("--count=")) {
      rawCount = argument.slice("--count=".length)
    }
  }

  if (rawCount === undefined) return DEFAULT_COUNT

  const count = Number(rawCount)
  if (!Number.isSafeInteger(count) || count < 1) {
    throw new Error("--count must be a positive integer")
  }

  return count
}

function buildTestStudents(count: number) {
  return Array.from({ length: count }, (_, index) => {
    const suffix = String(index + 1).padStart(3, "0")
    return {
      email: `student${suffix}@example.com`,
      name: `Test Student ${suffix}`,
    }
  })
}

async function main() {
  const count = readCountArgument(process.argv.slice(2))
  const students = buildTestStudents(count)
  const emails = students.map((student) => student.email)

  const existingUsers = await prisma.user.findMany({
    where: { email: { in: emails } },
    select: { email: true, role: true },
  })

  const roleConflicts = existingUsers.filter((user) => user.role !== UserRole.STUDENT)
  if (roleConflicts.length > 0) {
    throw new Error(
      `Refusing to replace non-student accounts: ${roleConflicts.map((user) => user.email).join(", ")}`,
    )
  }

  const existingEmails = new Set(existingUsers.map((user) => user.email))
  const passwordHash = await bcrypt.hash(TEST_PASSWORD, BCRYPT_ROUNDS)

  await prisma.$transaction(
    students.map((student) =>
      prisma.user.upsert({
        where: { email: student.email },
        update: {
          name: student.name,
          passwordHash,
          role: UserRole.STUDENT,
        },
        create: {
          email: student.email,
          name: student.name,
          passwordHash,
          role: UserRole.STUDENT,
        },
      }),
    ),
  )

  const createdCount = students.filter((student) => !existingEmails.has(student.email)).length
  const updatedCount = students.length - createdCount

  console.log("Test student accounts:")
  for (const student of students) {
    const action = existingEmails.has(student.email) ? "updated" : "created"
    console.log(`${student.email} | role=${UserRole.STUDENT} | ${action}`)
  }
  console.log(`Summary: created=${createdCount}, updated=${updatedCount}, total=${students.length}`)
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : "Failed to create test students")
    process.exitCode = 1
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
