const SEVERITIES = new Set(["critical", "major", "minor"]);

function trimField(value, maxLength) {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : null;
}

/**
 * Normalize non-scoring reviewer prose before strict schema validation.
 * Scores are deliberately passed through unchanged so malformed or missing
 * scores still fail validation rather than being guessed or made more lenient.
 */
export function normalizeVisualReviewCandidate(candidate) {
  if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) {
    return candidate;
  }

  const normalized = { ...candidate };

  if (typeof normalized.summary === "string") {
    normalized.summary = normalized.summary.trim().slice(0, 500);
  }

  if (Array.isArray(normalized.findings)) {
    const priority = { critical: 0, major: 1, minor: 2 };
    normalized.findings = normalized.findings
      .map((finding, index) => {
        if (!finding || typeof finding !== "object" || Array.isArray(finding)) {
          return { finding, index, priority: -1 };
        }
        const bounded = { ...finding };
        for (const [field, maxLength] of [["page", 80], ["issue", 240], ["correction", 360]]) {
          if (typeof bounded[field] === "string") bounded[field] = bounded[field].trim().slice(0, maxLength);
        }
        return { finding: bounded, index, priority: priority[bounded.severity] ?? -1 };
      })
      .sort((a, b) => a.priority - b.priority || a.index - b.index)
      .slice(0, 12)
      .map(({ finding }) => finding);
  }

  return normalized;
}
