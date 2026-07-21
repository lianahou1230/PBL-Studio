import { PrismaClient, UserRole, ProjectStatus } from "@prisma/client"
import bcrypt from "bcryptjs"

const prisma = new PrismaClient()

async function main() {
  await prisma.discussionReply.deleteMany()
  await prisma.discussionPost.deleteMany()
  await prisma.groupApplication.deleteMany()
  await prisma.groupMembership.deleteMany()
  await prisma.group.deleteMany()
  await prisma.projectStage.deleteMany()
  await prisma.project.deleteMany()
  await prisma.announcement.deleteMany()
  await prisma.courseMember.deleteMany()
  await prisma.course.deleteMany()
  await prisma.session.deleteMany()
  await prisma.user.deleteMany()

  const teacherPassword = await bcrypt.hash("teacher123", 10)
  const studentPassword = await bcrypt.hash("student123", 10)

  const teacher = await prisma.user.create({
    data: {
      name: "Dr. Alice Chen",
      email: "teacher@example.com",
      passwordHash: teacherPassword,
      role: UserRole.TEACHER,
    },
  })

  const student = await prisma.user.create({
    data: {
      name: "Jordan Lee",
      email: "student@example.com",
      passwordHash: studentPassword,
      role: UserRole.STUDENT,
    },
  })

  const course = await prisma.course.create({
    data: {
      name: "Engineering Design & Project-Based Learning",
      description:
        "Hands-on project work in teams — from problem framing through prototyping, showcase, and peer review.",
      inviteCode: "COURSE2026",
      teacherId: teacher.id,
      startDate: new Date("2026-03-01"),
      endDate: new Date("2026-06-30"),
    },
  })

  await prisma.courseMember.create({
    data: {
      userId: student.id,
      courseId: course.id,
    },
  })

  const project = await prisma.project.create({
    data: {
      name: "Campus Wayfinding App",
      description: "Design a mobile wayfinding tool for new students and campus visitors.",
      courseId: course.id,
      status: ProjectStatus.IN_PROGRESS,
    },
  })

  await prisma.projectStage.createMany({
    data: [
      {
        projectId: project.id,
        name: "Problem framing",
        description: "Define users, context, and the core engineering problem",
        order: 1,
      },
      {
        projectId: project.id,
        name: "Concept generation",
        description: "Generate and compare design alternatives",
        order: 2,
      },
      {
        projectId: project.id,
        name: "Prototyping",
        description: "Build and test a working sketch or key flow",
        order: 3,
      },
    ],
  })

  const group = await prisma.group.create({
    data: {
      name: "Team A",
      projectId: project.id,
      maxMembers: 5,
    },
  })

  await prisma.groupMembership.create({
    data: {
      groupId: group.id,
      projectId: project.id,
      userId: student.id,
      isLeader: true,
    },
  })

  await prisma.announcement.createMany({
    data: [
      {
        courseId: course.id,
        authorId: teacher.id,
        title: "Stage 1 deliverable due Friday",
        content: "Submit your problem statement and initial requirements by Friday 5 PM.",
        isPinned: true,
      },
      {
        courseId: course.id,
        authorId: teacher.id,
        title: "Midterm showcase prep",
        content: "Midterm showcase sessions start next week. Bring a working demo and one-slide summary.",
      },
    ],
  })
}

main()
  .catch((error) => {
    console.error(error)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
