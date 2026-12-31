import test from "node:test";
import assert from "node:assert/strict";
import { getPortfolioProfileQualityIssues } from "../src/modules/intelligence/portfolio-profile-quality.mjs";

const project = {
  title: "Telemetry Workbench",
  summary: "A TypeScript dashboard for inspecting distributed service telemetry and investigating production incidents."
};

test("accepts specific, source-grounded profile copy", () => {
  const draft = {
    headline: "Software engineer building TypeScript tools for reliable systems",
    biography: "I build software tools for observing and improving distributed systems. My work includes a telemetry dashboard for investigating production behavior, alongside automation projects that reduce repetitive engineering work."
  };
  assert.deepEqual(getPortfolioProfileQualityIssues(draft, "I build TypeScript tools for distributed systems and automation.", [project]), []);
});

test("rejects generic profile boilerplate", () => {
  const draft = {
    headline: "Passionate developer creating cutting-edge solutions",
    biography: "I am a highly motivated and results-driven professional."
  };
  assert.ok(getPortfolioProfileQualityIssues(draft, "I build small software projects.", [project]).includes("profile_generic_boilerplate"));
});

test("rejects unsupported quantified achievements", () => {
  const draft = {
    headline: "Software engineer focused on developer tools",
    biography: "I build developer tools used by 10,000 customers across production teams."
  };
  assert.ok(getPortfolioProfileQualityIssues(draft, "I build developer tools and automation.", [project]).includes("profile_unsupported_quantified_claim"));
});

test("rejects biographies that reproduce project descriptions instead of adding professional context", () => {
  const draft = {
    headline: "Software engineer focused on observability",
    biography: project.summary
  };
  assert.ok(getPortfolioProfileQualityIssues(draft, "I build observability tools.", [project]).includes("profile_copies_project_descriptions"));
});

test("allows quantified claims that appear in supplied facts", () => {
  const draft = {
    headline: "Software engineer focused on backend systems",
    biography: "I have 5 years of experience building backend systems and developer tooling."
  };
  assert.deepEqual(getPortfolioProfileQualityIssues(draft, "I have 5 years of experience building backend systems.", []), []);
});


test("rejects unsupported seniority, credentials and awards", () => {
  const draft = {
    headline: "Senior software engineer and award-winning founder",
    biography: "I am a certified engineer with a PhD in computer science."
  };
  assert.ok(getPortfolioProfileQualityIssues(draft, "I build software and automation projects.", [project]).includes("profile_unsupported_credentials_or_seniority"));
});

test("rejects written-out unsupported experience claims", () => {
  const draft = {
    headline: "Software engineer focused on automation",
    biography: "I have five years of experience building reliable systems."
  };
  assert.ok(getPortfolioProfileQualityIssues(draft, "I build reliable systems and automation.", []).includes("profile_unsupported_quantified_claim"));
});


test("matches equivalent numeric and written-out quantities in source facts", () => {
  const draft = {
    headline: "Software engineer focused on backend systems",
    biography: "I have 5 years of experience building backend systems and developer tooling."
  };
  assert.deepEqual(getPortfolioProfileQualityIssues(draft, "I have five years of experience building backend systems.", []), []);
});


test("accepts supported quantities with plus signs and comma formatting", () => {
  const draft = { headline: "Software engineer", biography: "I have 3 years of experience and have supported 1000 users." };
  assert.deepEqual(getPortfolioProfileQualityIssues(draft, "I have 3+ years of experience supporting 1,000 users.", []), []);
});

test("does not treat leading teams as a seniority credential", () => {
  const draft = { headline: "Software engineer", biography: "I lead teams building accessible tools and reliable applications." };
  assert.deepEqual(getPortfolioProfileQualityIssues(draft, "I guide teams building accessible tools and reliable applications.", []), []);
});

test("still rejects unsupported title-shaped seniority claims", () => {
  const draft = { headline: "Lead software engineer", biography: "I build reliable systems." };
  assert.ok(getPortfolioProfileQualityIssues(draft, "I build reliable systems.", []).includes("profile_unsupported_credentials_or_seniority"));
});


test("rejects unsupported quantified claims in the headline", () => {
  const draft = { headline: "Backend developer with 20 years of experience", biography: "I build backend tools." };
  assert.ok(getPortfolioProfileQualityIssues(draft, "I build backend tools.", []).includes("profile_unsupported_quantified_claim"));
});

test("does not confuse decimal quantities with larger integer claims", () => {
  const draft = { headline: "Software engineer", biography: "I have 5 years of experience." };
  assert.ok(getPortfolioProfileQualityIssues(draft, "I have 0.5 years of experience.", []).includes("profile_unsupported_quantified_claim"));
});
