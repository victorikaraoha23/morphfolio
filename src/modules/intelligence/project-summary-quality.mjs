const STOP_WORDS = new Set(["the", "and", "for", "with", "that", "this", "from", "into", "using", "uses", "use", "its", "are", "was", "were", "has", "have", "had", "a", "an", "to", "of", "in", "on", "by", "is", "as"]);

function words(value) {
  return String(value ?? "").toLowerCase().match(/[a-z0-9][a-z0-9+#._-]*/g) ?? [];
}

function ngrams(tokens, size) {
  const result = new Set();
  for (let index = 0; index <= tokens.length - size; index += 1) {
    const gram = tokens.slice(index, index + size);
    if (gram.filter((token) => !STOP_WORDS.has(token)).length >= size - 2) result.add(gram.join(" "));
  }
  return result;
}

/**
 * Detect substantial verbatim reuse of README prose. This is a guard against
 * copy-through, not a semantic plagiarism detector; evidence IDs remain the
 * authority for factual support.
 */
export function getProjectSummaryQualityIssues(summary, evidence = []) {
  const issues = [];
  const text = typeof summary === "string" ? summary.trim() : "";
  if (!text) return ["summary_empty"];
  if (text.length > 360) issues.push("summary_too_long");
  const sentenceText = text.replace(/\b(?:e\.g|i\.e|etc|vs|mr|mrs|dr)\./gi, (abbreviation) => abbreviation.slice(0, -1));
  const sentences = sentenceText.split(/[.!?]+(?:\s|$)/).map((part) => part.trim()).filter(Boolean);
  if (sentences.length > 2) issues.push("summary_too_many_sentences");

  const summaryTokens = words(text);
  const summaryGrams = ngrams(summaryTokens, 8);
  if (summaryGrams.size >= 2) {
    const readmeText = evidence
      .filter((item) => item?.source === "readme" && typeof item.excerpt === "string")
      .map((item) => item.excerpt)
      .join(" ");
    const readmeGrams = ngrams(words(readmeText), 8);
    const overlap = [...summaryGrams].filter((gram) => readmeGrams.has(gram)).length;
    if (overlap / summaryGrams.size >= 0.3) issues.push("summary_copies_readme");
  }
  return issues;
}

export function assertProjectSummaryQuality(summary, evidence = []) {
  const issues = getProjectSummaryQualityIssues(summary, evidence);
  if (issues.length) {
    const error = new Error("The generated project summary did not meet MorphFolio's concise, original-writing standard.");
    error.name = "AI_InvalidStructuredOutputError";
    error.qualityIssues = issues;
    throw error;
  }
}
