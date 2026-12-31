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
    const findings = normalized.findings.flatMap((finding) => {
      if (!finding || typeof finding !== "object" || Array.isArray(finding)) return [];
      if (!SEVERITIES.has(finding.severity)) return [];

      const page = trimField(finding.page, 80);
      const issue = trimField(finding.issue, 240);
      const correction = trimField(finding.correction, 360);
      if (page === null || issue === null || correction === null) return [];

      return [{ severity: finding.severity, page, issue, correction }];
    });

    const priority = { critical: 0, major: 1, minor: 2 };
    normalized.findings = findings
      .map((finding, index) => ({ finding, index }))
      .sort((a, b) => priority[a.finding.severity] - priority[b.finding.severity] || a.index - b.index)
      .slice(0, 12)
      .map(({ finding }) => finding);
  }

  return normalized;
}
