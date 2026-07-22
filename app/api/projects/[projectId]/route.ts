import { fail, ok } from "@/lib/http"
import { requireAuth } from "@/lib/auth"
import { getAccessibleProject } from "@/lib/project-collab"

export async function GET(_: Request, context: { params: Promise<{ projectId: string }> }) {
  const user = await requireAuth()
  if (!user) return fail("Not signed in", 401)

  const { projectId } = await context.params
  const project = await getAccessibleProject(projectId, user)
  if (!project) return fail("Project not found or you don't have access", 404)

  return ok({
    project: {
      id: project.id,
      name: project.name,
      description: project.description,
      timeline:
        project.startDate && project.endDate
          ? `${project.startDate.toLocaleDateString("en-US")} - ${project.endDate.toLocaleDateString("en-US")}`
          : "No timeline set",
      goal: project.description || "The instructor has not set a project goal yet.",
      background: `Course: ${project.course.name}`,
      maxGroupSize: project.maxGroupSize,
      status: project.status,
      stages: project.stages.map((stage) => ({
        id: stage.id,
        name: stage.name,
        description: stage.description,
        order: stage.order,
      })),
    },
  })
}
