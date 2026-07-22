/** Default 5-stage scaffold for new engineering PBL projects. */
export const DEFAULT_PROJECT_STAGES_DATA = [
  {
    order: 1,
    name: "Problem framing",
    description: "Define users, context, and the core problem",
    guideText:
      "State who is affected, in what setting, and what problem you are solving. Stay with the problem before proposing solutions.",
    aiTutorEnabled: true,
  },
  {
    order: 2,
    name: "Concept generation",
    description: "Generate and compare design options",
    guideText:
      "Propose several approaches. Note trade-offs, risks, and why you set some options aside.",
    aiTutorEnabled: true,
  },
  {
    order: 3,
    name: "Feasibility review",
    description: "Check technical, time, and resource fit",
    guideText:
      "Score options against clear criteria (tech, schedule, user value). Recommend one path and list next steps.",
    aiTutorEnabled: false,
  },
  {
    order: 4,
    name: "Prototyping",
    description: "Build a working sketch or key flow",
    guideText:
      "Share sketches, links, or a thin slice. Call out critical interactions and data flows.",
    aiTutorEnabled: false,
  },
  {
    order: 5,
    name: "Test & reflect",
    description: "Validate results and plan the next iteration",
    guideText:
      "Record how you tested, what you found, and open questions for the next cycle.",
    aiTutorEnabled: true,
  },
] as const
