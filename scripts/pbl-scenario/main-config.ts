export const PBL_MAIN_SCENARIO_ID = "pbl-main-v1"
export const PBL_MAIN_SCENARIO_MARKER = `[scenario:${PBL_MAIN_SCENARIO_ID}]`

export const BCRYPT_ROUNDS = 10

export type TeamCategory = "completed" | "in_progress" | "at_risk"
export type ActivityLevel = "high" | "medium" | "low"

export type TeamTarget = {
  category: TeamCategory
  targetCompletedStages: number
  activityLevel: ActivityLevel
  targetLastActiveHours: number
}

export const PBL_MAIN_TEACHER = {
  email: "pbl.teacher@example.com",
  password: "teacher123",
  name: "PBL Scenario Teacher",
  role: "TEACHER",
} as const

export const PBL_MAIN_STUDENTS = Array.from({ length: 50 }, (_, index) => {
  const suffix = String(index + 1).padStart(3, "0")
  return {
    number: index + 1,
    email: `pbl.student${suffix}@example.com`,
    password: "student123",
    name: `PBL Student ${suffix}`,
    role: "STUDENT" as const,
  }
})

export const PBL_MAIN_COURSE = {
  name: "PBL Scenario Validation Course",
  description: `Dedicated base course for PBL scenario validation. ${PBL_MAIN_SCENARIO_MARKER}`,
  inviteCode: "PBLMAINV1",
  startDate: "2026-07-01T00:00:00.000Z",
  endDate: "2026-12-31T23:59:59.999Z",
} as const

export const PBL_MAIN_PROJECT = {
  name: "Sustainable Smart Campus Challenge",
  description: `Design a sustainable, evidence-based smart-campus solution. ${PBL_MAIN_SCENARIO_MARKER}`,
  startDate: "2026-07-06T00:00:00.000Z",
  endDate: "2026-12-15T23:59:59.999Z",
  maxGroupSize: 5,
  status: "NOT_STARTED",
} as const

export const PBL_MAIN_STAGES = [
  { order: 1, name: "Problem Framing" },
  { order: 2, name: "Research and Requirement Analysis" },
  { order: 3, name: "Solution Design" },
  { order: 4, name: "Prototype and Validation" },
  { order: 5, name: "Reflection and Final Presentation" },
] as const

const TEAM_TARGETS: readonly TeamTarget[] = [
  {
    category: "completed",
    targetCompletedStages: 5,
    activityLevel: "high",
    targetLastActiveHours: 4,
  },
  {
    category: "completed",
    targetCompletedStages: 5,
    activityLevel: "high",
    targetLastActiveHours: 8,
  },
  {
    category: "completed",
    targetCompletedStages: 5,
    activityLevel: "high",
    targetLastActiveHours: 12,
  },
  {
    category: "completed",
    targetCompletedStages: 5,
    activityLevel: "high",
    targetLastActiveHours: 20,
  },
  {
    category: "in_progress",
    targetCompletedStages: 3,
    activityLevel: "medium",
    targetLastActiveHours: 48,
  },
  {
    category: "in_progress",
    targetCompletedStages: 3,
    activityLevel: "medium",
    targetLastActiveHours: 60,
  },
  {
    category: "in_progress",
    targetCompletedStages: 4,
    activityLevel: "medium",
    targetLastActiveHours: 54,
  },
  {
    category: "in_progress",
    targetCompletedStages: 4,
    activityLevel: "medium",
    targetLastActiveHours: 70,
  },
  {
    category: "at_risk",
    targetCompletedStages: 1,
    activityLevel: "low",
    targetLastActiveHours: 96,
  },
  {
    category: "at_risk",
    targetCompletedStages: 2,
    activityLevel: "low",
    targetLastActiveHours: 120,
  },
]

const TEAM_MEMBER_NUMBERS: readonly (readonly number[])[] = [
  [1, 2, 3, 4, 5],
  [6, 7, 8, 9, 10],
  [11, 12, 13, 14, 15],
  [16, 17, 18, 19, 20],
  [21, 22, 23, 24, 25],
  [26, 27, 28, 29, 30],
  [31, 32, 33, 34, 35],
  [36, 37, 38, 39, 40],
  [41, 42, 43, 44, 45],
  [46, 47, 48, 49],
]

export const PBL_MAIN_TEAMS = TEAM_MEMBER_NUMBERS.map((memberNumbers, index) => {
  const teamNumber = index + 1
  const suffix = String(teamNumber).padStart(2, "0")
  const memberEmails = memberNumbers.map(
    (studentNumber) => PBL_MAIN_STUDENTS[studentNumber - 1].email,
  )

  return {
    number: teamNumber,
    name: `PBL Scenario Team ${suffix}`,
    maxMembers: 5,
    memberEmails,
    leaderEmail: memberEmails[0],
    target: TEAM_TARGETS[index],
  }
})

export const PBL_MAIN_APPLICATIONS = [
  {
    applicantEmail: "pbl.student040@example.com",
    teamName: "PBL Scenario Team 10",
    status: "REJECTED",
    createdAt: "2026-07-05T09:00:00.000Z",
  },
  {
    applicantEmail: "pbl.student050@example.com",
    teamName: "PBL Scenario Team 10",
    status: "PENDING",
    createdAt: "2026-07-12T09:00:00.000Z",
  },
] as const

export const PBL_MAIN_TIMESTAMPS = {
  courseJoinedAt: "2026-07-02T09:00:00.000Z",
  groupJoinedAtBase: "2026-07-08T09:00:00.000Z",
} as const

export const EXISTING_DATA_SENTINELS = {
  userEmails: [] as readonly string[],
  courseNames: [] as readonly string[],
} as const

export const PBL_MAIN_EXPECTED_COUNTS = {
  teachers: 1,
  students: 50,
  courseMemberships: 50,
  courses: 1,
  projects: 1,
  stages: 5,
  teams: 10,
  groupMemberships: 49,
  applications: 2,
  pendingApplications: 1,
  rejectedApplications: 1,
} as const
