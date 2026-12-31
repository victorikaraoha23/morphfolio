export type VisualRepairProgress = {
  score: number;
  blockingCount: number;
  signature: string;
};

export function isVisualRepairStalled(
  current: VisualRepairProgress,
  previous: VisualRepairProgress
): boolean;
