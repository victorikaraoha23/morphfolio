import test from "node:test";
import assert from "node:assert/strict";
import { normalizeVisualReviewCandidate } from "../src/lib/templates/normalize-visual-review.mjs";

const validScores = {
  artDirection: 82,
  visualHierarchy: 81,
  typography: 80,
  responsiveDesign: 83,
  contentPresentation: 84,
  accessibility: 85
};

test("bounds oversized reviewer summary and finding prose without changing scores", () => {
  const result = normalizeVisualReviewCandidate({
    scores: validScores,
    summary: "  " + "s".repeat(700),
    findings: [{
      severity: "major",
      page: "p".repeat(100),
      issue: "i".repeat(300),
      correction: "c".repeat(420)
    }]
  });

  assert.equal(result.summary.length, 500);
  assert.equal(result.findings[0].page.length, 80);
  assert.equal(result.findings[0].issue.length, 240);
  assert.equal(result.findings[0].correction.length, 360);
  assert.deepEqual(result.scores, validScores);
});

test("caps findings at twelve while retaining critical and major findings", () => {
  const findings = Array.from({ length: 14 }, (_, index) => ({
    severity: "minor",
    page: "index.html",
    issue: "Minor issue " + index,
    correction: "Minor correction " + index
  }));
  findings[12].severity = "major";
  findings[13].severity = "critical";

  const result = normalizeVisualReviewCandidate({ scores: validScores, summary: "Review", findings });
  assert.equal(result.findings.length, 12);
  assert.deepEqual(result.findings.slice(0, 2).map((item) => item.severity), ["critical", "major"]);
});

test("preserves malformed finding entries for strict validation and does not repair invalid scores", () => {
  const result = normalizeVisualReviewCandidate({
    scores: { ...validScores, artDirection: "excellent" },
    summary: "Review",
    findings: [
      { severity: "blocker", page: "index.html", issue: "bad", correction: "bad" },
      { severity: "major", page: "index.html", issue: "broken link", correction: "Add a valid destination." },
      { severity: "minor", page: "index.html", issue: 42, correction: "Fix it." },
      null
    ]
  });

  assert.equal(result.scores.artDirection, "excellent");
  assert.equal(result.findings.length, 4);
  assert.equal(result.findings[0].severity, "blocker");
  assert.equal(result.findings.find((item) => item?.severity === "minor").issue, 42);
  assert.ok(result.findings.includes(null));
});

test("leaves missing core fields untouched so strict schema validation can reject them", () => {
  const candidate = { scores: validScores, summary: 42, findings: "not-an-array" };
  const result = normalizeVisualReviewCandidate(candidate);
  assert.equal(result.summary, 42);
  assert.equal(result.findings, "not-an-array");
});
