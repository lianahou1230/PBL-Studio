import { PrismaClient } from "@prisma/client"
import { PBL_MAIN_SCENARIO_ID } from "./main-config"
import {
  VALIDATION_JSON_PATH,
  VALIDATION_MARKDOWN_PATH,
  buildBaseValidationChecks,
  collectScenarioState,
  failedChecks,
  loadManifest,
  validationMarkdown,
  writeJson,
  writeText,
  type ValidationCheck,
} from "./scenario-utils"

const prisma = new PrismaClient()

async function preservedCourseChecks(): Promise<ValidationCheck[]> {
  const manifest = await loadManifest()
  if (!manifest) {
    return [
      {
        id: "manifest-present",
        label: "Base manifest exists before validation",
        expected: true,
        actual: false,
        passed: false,
      },
    ]
  }

  const existing = await prisma.course.findMany({
    where: {
      id: { in: manifest.preservedExistingCourses.map((course) => course.id) },
    },
    select: {
      id: true,
      name: true,
      teacherId: true,
      inviteCode: true,
    },
  })
  const existingById = new Map(existing.map((course) => [course.id, course]))
  const changedOrMissing = manifest.preservedExistingCourses
    .filter((expected) => {
      const actual = existingById.get(expected.id)
      return (
        !actual ||
        actual.name !== expected.name ||
        actual.teacherId !== expected.teacherId ||
        actual.inviteCode !== expected.inviteCode
      )
    })
    .map((course) => ({ id: course.id, name: course.name }))

  return [
    {
      id: "manifest-present",
      label: "Base manifest exists before validation",
      expected: true,
      actual: true,
      passed: true,
    },
    {
      id: "preserved-existing-courses",
      label: "All courses recorded before scenario apply still exist unchanged",
      expected: [],
      actual: changedOrMissing,
      passed: changedOrMissing.length === 0,
    },
  ]
}

async function main() {
  const manifest = await loadManifest()
  const state = await collectScenarioState(prisma)
  const checks = [
    ...(await buildBaseValidationChecks(state, manifest)),
    ...(await preservedCourseChecks()),
  ]
  const failures = failedChecks(checks)
  const generatedAt = new Date().toISOString()
  const report = {
    scenarioId: PBL_MAIN_SCENARIO_ID,
    generatedAt,
    readOnlyDatabaseValidation: true,
    status: failures.length === 0 ? "PASS" : "FAIL",
    summary: {
      total: checks.length,
      passed: checks.length - failures.length,
      failed: failures.length,
    },
    checks,
  }

  await writeJson(VALIDATION_JSON_PATH, report)
  await writeText(
    VALIDATION_MARKDOWN_PATH,
    validationMarkdown(generatedAt, checks),
  )

  console.log(JSON.stringify(report.summary, null, 2))
  console.log(`JSON report: ${VALIDATION_JSON_PATH}`)
  console.log(`Markdown report: ${VALIDATION_MARKDOWN_PATH}`)

  if (failures.length > 0) {
    process.exitCode = 1
  }
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
