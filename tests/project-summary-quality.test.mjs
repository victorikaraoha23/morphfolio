import test from "node:test";
import assert from "node:assert/strict";
import { assertProjectSummaryQuality, getProjectSummaryQualityIssues } from "../src/modules/intelligence/project-summary-quality.mjs";

const readme = {
  source: "readme",
  id: "readme_intro",
  excerpt: "A comprehensive platform for managing personal finances with automated budgeting, expense tracking, recurring payments, and detailed financial reports for modern households."
};

test("project summaries remain concise and original rather than copying README prose", () => {
  const copied = "A comprehensive platform for managing personal finances with automated budgeting and expense tracking.";
  assert.ok(getProjectSummaryQualityIssues(copied, [readme]).includes("summary_copies_readme"));
  const original = "Helps households understand spending patterns and plan recurring costs through a focused budgeting workflow.";
  assert.deepEqual(getProjectSummaryQualityIssues(original, [readme]), []);
  assert.doesNotThrow(() => assertProjectSummaryQuality(original, [readme]));
});

test("project summary quality guard rejects verbose multi-sentence output", () => {
  const verbose = "This is a useful project. It has many features. It also includes several tools. It does much more.";
  assert.ok(getProjectSummaryQualityIssues(verbose, []).includes("summary_too_many_sentences"));
  assert.throws(() => assertProjectSummaryQuality(verbose, []), { name: "AI_InvalidStructuredOutputError" });
});

test("project summary guard does not reject short evidence-backed summaries for incidental shared terms", () => {
  const summary = "An open-source task tracker for small engineering teams.";
  assert.deepEqual(getProjectSummaryQualityIssues(summary, [readme]), []);
});


test("project summary sentence counting tolerates common abbreviations", () => {
  const summary = "A toolkit for API testing, e.g. validating response contracts and request behavior.";
  assert.deepEqual(getProjectSummaryQualityIssues(summary, []), []);
});


test("project summary guard catches copied complete sentences containing common words", () => {
  const excerpt = "A tool for the management of tasks and projects in a team with a focus on ease of use.";
  assert.ok(getProjectSummaryQualityIssues(excerpt, [{ source: "readme", excerpt }]).includes("summary_copies_readme"));
});

test("project summary sentence counting handles initialisms such as U.S.", () => {
  const summary = "A dashboard for U.S. tax filings. It organizes quarterly payments.";
  assert.deepEqual(getProjectSummaryQualityIssues(summary, []), []);
});


test("sentence counting tolerates company and place abbreviations", () => {
  const summary = "Acme Inc. builds a St. Louis transit viewer. It shows routes.";
  assert.deepEqual(getProjectSummaryQualityIssues(summary, []), []);
});

test("sentence counting tolerates U.S. initialisms inside valid summaries", () => {
  const summary = "A dashboard for U.S. tax filings. It organizes quarterly payments.";
  assert.deepEqual(getProjectSummaryQualityIssues(summary, []), []);
});

test("rejects an exact copied README sentence even when stop words dominate", () => {
  const excerpt = "A tool for managing and tracking the progress of tasks and projects in a team.";
  assert.ok(getProjectSummaryQualityIssues(excerpt, [{ source: "readme", excerpt }]).includes("summary_copies_readme"));
});
