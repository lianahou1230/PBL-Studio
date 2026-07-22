import { COLLAB_HEALTH_LABEL, type CollabHealthLabel } from "@/lib/ui-labels"

/** Inputs shared by monitor scoring and CSV export (no derived score/label). */
export type CollabScoreInputs = {
  discussionPosts30d: number
  discussionReplies30d: number
  draftSnapshots7d: number
  stageWorkComments30d: number
  interventions30d: number
  publishedStages: number
  completedStages: number
  inactiveMemberCount: number
}

export type GroupUpdateStatusForScore = "normal" | "warning" | "danger"

/**
 * Interpretable multi-pillar collaboration-health heuristic for multi-team PBL
 * prioritisation. Not a validated diagnostic of learning quality.
 *
 * Pedagogical pillars (positive process evidence):
 * 1. Dialogue — knowledge-building discourse inside the team
 *    (posts = initiating shared inquiry; replies = reciprocal responsiveness).
 * 2. Iteration — recent formative revision of stage work (designerly PBL practice;
 *    7-day window so old history cannot inflate the signal).
 * 3. Peer exchange — cross-group comments on published artefacts (authentic
 *    audience / co-creation beyond the home team).
 * 4. Progress — externalised milestones: publication enables inspection/peer
 *    review; completion marks stage-gate accountability. Publication is weighted
 *    slightly above completion because inspectable artefacts feed the
 *    evidence-to-intervention loop.
 *
 * Risk adjustments (subtractive, capped):
 * 5. Equity — inactive members (>3 days) violate individual accountability in
 *    cooperative learning; stronger penalty than scaffolding need.
 * 6. Scaffolding need — recent instructor interventions are desirable teaching
 *    acts, but repeated support is a mild prioritisation signal that the group
 *    should not appear Strong from residual activity alone.
 *
 * Continuity ceilings (group dormancy overrides local counts):
 *  - warning (quiet 2–3 days) → score ≤ 52
 *  - danger (no/late updates) → score ≤ 28
 *
 * Formula (documented for thesis / teacher interpretability):
 *   dialogue   = min(posts×4, 16) + min(replies×2, 12)           // max 28
 *   iteration  = min(snapshots_7d×3, 18)                         // max 18
 *   peer       = min(peer_comments_30d×3, 15)                    // max 15
 *   progress   = min(published×5, 15) + min(completed×4, 12)     // max 27
 *   engagement = dialogue + iteration + peer + progress          // max 88
 *   penalties  = min(inactive×7, 21) + min(interventions×3, 9)   // max 30
 *   score      = clamp(engagement − penalties, 0, 100) + status ceilings
 *   labels     = Strong ≥ 40, Moderate ≥ 20, else Weak
 */
export type CollabScoreBreakdown = {
  dialogue: number
  iteration: number
  peerExchange: number
  progress: number
  engagement: number
  equityPenalty: number
  scaffoldPenalty: number
  beforeStatusCap: number
  score: number
  label: CollabHealthLabel
}

function clamp(n: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, n))
}

export function breakdownScoreFromMetrics(
  m: CollabScoreInputs,
  updateStatus: GroupUpdateStatusForScore,
): CollabScoreBreakdown {
  const dialogue =
    clamp(m.discussionPosts30d * 4, 0, 16) + clamp(m.discussionReplies30d * 2, 0, 12)
  const iteration = clamp(m.draftSnapshots7d * 3, 0, 18)
  const peerExchange = clamp(m.stageWorkComments30d * 3, 0, 15)
  const progress = clamp(m.publishedStages * 5, 0, 15) + clamp(m.completedStages * 4, 0, 12)
  const engagement = dialogue + iteration + peerExchange + progress

  const equityPenalty = clamp(m.inactiveMemberCount * 7, 0, 21)
  const scaffoldPenalty = clamp(m.interventions30d * 3, 0, 9)
  let score = engagement - equityPenalty - scaffoldPenalty
  const beforeStatusCap = score

  if (updateStatus === "danger") score = Math.min(score, 28)
  else if (updateStatus === "warning") score = Math.min(score, 52)

  score = Math.round(clamp(score, 0, 100))

  return {
    dialogue,
    iteration,
    peerExchange,
    progress,
    engagement,
    equityPenalty,
    scaffoldPenalty,
    beforeStatusCap: Math.round(clamp(beforeStatusCap, 0, 100)),
    score,
    label: labelFromScore(score),
  }
}

export function scoreFromMetrics(m: CollabScoreInputs, updateStatus: GroupUpdateStatusForScore): number {
  return breakdownScoreFromMetrics(m, updateStatus).score
}

export function labelFromScore(score: number): CollabHealthLabel {
  if (score >= 40) return COLLAB_HEALTH_LABEL.strong
  if (score >= 20) return COLLAB_HEALTH_LABEL.moderate
  return COLLAB_HEALTH_LABEL.weak
}
