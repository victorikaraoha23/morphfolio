/**
 * Parse a model's JSON response without trusting its surrounding prose.
 * Providers sometimes wrap an otherwise valid object in Markdown or a short
 * preamble. We accept one complete JSON object, never partial/truncated data.
 */
export function parseJsonObjectResponse(value) {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new SyntaxError("AI response did not contain text.");
  }

  const text = value.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();
  const candidates = [text];
  const start = text.indexOf("{");
  if (start > 0) {
    const end = findJsonObjectEnd(text, start);
    if (end !== -1) candidates.push(text.slice(start, end + 1));
  }

  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed;
    } catch {
      // Try the next bounded candidate; never repair or execute model output.
    }
  }

  throw new SyntaxError("AI response was not one complete JSON object.");
}

function findJsonObjectEnd(text, start) {
  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let index = start; index < text.length; index += 1) {
    const character = text[index];
    if (inString) {
      if (escaped) escaped = false;
      else if (character === "\\") escaped = true;
      else if (character === '"') inString = false;
      continue;
    }
    if (character === '"') inString = true;
    else if (character === "{") depth += 1;
    else if (character === "}") {
      depth -= 1;
      if (depth === 0) return index;
    }
  }

  return -1;
}
