const UNSUPPORTED_CREDENTIAL_PATTERNS = [
  /\b(?:senior|staff|principal|lead)\s+(?:(?:software|frontend|back[- ]end|full[- ]stack|platform|data|security|engineering|product|ux|ui)\s+)?(?:engineer|developer|designer|architect|researcher|scientist)\b/i,
  /\b(?:head|director)\s+of\s+(?:engineering|product|design|data|security|technology)\b/i,
  /\b(?:founder|co-founder|chief executive officer|chief technology officer|CEO|CTO|PhD|doctorate|certified|licensed|award[- ]winning)\b/i,
  /\b(?:bachelor(?:'s)?|master(?:'s)?|graduate degree|professional certification)\b/i
];

const GENERIC_COPY_PATTERNS = [
  /passionate\s+(?:developer|engineer|professional|designer)/i,
  /results[- ]driven/i,
  /highly motivated/i,
  /dynamic professional/i,
  /cutting[- ]edge solutions/i,
  /driven by a passion/i,
  /leverage(?:s|d|ing)? technology/i
];

function tokens(value) {
  return String(value ?? "").toLowerCase().match(/[a-z0-9][a-z0-9+#.-]*/g) ?? [];
}

function ngrams(values, size) {
  const result = new Set();
  for (let index = 0; index <= values.length - size; index += 1) {
    result.add(values.slice(index, index + size).join(" "));
  }
  return result;
}

/** Deterministic checks for common portfolio-bio failures; source facts remain authoritative. */
export function getPortfolioProfileQualityIssues(draft, sourceText, projects = []) {
  const issues = [];
  const headline = typeof draft?.headline === "string" ? draft.headline.trim() : "";
  const biography = typeof draft?.biography === "string" ? draft.biography.trim() : "";
  if (!headline) issues.push("profile_headline_empty");
  if (!biography) issues.push("profile_biography_empty");
  if (GENERIC_COPY_PATTERNS.some((pattern) => pattern.test(headline) || pattern.test(biography))) {
    issues.push("profile_generic_boilerplate");
  }

  const numberWords = { one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9", ten: "10", eleven: "11", twelve: "12" };
  const quantityPattern = /\b(\d[\d,]*(?:\.\d+)?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)(\+)?\s*(years?|months?|users?|customers?|clients?|downloads?|projects?|teams?|companies|deployments?)\b/gi;
  const extractQuantities = (value) => [...String(value ?? "").matchAll(quantityPattern)].map((match) => ({
    amount: numberWords[match[1].toLowerCase()] ?? match[1].replace(/,/g, ""),
    unit: match[3].toLowerCase().replace(/s$/, ""),
    minimumOnly: Boolean(match[2])
  }));
  const sourceQuantities = extractQuantities(sourceText);
  const quantifiedClaims = extractQuantities(`${headline} ${biography}`);
  if (quantifiedClaims.some((claim) => !sourceQuantities.some((fact) =>
    fact.unit === claim.unit && (fact.amount === claim.amount || (fact.minimumOnly && Number(claim.amount) <= Number(fact.amount)))
  ))) {
    issues.push("profile_unsupported_quantified_claim");
  }
  const source = String(sourceText ?? "").toLowerCase();
  if (UNSUPPORTED_CREDENTIAL_PATTERNS.some((pattern) => {
    const claim = pattern.exec(headline)?.[0] ?? pattern.exec(biography)?.[0];
    return Boolean(claim && !source.includes(claim.toLowerCase()));
  })) {
    issues.push("profile_unsupported_credentials_or_seniority");
  }

  const projectText = projects.map((project) => [project.title, project.summary, project.description].filter(Boolean).join(" ")).join(" ");
  const bioGrams = ngrams(tokens(biography), 6);
  const projectGrams = ngrams(tokens(projectText), 6);
  const copiedGrams = [...bioGrams].filter((gram) => projectGrams.has(gram)).length;
  if (bioGrams.size >= 3 && copiedGrams >= 2 && copiedGrams / bioGrams.size >= 0.4) {
    issues.push("profile_copies_project_descriptions");
  }
  return [...new Set(issues)];
}

export function assertPortfolioProfileQuality(draft, sourceText, projects = []) {
  const qualityIssues = getPortfolioProfileQualityIssues(draft, sourceText, projects);
  if (qualityIssues.length) {
    const error = new Error("The generated profile draft did not meet MorphFolio's specificity and evidence standard.");
    error.name = "AIProfileDraftQualityError";
    error.qualityIssues = qualityIssues;
    throw error;
  }
}
