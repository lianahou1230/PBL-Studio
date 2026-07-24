import { prisma } from "@/lib/db"
import { fail, ok } from "@/lib/http"
import { requireAuth } from "@/lib/auth"
import { getAccessibleProject, getMyProjectMembership } from "@/lib/project-collab"
import { chatCompletion, type ChatMessage } from "@/lib/deepseek"

export async function POST(_: Request, context: { params: Promise<{ stageWorkId: string }> }) {
  const user = await requireAuth()
  if (!user) return fail("Not signed in", 401)
  if (user.role !== "STUDENT") return fail("Students only", 403)

  const { stageWorkId } = await context.params

  // Get the target (other team's) work
  const target = await prisma.stageWork.findUnique({
    where: { id: stageWorkId },
    include: {
      project: { select: { id: true, name: true } },
      group: { select: { id: true, name: true } },
      stage: { select: { id: true, name: true, guideText: true } },
    },
  })
  if (!target || !target.isPublished) return fail("Showcase item not found", 404)

  // Verify access
  const project = await getAccessibleProject(target.project.id, user)
  if (!project) return fail("You don't have permission", 403)

  // Get viewer's own team's work for the same stage
  const membership = await getMyProjectMembership(target.project.id, user.id)
  if (!membership) return fail("You must be in a team to use this feature", 403)
  if (membership.groupId === target.groupId) return fail("This is your own team's work", 400)

  const myWork = await prisma.stageWork.findUnique({
    where: {
      groupId_stageId: {
        groupId: membership.groupId,
        stageId: target.stageId,
      },
    },
  })

  const teamBSection = myWork?.draftContent?.trim()
    ? "\n## Team B Deliverable (the viewer's own team)\n**Team:** " + membership.group.name + "\n**Content:**\n" + myWork.draftContent.trim()
    : "\n## Team B Deliverable\nThe viewer's team has NOT yet submitted content for this stage."

  const prompt = "You are an expert PBL (Project-Based Learning) reviewer. Compare TWO team deliverables for the same project stage and provide constructive analysis.\n\n" +
    "## Project: " + target.project.name + "\n" +
    "## Stage: " + target.stage.name + "\n" +
    "## Stage Guide: " + (target.stage.guideText || "Not provided") + "\n\n" +
    "## Team A Deliverable (the team being reviewed)\n" +
    "**Team:** " + target.group.name + "\n" +
    "**Content:**\n" + (target.publicContent || "(No content)") + "\n" +
    teamBSection + "\n\n" +
    "## Your Task\n" +
    "Provide a balanced analysis in the same language as the deliverables. Structure your response EXACTLY as:\n\n" +
    "### Team A Strengths\n" +
    "- Bullet points of what Team A (the reviewed team) did well\n\n" +
    "### Team A Improvements\n" +
    "- Bullet points of specific areas Team A could improve\n\n" +
    "### Team B Strengths\n" +
    "- Bullet points of what Team B (viewer's team) did well (if no content, note that)\n\n" +
    "### Team B Improvements\n" +
    "- Bullet points of specific areas Team B could improve\n\n" +
    "### Key Takeaways\n" +
    "- 2-3 actionable insights the viewer can apply to their own work\n\n" +
    "Be specific, constructive, and kind. Reference the stage guide where relevant. Under 350 words total."

  try {
    const messages: ChatMessage[] = [
      { role: "system", content: prompt },
      { role: "user", content: "Please analyze these two deliverables." },
    ]
    const result = await chatCompletion(messages, { temperature: 0.5, maxTokens: 1024 })
    return ok({
      analysis: {
        content: result.content,
        comparedTeam: target.group.name,
        usage: result.usage,
      },
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : "AI analysis unavailable"
    return fail(message, 502)
  }
}
