import { PrismaClient } from "@prisma/client"
import { PBL_MAIN_SCENARIO_ID } from "./main-config"
import {
  ACTIVITY_VALIDATION_JSON_PATH,
  ACTIVITY_VALIDATION_MARKDOWN_PATH,
  activityValidationMarkdown,
  buildActivityChecks,
  buildExpectedAggregates,
  collectActivityState,
  loadActivityManifest,
} from "./scenario-content"
import {
  failedChecks,
  loadManifest,
  writeJson,
  writeText,
} from "./scenario-utils"

const prisma = new PrismaClient()

async function main() {
  const [baseManifest, activityManifest] = await Promise.all([
    loadManifest(),
    loadActivityManifest(),
  ])
  if (!baseManifest || baseManifest.scenarioId !== PBL_MAIN_SCENARIO_ID) {
    throw new Error("The pbl-main-v1 base manifest is missing or invalid")
  }
  if (
    !activityManifest ||
    activityManifest.scenarioId !== PBL_MAIN_SCENARIO_ID
  ) {
    throw new Error("The pbl-main-v1 activity manifest is missing or invalid")
  }

  const state = await collectActivityState(prisma)
  const checks = await buildActivityChecks(
    prisma,
    state,
    activityManifest.referenceTime,
    activityManifest,
    baseManifest,
  )
  const failures = failedChecks(checks)
  const expectedAggregates = buildExpectedAggregates(
    activityManifest.referenceTime,
  )
  const generatedAt = new Date().toISOString()

  const report = {
    scenarioId: PBL_MAIN_SCENARIO_ID,
    referenceTime: activityManifest.referenceTime,
    generatedAt,
    readOnlyDatabaseValidation: true,
    status: failures.length === 0 ? "PASS" : "FAIL",
    summary: {
      total: checks.length,
      passed: checks.length - failures.length,
      failed: failures.length,
    },
    teamActivitySummary: expectedAggregates.teamAggregates,
    stageRates: expectedAggregates.stageAggregates,
    teacherDashboardExpected: expectedAggregates.teacherDashboard,
    coCreationExpected: expectedAggregates.showcaseAnalytics,
    orderingValidationRules:
      expectedAggregates.validationOrderingRules,
    teacherDashboardMetricSemantics:
      expectedAggregates.teacherDashboard.metricSemantics,
    attachmentValidation: {
      expectedCount: activityManifest.attachments.length,
      files: activityManifest.attachments,
      passed: checks
        .filter((check) => check.scope === "attachments")
        .every((check) => check.passed),
    },
    applicationValidation: checks.filter(
      (check) =>
        check.id === "student050-pending" ||
        check.id === "student040-rejected-history" ||
        check.id === "application-count" ||
        check.id === "application-shape",
    ),
    baseDataValidation: checks.filter(
      (check) => check.scope === "base",
    ),
    checks,
  }

  await writeJson(ACTIVITY_VALIDATION_JSON_PATH, report)
  await writeText(
    ACTIVITY_VALIDATION_MARKDOWN_PATH,
    activityValidationMarkdown(generatedAt, checks, expectedAggregates),
  )

  console.log(JSON.stringify(report.summary, null, 2))
  console.log(`JSON report: ${ACTIVITY_VALIDATION_JSON_PATH}`)
  console.log(`Markdown report: ${ACTIVITY_VALIDATION_MARKDOWN_PATH}`)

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
