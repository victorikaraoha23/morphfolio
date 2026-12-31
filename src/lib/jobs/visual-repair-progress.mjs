/**
 * A repair round is stalled only when the exact actionable finding set remains
 * unchanged and neither the score nor blocking-finding count improves.
 * A changed signature must get another bounded repair attempt even if aggregate
 * metrics are temporarily flat; the three-round cap remains the hard limit.
 */
export function isVisualRepairStalled(current, previous) {
  return current.signature === previous.signature
    && current.score <= previous.score
    && current.blockingCount >= previous.blockingCount;
}
