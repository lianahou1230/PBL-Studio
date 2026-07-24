import {
  GroupApplicationStatus,
  GroupHealthStatus,
  PrismaClient,
  ProjectStatus,
  UserRole,
} from "@prisma/client"
import bcrypt from "bcryptjs"
import {
  BCRYPT_ROUNDS,
  EXISTING_DATA_SENTINELS,
  PBL_MAIN_APPLICATIONS,
  PBL_MAIN_COURSE,
  PBL_MAIN_EXPECTED_COUNTS,
  PBL_MAIN_PROJECT,
  PBL_MAIN_SCENARIO_ID,
  PBL_MAIN_STAGES,
  PBL_MAIN_STUDENTS,
  PBL_MAIN_TEACHER,
  PBL_MAIN_TEAMS,
  PBL_MAIN_TIMESTAMPS,
} from "./main-config"
import {
  MANIFEST_PATH,
  SUMMARY_CSV_PATH,
  buildBaseValidationChecks,
  collectScenarioState,
  failedChecks,
  formatConflictReport,
  hasScenarioFootprint,
  listPreservedCourses,
  parseGeneratorMode,
  toCsv,
  writeJson,
  writeText,
  type ScenarioManifest,
} from "./scenario-utils"

const prisma = new PrismaClient()

function printPlan(mode: "dry-run" | "apply", existingConsistent: boolean) {
  const plannedAction = existingConsistent
    ? "NO-OP: all scenario records already match configuration"
    : mode === "dry-run"
      ? "CREATE PLAN ONLY: no database writes and no result-file writes"
      : "CREATE: one atomic Prisma transaction"

  console.log(
    JSON.stringify(
      {
        scenarioId: PBL_MAIN_SCENARIO_ID,
        mode,
        plannedAction,
        teacher: PBL_MAIN_TEACHER.email,
        students: {
          count: PBL_MAIN_EXPECTED_COUNTS.students,
          first: PBL_MAIN_STUDENTS[0].email,
          last: PBL_MAIN_STUDENTS[PBL_MAIN_STUDENTS.length - 1].email,
        },
        course: PBL_MAIN_COURSE.name,
        project: PBL_MAIN_PROJECT.name,
        stages: PBL_MAIN_STAGES.map((stage) => ({
          order: stage.order,
          name: stage.name,
        })),
        teams: PBL_MAIN_TEAMS.map((team) => ({
          name: team.name,
          memberCount: team.memberEmails.length,
          target: team.target,
        })),
        applications: PBL_MAIN_APPLICATIONS,
        excludedFromBaseStep: [
          "StageWork",
          "StageWorkSnapshot",
          "StageWorkComment",
          "StageWorkLike",
          "StageWorkCommentLike",
          "DiscussionPost",
          "DiscussionReply",
          "DiscussionPostLike",
          "DiscussionReplyLike",
          "TeacherIntervention",
          "Notification",
        ],
      },
      null,
      2,
    ),
  )
}

function baseSentinelConflicts(
  state: Awaited<ReturnType<typeof collectScenarioState>>,
) {
  const presentUserEmails = new Set(state.sentinelUsers.map((user) => user.email))
  const presentCourseNames = new Set(
    state.sentinelCourses.map((course) => course.name),
  )
  return [
    ...EXISTING_DATA_SENTINELS.userEmails
      .filter((email) => !presentUserEmails.has(email))
      .map((email) => ({
        id: "missing-existing-user",
        label: "Required existing test user must be present before apply",
        expected: email,
        actual: null,
        passed: false,
      })),
    ...EXISTING_DATA_SENTINELS.courseNames
      .filter((name) => !presentCourseNames.has(name))
      .map((name) => ({
        id: "missing-existing-course",
        label: "Course from the existing seed must be present before apply",
        expected: name,
        actual: null,
        passed: false,
      })),
  ]
}

async function createBaseScenario() {
  const teacherPasswordHash = await bcrypt.hash(
    PBL_MAIN_TEACHER.password,
    BCRYPT_ROUNDS,
  )
  const studentPasswordHash = await bcrypt.hash(
    PBL_MAIN_STUDENTS[0].password,
    BCRYPT_ROUNDS,
  )

  await prisma.$transaction(
    async (tx) => {
      const stateInsideTransaction = await collectScenarioState(tx)
      if (hasScenarioFootprint(stateInsideTransaction)) {
        const checks = await buildBaseValidationChecks(stateInsideTransaction)
        throw new Error(
          JSON.stringify(
            failedChecks(checks).length > 0
              ? formatConflictReport(checks)
              : {
                  scenarioId: PBL_MAIN_SCENARIO_ID,
                  status: "concurrent-change",
                  message:
                    "The scenario appeared after preflight. Re-run to confirm the now-existing state.",
                },
            null,
            2,
          ),
        )
      }

      const sentinelConflicts = baseSentinelConflicts(stateInsideTransaction)
      if (sentinelConflicts.length > 0) {
        throw new Error(
          JSON.stringify(
            {
              scenarioId: PBL_MAIN_SCENARIO_ID,
              status: "conflict",
              message:
                "Required existing test data is missing. No database writes were attempted.",
              conflicts: sentinelConflicts,
            },
            null,
            2,
          ),
        )
      }

      const teacher = await tx.user.create({
        data: {
          email: PBL_MAIN_TEACHER.email,
          passwordHash: teacherPasswordHash,
          name: PBL_MAIN_TEACHER.name,
          role: UserRole.TEACHER,
        },
      })

      await tx.user.createMany({
        data: PBL_MAIN_STUDENTS.map((student) => ({
          email: student.email,
          passwordHash: studentPasswordHash,
          name: student.name,
          role: UserRole.STUDENT,
        })),
      })
      const students = await tx.user.findMany({
        where: {
          email: { in: PBL_MAIN_STUDENTS.map((student) => student.email) },
        },
        select: { id: true, email: true },
      })
      const studentIdByEmail = new Map(
        students.map((student) => [student.email, student.id]),
      )

      const course = await tx.course.create({
        data: {
          name: PBL_MAIN_COURSE.name,
          description: PBL_MAIN_COURSE.description,
          inviteCode: PBL_MAIN_COURSE.inviteCode,
          teacherId: teacher.id,
          startDate: new Date(PBL_MAIN_COURSE.startDate),
          endDate: new Date(PBL_MAIN_COURSE.endDate),
        },
      })

      await tx.courseMember.createMany({
        data: PBL_MAIN_STUDENTS.map((student, index) => ({
          courseId: course.id,
          userId: requiredMapValue(studentIdByEmail, student.email),
          joinedAt: offsetMilliseconds(
            PBL_MAIN_TIMESTAMPS.courseJoinedAt,
            index,
          ),
        })),
      })

      const project = await tx.project.create({
        data: {
          courseId: course.id,
          name: PBL_MAIN_PROJECT.name,
          description: PBL_MAIN_PROJECT.description,
          startDate: new Date(PBL_MAIN_PROJECT.startDate),
          endDate: new Date(PBL_MAIN_PROJECT.endDate),
          maxGroupSize: PBL_MAIN_PROJECT.maxGroupSize,
          status: ProjectStatus.NOT_STARTED,
        },
      })

      await tx.projectStage.createMany({
        data: PBL_MAIN_STAGES.map((stage) => ({
          projectId: project.id,
          order: stage.order,
          name: stage.name,
          description: null,
          guideText: null,
          exampleAssetUrl: null,
          aiTutorEnabled: false,
        })),
      })

      const groupIdByName = new Map<string, string>()
      for (const team of PBL_MAIN_TEAMS) {
        const group = await tx.group.create({
          data: {
            projectId: project.id,
            name: team.name,
            researchDirection: null,
            maxMembers: team.maxMembers,
            lastActivityAt: null,
            projectCompletedAt: null,
            healthStatus: GroupHealthStatus.HEALTHY,
          },
        })
        groupIdByName.set(team.name, group.id)

        await tx.groupMembership.createMany({
          data: team.memberEmails.map((email, memberIndex) => ({
            projectId: project.id,
            groupId: group.id,
            userId: requiredMapValue(studentIdByEmail, email),
            isLeader: email === team.leaderEmail,
            joinedAt: offsetMilliseconds(
              PBL_MAIN_TIMESTAMPS.groupJoinedAtBase,
              team.number * 100 + memberIndex,
            ),
          })),
        })
      }

      await tx.groupApplication.createMany({
        data: PBL_MAIN_APPLICATIONS.map((application) => ({
          projectId: project.id,
          groupId: requiredMapValue(groupIdByName, application.teamName),
          userId: requiredMapValue(
            studentIdByEmail,
            application.applicantEmail,
          ),
          status:
            application.status === "PENDING"
              ? GroupApplicationStatus.PENDING
              : GroupApplicationStatus.REJECTED,
          createdAt: new Date(application.createdAt),
        })),
      })
    },
    {
      maxWait: 5_000,
      timeout: 30_000,
    },
  )
}

function requiredMapValue<K, V>(map: Map<K, V>, key: K) {
  const value = map.get(key)
  if (value === undefined) {
    throw new Error(`Missing required lookup value for ${String(key)}`)
  }
  return value
}

function offsetMilliseconds(iso: string, milliseconds: number) {
  return new Date(new Date(iso).getTime() + milliseconds)
}

async function buildManifest(
  databaseAction: ScenarioManifest["databaseAction"],
  preservedExistingCourses: ScenarioManifest["preservedExistingCourses"],
): Promise<ScenarioManifest> {
  const state = await collectScenarioState(prisma)
  if (!state.teacher || !state.course || !state.project) {
    throw new Error("Cannot build manifest: scenario is incomplete after apply")
  }

  const groupByName = new Map(
    state.project.groups.map((group) => [group.name, group]),
  )
  return {
    scenarioId: PBL_MAIN_SCENARIO_ID,
    generatedAt: new Date().toISOString(),
    databaseAction,
    teacher: {
      id: state.teacher.id,
      email: state.teacher.email,
    },
    students: state.scenarioStudents
      .map((student) => ({ id: student.id, email: student.email }))
      .sort((a, b) => a.email.localeCompare(b.email)),
    course: {
      id: state.course.id,
      name: state.course.name,
      inviteCode: state.course.inviteCode,
    },
    project: {
      id: state.project.id,
      name: state.project.name,
    },
    stages: state.project.stages.map((stage) => ({
      id: stage.id,
      order: stage.order,
      name: stage.name,
    })),
    teams: PBL_MAIN_TEAMS.map((configuredTeam) => {
      const group = requiredMapValue(groupByName, configuredTeam.name)
      return {
        id: group.id,
        number: configuredTeam.number,
        name: group.name,
        memberCount: group.memberships.length,
        target: configuredTeam.target,
      }
    }),
    applications: state.project.applications.map((application) => ({
      id: application.id,
      applicantEmail: application.user.email,
      teamName: application.group.name,
      status: application.status,
    })),
    counts: PBL_MAIN_EXPECTED_COUNTS,
    preservedExistingCourses,
  }
}

function manifestSummaryRows(manifest: ScenarioManifest) {
  return [
    {
      entity: "scenario",
      key: manifest.scenarioId,
      name: manifest.scenarioId,
      id: "",
      parent: "",
      status: manifest.databaseAction,
      details: "",
    },
    {
      entity: "teacher",
      key: manifest.teacher.email,
      name: PBL_MAIN_TEACHER.name,
      id: manifest.teacher.id,
      parent: manifest.course.name,
      status: PBL_MAIN_TEACHER.role,
      details: "",
    },
    ...manifest.students.map((student) => ({
      entity: "student",
      key: student.email,
      name:
        PBL_MAIN_STUDENTS.find((configured) => configured.email === student.email)
          ?.name ?? "",
      id: student.id,
      parent: manifest.course.name,
      status: "STUDENT",
      details: "",
    })),
    {
      entity: "course",
      key: manifest.course.inviteCode,
      name: manifest.course.name,
      id: manifest.course.id,
      parent: manifest.teacher.email,
      status: "active",
      details: "",
    },
    {
      entity: "project",
      key: manifest.project.name,
      name: manifest.project.name,
      id: manifest.project.id,
      parent: manifest.course.name,
      status: PBL_MAIN_PROJECT.status,
      details: "",
    },
    ...manifest.stages.map((stage) => ({
      entity: "stage",
      key: String(stage.order),
      name: stage.name,
      id: stage.id,
      parent: manifest.project.name,
      status: "base",
      details: "",
    })),
    ...manifest.teams.map((team) => ({
      entity: "team",
      key: String(team.number).padStart(2, "0"),
      name: team.name,
      id: team.id,
      parent: manifest.project.name,
      status: team.target.category,
      details: {
        memberCount: team.memberCount,
        ...team.target,
      },
    })),
    ...manifest.applications.map((application) => ({
      entity: "application",
      key: application.applicantEmail,
      name: application.applicantEmail,
      id: application.id,
      parent: application.teamName,
      status: application.status,
      details: "",
    })),
  ]
}

async function main() {
  const mode = parseGeneratorMode(process.argv.slice(2))
  const preflightState = await collectScenarioState(prisma)
  const footprintExists = hasScenarioFootprint(preflightState)

  if (footprintExists) {
    const checks = await buildBaseValidationChecks(preflightState)
    const failures = failedChecks(checks)
    if (failures.length > 0) {
      console.error(JSON.stringify(formatConflictReport(checks), null, 2))
      process.exitCode = 1
      return
    }

    printPlan(mode, true)
    if (mode === "dry-run") return

    const preservedCourses = await listPreservedCourses(
      prisma,
      preflightState.course?.id ?? null,
    )
    const manifest = await buildManifest("already-consistent", preservedCourses)
    await writeJson(MANIFEST_PATH, manifest)
    await writeText(
      SUMMARY_CSV_PATH,
      toCsv(
        ["entity", "key", "name", "id", "parent", "status", "details"],
        manifestSummaryRows(manifest),
      ),
    )
    console.log(`Scenario already consistent; database unchanged.`)
    console.log(`Manifest: ${MANIFEST_PATH}`)
    console.log(`Summary: ${SUMMARY_CSV_PATH}`)
    return
  }

  const sentinelConflicts = baseSentinelConflicts(preflightState)
  if (sentinelConflicts.length > 0) {
    console.error(
      JSON.stringify(
        {
          scenarioId: PBL_MAIN_SCENARIO_ID,
          status: "conflict",
          message:
            "Required existing test data is missing. No database writes were attempted.",
          conflicts: sentinelConflicts,
        },
        null,
        2,
      ),
    )
    process.exitCode = 1
    return
  }

  printPlan(mode, false)
  if (mode === "dry-run") return

  const preservedCourses = await listPreservedCourses(prisma, null)
  await createBaseScenario()

  const appliedState = await collectScenarioState(prisma)
  const appliedChecks = await buildBaseValidationChecks(appliedState)
  if (failedChecks(appliedChecks).length > 0) {
    throw new Error(
      `Post-apply verification failed:\n${JSON.stringify(formatConflictReport(appliedChecks), null, 2)}`,
    )
  }

  const manifest = await buildManifest("created", preservedCourses)
  await writeJson(MANIFEST_PATH, manifest)
  await writeText(
    SUMMARY_CSV_PATH,
    toCsv(
      ["entity", "key", "name", "id", "parent", "status", "details"],
      manifestSummaryRows(manifest),
    ),
  )
  console.log(`Scenario base created in one transaction.`)
  console.log(`Manifest: ${MANIFEST_PATH}`)
  console.log(`Summary: ${SUMMARY_CSV_PATH}`)
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
