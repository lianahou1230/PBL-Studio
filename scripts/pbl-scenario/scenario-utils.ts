import { mkdir, readFile, writeFile } from "node:fs/promises"
import path from "node:path"
import { fileURLToPath } from "node:url"
import type { Prisma } from "@prisma/client"
import bcrypt from "bcryptjs"
import {
  EXISTING_DATA_SENTINELS,
  PBL_MAIN_APPLICATIONS,
  PBL_MAIN_COURSE,
  PBL_MAIN_EXPECTED_COUNTS,
  PBL_MAIN_PROJECT,
  PBL_MAIN_SCENARIO_ID,
  PBL_MAIN_SCENARIO_MARKER,
  PBL_MAIN_STAGES,
  PBL_MAIN_STUDENTS,
  PBL_MAIN_TEACHER,
  PBL_MAIN_TEAMS,
} from "./main-config"

const SCRIPT_DIRECTORY = path.dirname(fileURLToPath(import.meta.url))
export const PROJECT_ROOT = path.resolve(SCRIPT_DIRECTORY, "../..")
export const RESULTS_DIRECTORY = path.join(PROJECT_ROOT, "scenario-results")
export const MANIFEST_PATH = path.join(
  RESULTS_DIRECTORY,
  "pbl-main-base-manifest.json",
)
export const SUMMARY_CSV_PATH = path.join(
  RESULTS_DIRECTORY,
  "pbl-main-base-summary.csv",
)
export const VALIDATION_JSON_PATH = path.join(
  RESULTS_DIRECTORY,
  "pbl-main-base-validation.json",
)
export const VALIDATION_MARKDOWN_PATH = path.join(
  RESULTS_DIRECTORY,
  "pbl-main-base-validation.md",
)

export type GeneratorMode = "dry-run" | "apply"

export type ValidationCheck = {
  id: string
  label: string
  expected: unknown
  actual: unknown
  passed: boolean
  details?: string
}

export type PreservedCourse = {
  id: string
  name: string
  teacherId: string
  inviteCode: string
}

export type ScenarioManifest = {
  scenarioId: string
  generatedAt: string
  databaseAction: "created" | "already-consistent"
  teacher: {
    id: string
    email: string
  }
  students: Array<{
    id: string
    email: string
  }>
  course: {
    id: string
    name: string
    inviteCode: string
  }
  project: {
    id: string
    name: string
  }
  stages: Array<{
    id: string
    order: number
    name: string
  }>
  teams: Array<{
    id: string
    number: number
    name: string
    memberCount: number
    target: (typeof PBL_MAIN_TEAMS)[number]["target"]
  }>
  applications: Array<{
    id: string
    applicantEmail: string
    teamName: string
    status: string
  }>
  counts: typeof PBL_MAIN_EXPECTED_COUNTS
  preservedExistingCourses: PreservedCourse[]
}

export type ScenarioState = Awaited<ReturnType<typeof collectScenarioState>>

export function parseGeneratorMode(args: string[]): GeneratorMode {
  const allowed = new Set(["--dry-run", "--apply"])
  const unknown = args.filter((argument) => !allowed.has(argument))
  const hasDryRun = args.includes("--dry-run")
  const hasApply = args.includes("--apply")

  if (unknown.length > 0) {
    throw new Error(`Unknown argument(s): ${unknown.join(", ")}`)
  }
  if (hasDryRun === hasApply) {
    throw new Error("Choose exactly one mode: --dry-run or --apply")
  }
  return hasApply ? "apply" : "dry-run"
}

export function expectedStudentEmails() {
  return PBL_MAIN_STUDENTS.map((student) => student.email)
}

export function isConfiguredScenarioStudentEmail(email: string) {
  return expectedStudentEmails().includes(email)
}

export function isScenarioStudentEmail(email: string) {
  return /^pbl\.student\d+@example\.com$/i.test(email)
}

export async function collectScenarioState(db: Prisma.TransactionClient) {
  const expectedEmails = expectedStudentEmails()
  const [teacher, scenarioStudents, courseCandidates, course, sentinelUsers, sentinelCourses] =
    await Promise.all([
      db.user.findUnique({
        where: { email: PBL_MAIN_TEACHER.email },
      }),
      db.user.findMany({
        where: {
          email: {
            startsWith: "pbl.student",
            endsWith: "@example.com",
          },
        },
        orderBy: { email: "asc" },
      }),
      db.course.findMany({
        where: {
          OR: [
            { inviteCode: PBL_MAIN_COURSE.inviteCode },
            { name: PBL_MAIN_COURSE.name },
            { description: { contains: PBL_MAIN_SCENARIO_MARKER } },
          ],
        },
        select: {
          id: true,
          name: true,
          inviteCode: true,
          teacherId: true,
        },
      }),
      db.course.findUnique({
        where: { inviteCode: PBL_MAIN_COURSE.inviteCode },
        include: {
          teacher: true,
          members: {
            include: { user: true },
            orderBy: { user: { email: "asc" } },
          },
          projects: {
            include: {
              stages: {
                orderBy: { order: "asc" },
              },
              groups: {
                include: {
                  memberships: {
                    include: { user: true },
                    orderBy: { joinedAt: "asc" },
                  },
                  applications: {
                    include: { user: true },
                    orderBy: { createdAt: "asc" },
                  },
                },
                orderBy: { name: "asc" },
              },
              memberships: {
                include: {
                  user: true,
                  group: true,
                },
              },
              applications: {
                include: {
                  user: true,
                  group: true,
                },
              },
            },
          },
        },
      }),
      db.user.findMany({
        where: { email: { in: [...EXISTING_DATA_SENTINELS.userEmails] } },
        select: { id: true, email: true, role: true },
      }),
      db.course.findMany({
        where: { name: { in: [...EXISTING_DATA_SENTINELS.courseNames] } },
        select: { id: true, name: true },
      }),
    ])

  const project =
    course?.projects.find((candidate) => candidate.name === PBL_MAIN_PROJECT.name) ?? null

  const activityCounts = project
    ? await Promise.all([
        db.stageWork.count({ where: { projectId: project.id } }),
        db.stageWorkSnapshot.count({
          where: { stageWork: { projectId: project.id } },
        }),
        db.stageWorkComment.count({
          where: { stageWork: { projectId: project.id } },
        }),
        db.stageWorkLike.count({
          where: { stageWork: { projectId: project.id } },
        }),
        db.stageWorkCommentLike.count({
          where: { comment: { stageWork: { projectId: project.id } } },
        }),
        db.discussionPost.count({ where: { projectId: project.id } }),
        db.discussionReply.count({
          where: { post: { projectId: project.id } },
        }),
        db.discussionPostLike.count({
          where: { post: { projectId: project.id } },
        }),
        db.discussionReplyLike.count({
          where: { reply: { post: { projectId: project.id } } },
        }),
        db.teacherIntervention.count({ where: { projectId: project.id } }),
        db.notification.count({ where: { projectId: project.id } }),
      ])
    : Array.from({ length: 11 }, () => 0)

  return {
    expectedEmails,
    teacher,
    scenarioStudents: scenarioStudents.filter((user) =>
      isScenarioStudentEmail(user.email),
    ),
    courseCandidates,
    course,
    project,
    sentinelUsers,
    sentinelCourses,
    activity: {
      stageWorks: activityCounts[0],
      stageWorkSnapshots: activityCounts[1],
      stageWorkComments: activityCounts[2],
      stageWorkLikes: activityCounts[3],
      stageWorkCommentLikes: activityCounts[4],
      discussionPosts: activityCounts[5],
      discussionReplies: activityCounts[6],
      discussionPostLikes: activityCounts[7],
      discussionReplyLikes: activityCounts[8],
      teacherInterventions: activityCounts[9],
      notifications: activityCounts[10],
    },
  }
}

export function hasScenarioFootprint(state: ScenarioState) {
  return Boolean(
    state.teacher ||
      state.scenarioStudents.length > 0 ||
      state.courseCandidates.length > 0,
  )
}

function sameStringSet(actual: string[], expected: string[]) {
  if (actual.length !== expected.length) return false
  const sortedActual = [...actual].sort()
  const sortedExpected = [...expected].sort()
  return sortedActual.every((value, index) => value === sortedExpected[index])
}

function toIso(value: Date | null | undefined) {
  return value?.toISOString() ?? null
}

export async function buildBaseValidationChecks(
  state: ScenarioState,
  manifest: ScenarioManifest | null = null,
): Promise<ValidationCheck[]> {
  const checks: ValidationCheck[] = []
  const add = (
    id: string,
    label: string,
    expected: unknown,
    actual: unknown,
    passed: boolean,
    details?: string,
  ) => {
    checks.push({ id, label, expected, actual, passed, ...(details ? { details } : {}) })
  }

  const configuredStudents = state.scenarioStudents.filter((user) =>
    isConfiguredScenarioStudentEmail(user.email),
  )
  const extraScenarioStudents = state.scenarioStudents.filter(
    (user) => !isConfiguredScenarioStudentEmail(user.email),
  )

  add(
    "teacher-count",
    "Exactly one scenario teacher",
    1,
    state.teacher ? 1 : 0,
    Boolean(state.teacher),
  )
  add(
    "teacher-shape",
    "Scenario teacher email, name, and role match configuration",
    {
      email: PBL_MAIN_TEACHER.email,
      name: PBL_MAIN_TEACHER.name,
      role: PBL_MAIN_TEACHER.role,
    },
    state.teacher
      ? {
          email: state.teacher.email,
          name: state.teacher.name,
          role: state.teacher.role,
        }
      : null,
    Boolean(
      state.teacher &&
        state.teacher.email === PBL_MAIN_TEACHER.email &&
        state.teacher.name === PBL_MAIN_TEACHER.name &&
        state.teacher.role === PBL_MAIN_TEACHER.role,
    ),
  )
  const teacherPasswordMatches = state.teacher
    ? await bcrypt.compare(PBL_MAIN_TEACHER.password, state.teacher.passwordHash)
    : false
  add(
    "teacher-password",
    "Scenario teacher password uses the configured bcrypt-compatible value",
    true,
    teacherPasswordMatches,
    teacherPasswordMatches,
  )

  add(
    "student-count",
    "Exactly 50 configured scenario students exist",
    PBL_MAIN_EXPECTED_COUNTS.students,
    configuredStudents.length,
    configuredStudents.length === PBL_MAIN_EXPECTED_COUNTS.students,
  )
  add(
    "student-emails",
    "Scenario student email set is exactly student001 through student050",
    state.expectedEmails,
    configuredStudents.map((user) => user.email),
    sameStringSet(
      configuredStudents.map((user) => user.email),
      state.expectedEmails,
    ),
  )
  const studentShapeMismatches = configuredStudents
    .filter((user) => {
      const configured = PBL_MAIN_STUDENTS.find((student) => student.email === user.email)
      return !configured || user.role !== configured.role || user.name !== configured.name
    })
    .map((user) => user.email)
  add(
    "student-shape",
    "All scenario students have configured names and STUDENT role",
    [],
    studentShapeMismatches,
    studentShapeMismatches.length === 0 && configuredStudents.length === 50,
  )
  const studentPasswordResults = await Promise.all(
    configuredStudents.map(async (user) => ({
      email: user.email,
      matches: await bcrypt.compare("student123", user.passwordHash),
    })),
  )
  const passwordMismatches = studentPasswordResults
    .filter((result) => !result.matches)
    .map((result) => result.email)
  add(
    "student-passwords",
    "All scenario student passwords use the configured bcrypt-compatible value",
    [],
    passwordMismatches,
    passwordMismatches.length === 0 && configuredStudents.length === 50,
  )
  add(
    "no-extra-scenario-students",
    "No unconfigured or 51st scenario student exists",
    [],
    extraScenarioStudents.map((user) => user.email),
    extraScenarioStudents.length === 0,
  )

  add(
    "course-candidate-count",
    "Exactly one record uses the scenario course identity",
    1,
    state.courseCandidates.length,
    state.courseCandidates.length === 1,
  )
  add(
    "course-count",
    "Exactly one scenario course is addressable by its unique invite code",
    PBL_MAIN_EXPECTED_COUNTS.courses,
    state.course ? 1 : 0,
    Boolean(state.course),
  )
  add(
    "course-shape",
    "Scenario course fields and teacher relationship match configuration",
    {
      name: PBL_MAIN_COURSE.name,
      description: PBL_MAIN_COURSE.description,
      inviteCode: PBL_MAIN_COURSE.inviteCode,
      teacherEmail: PBL_MAIN_TEACHER.email,
      startDate: PBL_MAIN_COURSE.startDate,
      endDate: PBL_MAIN_COURSE.endDate,
    },
    state.course
      ? {
          name: state.course.name,
          description: state.course.description,
          inviteCode: state.course.inviteCode,
          teacherEmail: state.course.teacher.email,
          startDate: state.course.startDate.toISOString(),
          endDate: state.course.endDate.toISOString(),
        }
      : null,
    Boolean(
      state.course &&
        state.course.name === PBL_MAIN_COURSE.name &&
        state.course.description === PBL_MAIN_COURSE.description &&
        state.course.inviteCode === PBL_MAIN_COURSE.inviteCode &&
        state.course.teacher.email === PBL_MAIN_TEACHER.email &&
        state.course.startDate.toISOString() === PBL_MAIN_COURSE.startDate &&
        state.course.endDate.toISOString() === PBL_MAIN_COURSE.endDate,
    ),
  )

  const courseMembers = state.course?.members ?? []
  const courseMemberEmails = courseMembers.map((member) => member.user.email)
  add(
    "course-membership-count",
    "Scenario course has exactly 50 course-member rows",
    PBL_MAIN_EXPECTED_COUNTS.courseMemberships,
    courseMembers.length,
    courseMembers.length === PBL_MAIN_EXPECTED_COUNTS.courseMemberships,
  )
  add(
    "course-membership-set",
    "Course membership is exactly the configured 50 students",
    state.expectedEmails,
    courseMemberEmails,
    sameStringSet(courseMemberEmails, state.expectedEmails),
  )
  const inactiveCourseMembers = courseMembers
    .filter((member) => member.leftAt !== null)
    .map((member) => member.user.email)
  add(
    "course-memberships-active",
    "All 50 scenario course memberships are active",
    [],
    inactiveCourseMembers,
    inactiveCourseMembers.length === 0 && courseMembers.length === 50,
  )

  const projects = state.course?.projects ?? []
  add(
    "project-count",
    "Scenario course contains exactly one project",
    PBL_MAIN_EXPECTED_COUNTS.projects,
    projects.length,
    projects.length === PBL_MAIN_EXPECTED_COUNTS.projects,
  )
  add(
    "project-shape",
    "Scenario project fields and Course relationship match configuration",
    {
      name: PBL_MAIN_PROJECT.name,
      description: PBL_MAIN_PROJECT.description,
      status: PBL_MAIN_PROJECT.status,
      maxGroupSize: PBL_MAIN_PROJECT.maxGroupSize,
      startDate: PBL_MAIN_PROJECT.startDate,
      endDate: PBL_MAIN_PROJECT.endDate,
      courseName: PBL_MAIN_COURSE.name,
    },
    state.project
      ? {
          name: state.project.name,
          description: state.project.description,
          status: state.project.status,
          maxGroupSize: state.project.maxGroupSize,
          startDate: toIso(state.project.startDate),
          endDate: toIso(state.project.endDate),
          courseName: state.course?.name ?? null,
        }
      : null,
    Boolean(
      state.project &&
        state.project.name === PBL_MAIN_PROJECT.name &&
        state.project.description === PBL_MAIN_PROJECT.description &&
        state.project.status === PBL_MAIN_PROJECT.status &&
        state.project.maxGroupSize === PBL_MAIN_PROJECT.maxGroupSize &&
        toIso(state.project.startDate) === PBL_MAIN_PROJECT.startDate &&
        toIso(state.project.endDate) === PBL_MAIN_PROJECT.endDate &&
        state.course?.name === PBL_MAIN_COURSE.name,
    ),
  )

  const stages = state.project?.stages ?? []
  const actualStages = stages.map((stage) => ({
    order: stage.order,
    name: stage.name,
    description: stage.description,
    guideText: stage.guideText,
    exampleAssetUrl: stage.exampleAssetUrl,
    aiTutorEnabled: stage.aiTutorEnabled,
    selfCheckItems: stage.selfCheckItems,
  }))
  const expectedStages = PBL_MAIN_STAGES.map((stage) => ({
    order: stage.order,
    name: stage.name,
    description: null,
    guideText: null,
    exampleAssetUrl: null,
    aiTutorEnabled: false,
    selfCheckItems: null,
  }))
  add(
    "stage-count",
    "Scenario project has exactly five stages",
    PBL_MAIN_EXPECTED_COUNTS.stages,
    stages.length,
    stages.length === PBL_MAIN_EXPECTED_COUNTS.stages,
  )
  add(
    "stage-order",
    "Stage names and order fields exactly match configuration",
    expectedStages,
    actualStages,
    JSON.stringify(actualStages) === JSON.stringify(expectedStages),
  )

  const groups = state.project?.groups ?? []
  const expectedTeamNames = PBL_MAIN_TEAMS.map((team) => team.name)
  const actualTeamNames = groups.map((group) => group.name)
  add(
    "team-count",
    "Scenario project has exactly 10 teams",
    PBL_MAIN_EXPECTED_COUNTS.teams,
    groups.length,
    groups.length === PBL_MAIN_EXPECTED_COUNTS.teams,
  )
  add(
    "team-set",
    "Team set is exactly Team 01 through Team 10",
    expectedTeamNames,
    actualTeamNames,
    sameStringSet(actualTeamNames, expectedTeamNames),
  )
  const teamShapeMismatches = groups
    .filter(
      (group) =>
        group.maxMembers !== 5 ||
        group.researchDirection !== null ||
        group.lastActivityAt !== null ||
        group.projectCompletedAt !== null ||
        group.healthStatus !== "HEALTHY",
    )
    .map((group) => group.name)
  add(
    "team-base-shape",
    "Teams retain an activity-free base state",
    [],
    teamShapeMismatches,
    teamShapeMismatches.length === 0 && groups.length === 10,
  )

  const allMemberships = groups.flatMap((group) =>
    group.memberships.map((membership) => ({
      groupName: group.name,
      email: membership.user.email,
      isLeader: membership.isLeader,
      joinedAt: membership.joinedAt,
      projectId: membership.projectId,
      groupId: membership.groupId,
    })),
  )
  add(
    "group-membership-count",
    "Exactly 49 formal team memberships exist",
    PBL_MAIN_EXPECTED_COUNTS.groupMemberships,
    allMemberships.length,
    allMemberships.length === PBL_MAIN_EXPECTED_COUNTS.groupMemberships,
  )

  const membershipMismatches: string[] = []
  for (const configuredTeam of PBL_MAIN_TEAMS) {
    const group = groups.find((candidate) => candidate.name === configuredTeam.name)
    const actualEmails = group?.memberships.map((membership) => membership.user.email) ?? []
    if (!sameStringSet(actualEmails, configuredTeam.memberEmails)) {
      membershipMismatches.push(configuredTeam.name)
    }
  }
  add(
    "group-membership-allocation",
    "Each team has exactly its configured students",
    [],
    membershipMismatches,
    membershipMismatches.length === 0 && groups.length === 10,
  )

  const expectedTeamSizes = Object.fromEntries(
    PBL_MAIN_TEAMS.map((team) => [team.name, team.number === 10 ? 4 : 5]),
  )
  const actualTeamSizes = Object.fromEntries(
    groups.map((group) => [group.name, group.memberships.length]),
  )
  add(
    "team-sizes",
    "Team 01-09 have five members and Team 10 has four",
    expectedTeamSizes,
    actualTeamSizes,
    JSON.stringify(actualTeamSizes) === JSON.stringify(expectedTeamSizes),
  )

  const leaderMismatches = PBL_MAIN_TEAMS.filter((configuredTeam) => {
    const group = groups.find((candidate) => candidate.name === configuredTeam.name)
    const leaders = group?.memberships.filter((membership) => membership.isLeader) ?? []
    return leaders.length !== 1 || leaders[0].user.email !== configuredTeam.leaderEmail
  }).map((team) => team.name)
  add(
    "team-leaders",
    "Each team has exactly one deterministic leader",
    [],
    leaderMismatches,
    leaderMismatches.length === 0 && groups.length === 10,
  )

  const membershipCountsByStudent = new Map<string, number>()
  for (const membership of allMemberships) {
    membershipCountsByStudent.set(
      membership.email,
      (membershipCountsByStudent.get(membership.email) ?? 0) + 1,
    )
  }
  const duplicateMemberships = [...membershipCountsByStudent.entries()]
    .filter(([, count]) => count > 1)
    .map(([email, count]) => ({ email, count }))
  add(
    "no-multiple-teams",
    "No scenario student belongs to multiple teams in the project",
    [],
    duplicateMemberships,
    duplicateMemberships.length === 0,
  )
  add(
    "student050-unassigned",
    "Student050 has no formal team membership",
    0,
    membershipCountsByStudent.get("pbl.student050@example.com") ?? 0,
    !membershipCountsByStudent.has("pbl.student050@example.com"),
  )

  const applications = state.project?.applications ?? []
  add(
    "application-count",
    "Exactly the two configured team applications exist",
    PBL_MAIN_EXPECTED_COUNTS.applications,
    applications.length,
    applications.length === PBL_MAIN_EXPECTED_COUNTS.applications,
  )
  const applicationMismatches = PBL_MAIN_APPLICATIONS.filter((configured) => {
    const application = applications.find(
      (candidate) => candidate.user.email === configured.applicantEmail,
    )
    return (
      !application ||
      application.group.name !== configured.teamName ||
      application.status !== configured.status ||
      application.createdAt.toISOString() !== configured.createdAt
    )
  }).map((application) => application.applicantEmail)
  add(
    "application-shape",
    "Pending and rejected applications match configured users, team, status, and time",
    [],
    applicationMismatches,
    applicationMismatches.length === 0 && applications.length === 2,
  )

  const pending = applications.filter((application) => application.status === "PENDING")
  add(
    "student050-pending",
    "Student050 has one Pending application to Team 10",
    {
      email: "pbl.student050@example.com",
      team: "PBL Scenario Team 10",
      status: "PENDING",
    },
    pending.map((application) => ({
      email: application.user.email,
      team: application.group.name,
      status: application.status,
    })),
    pending.length === 1 &&
      pending[0].user.email === "pbl.student050@example.com" &&
      pending[0].group.name === "PBL Scenario Team 10",
  )

  const rejected = applications.filter((application) => application.status === "REJECTED")
  const student040Membership = allMemberships.find(
    (membership) => membership.email === "pbl.student040@example.com",
  )
  add(
    "student040-rejected-history",
    "Student040 keeps an earlier Rejected Team 10 application and later joins Team 08",
    {
      rejectedTeam: "PBL Scenario Team 10",
      formalTeam: "PBL Scenario Team 08",
      rejectedBeforeJoined: true,
    },
    rejected.length === 1
      ? {
          rejectedTeam: rejected[0].group.name,
          formalTeam: student040Membership?.groupName ?? null,
          rejectedBeforeJoined: student040Membership
            ? rejected[0].createdAt < student040Membership.joinedAt
            : false,
        }
      : rejected.map((application) => application.user.email),
    rejected.length === 1 &&
      rejected[0].user.email === "pbl.student040@example.com" &&
      rejected[0].group.name === "PBL Scenario Team 10" &&
      student040Membership?.groupName === "PBL Scenario Team 08" &&
      rejected[0].createdAt < student040Membership.joinedAt,
  )

  const activityTotal = Object.values(state.activity).reduce(
    (sum, count) => sum + count,
    0,
  )
  add(
    "no-premature-activity",
    "No stage work, snapshots, discussion, peer comments, likes, feedback, intervention, or notification exists",
    {
      stageWorks: 0,
      stageWorkSnapshots: 0,
      stageWorkComments: 0,
      stageWorkLikes: 0,
      stageWorkCommentLikes: 0,
      discussionPosts: 0,
      discussionReplies: 0,
      discussionPostLikes: 0,
      discussionReplyLikes: 0,
      teacherInterventions: 0,
      notifications: 0,
    },
    state.activity,
    activityTotal === 0,
  )

  const sentinelUserEmails = state.sentinelUsers.map((user) => user.email)
  add(
    "existing-test-users",
    "Existing teacher@example.com and student@example.com remain",
    [...EXISTING_DATA_SENTINELS.userEmails],
    sentinelUserEmails,
    sameStringSet(sentinelUserEmails, [...EXISTING_DATA_SENTINELS.userEmails]),
  )
  const sentinelCourseNames = state.sentinelCourses.map((course) => course.name)
  add(
    "existing-seed-course",
    "The course created by the existing seed remains",
    [...EXISTING_DATA_SENTINELS.courseNames],
    sentinelCourseNames,
    EXISTING_DATA_SENTINELS.courseNames.every((name) =>
      sentinelCourseNames.includes(name),
    ),
  )

  if (manifest) {
    add(
      "manifest-scenario-id",
      "Manifest belongs to this scenario",
      PBL_MAIN_SCENARIO_ID,
      manifest.scenarioId,
      manifest.scenarioId === PBL_MAIN_SCENARIO_ID,
    )
  }

  return checks
}

export function failedChecks(checks: ValidationCheck[]) {
  return checks.filter((check) => !check.passed)
}

export function formatConflictReport(checks: ValidationCheck[]) {
  return {
    scenarioId: PBL_MAIN_SCENARIO_ID,
    status: "conflict",
    message:
      "Scenario records already exist but do not exactly match configuration. No database writes were attempted.",
    conflicts: failedChecks(checks),
  }
}

export async function listPreservedCourses(
  db: Prisma.TransactionClient,
  scenarioCourseId: string | null,
): Promise<PreservedCourse[]> {
  return db.course.findMany({
    where: scenarioCourseId ? { id: { not: scenarioCourseId } } : undefined,
    select: {
      id: true,
      name: true,
      teacherId: true,
      inviteCode: true,
    },
    orderBy: { createdAt: "asc" },
  })
}

export async function loadManifest(): Promise<ScenarioManifest | null> {
  try {
    const text = await readFile(MANIFEST_PATH, "utf8")
    return JSON.parse(text) as ScenarioManifest
  } catch (error) {
    const code =
      typeof error === "object" && error && "code" in error
        ? String(error.code)
        : null
    if (code === "ENOENT") return null
    throw error
  }
}

async function writeOutputFile(filePath: string, content: string) {
  await mkdir(path.dirname(filePath), { recursive: true })
  await writeFile(filePath, content, "utf8")
}

export async function writeJson(filePath: string, value: unknown) {
  await writeOutputFile(filePath, `${JSON.stringify(value, null, 2)}\n`)
}

export async function writeText(filePath: string, value: string) {
  await writeOutputFile(filePath, value.endsWith("\n") ? value : `${value}\n`)
}

function csvCell(value: unknown) {
  const text =
    value === null || value === undefined
      ? ""
      : typeof value === "string"
        ? value
        : JSON.stringify(value)
  return `"${text.replaceAll('"', '""')}"`
}

export function toCsv(
  headers: string[],
  rows: Array<Record<string, unknown>>,
) {
  return [
    headers.map(csvCell).join(","),
    ...rows.map((row) => headers.map((header) => csvCell(row[header])).join(",")),
  ].join("\n")
}

export function validationMarkdown(
  generatedAt: string,
  checks: ValidationCheck[],
) {
  const failures = failedChecks(checks)
  const lines = [
    `# PBL Main Base Validation`,
    "",
    `- Scenario: \`${PBL_MAIN_SCENARIO_ID}\``,
    `- Generated: ${generatedAt}`,
    `- Result: ${failures.length === 0 ? "PASS" : "FAIL"}`,
    `- Checks: ${checks.length}`,
    `- Passed: ${checks.length - failures.length}`,
    `- Failed: ${failures.length}`,
    "",
    "| Result | Rule | Expected | Actual |",
    "| --- | --- | --- | --- |",
    ...checks.map(
      (check) =>
        `| ${check.passed ? "PASS" : "FAIL"} | ${check.label.replaceAll("|", "\\|")} | ${JSON.stringify(check.expected).replaceAll("|", "\\|")} | ${JSON.stringify(check.actual).replaceAll("|", "\\|")} |`,
    ),
  ]

  return lines.join("\n")
}
