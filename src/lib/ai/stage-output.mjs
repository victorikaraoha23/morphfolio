import postcss from "postcss";
import { parseJsonObjectResponse } from "./parse-json-output.mjs";
import { parseCssOutput } from "./parse-css-output.mjs";

function invalidOutput(message, reason, outputChars, finishReason, cause, extra = {}) {
  const error = new Error(message, cause ? { cause } : undefined);
  error.name = "AIInvalidStructuredOutputError";
  Object.assign(error, { diagnostic: { reason, outputChars, finishReason, ...extra } });
  return error;
}

function assertCompleteFinishReason(text, finishReason, label) {
  if (finishReason === "length" || finishReason === "content-filter") {
    throw invalidOutput(
      `The AI ${label} was ${finishReason === "length" ? "truncated" : "filtered"} before completion.`,
      finishReason === "length" ? "output_truncated" : "content_filtered",
      text.length,
      finishReason
    );
  }
}

/** Parse and validate one complete JSON object returned by a structured AI stage. */
export function parseStructuredStageOutput({ text, schema, normalizeOutput, finishReason = "unknown" }) {
  assertCompleteFinishReason(text, finishReason, "response");
  let output;
  try {
    output = parseJsonObjectResponse(text);
  } catch (cause) {
    throw invalidOutput("The AI response was not valid complete JSON.", "invalid_json", text.length, finishReason, cause);
  }
  try {
    return schema.parse(normalizeOutput ? normalizeOutput(output) : output);
  } catch (cause) {
    throw invalidOutput("The AI response did not match the website-generation contract.", "schema_validation_failed", text.length, finishReason, cause);
  }
}

/** Parse CSS, validate its syntax and enforce the stage's persisted CSS schema. */
export function parseStylesheetStageOutput({ text, schema, finishReason = "unknown" }) {
  assertCompleteFinishReason(text, finishReason, "stylesheet");
  try {
    const css = parseCssOutput(text);
    postcss.parse(css, { from: undefined });
    return schema.parse({ css }).css;
  } catch (cause) {
    const causeRecord = cause && typeof cause === "object" ? cause : null;
    throw invalidOutput(
      "The AI stylesheet was not valid complete CSS.",
      causeRecord?.name === "CssSyntaxError" ? "invalid_css_syntax" : "css_validation_failed",
      text.length,
      finishReason,
      cause,
      {
        line: Number.isInteger(causeRecord?.line) ? causeRecord.line : null,
        column: Number.isInteger(causeRecord?.column) ? causeRecord.column : null
      }
    );
  }
}

/** Normalize the provider's optional JSON wrapper and validate a raw HTML page fragment. */
export function parseHtmlPageStageOutput({ text, finishReason = "unknown" }) {
  assertCompleteFinishReason(text, finishReason, "HTML page");
  let responseText = text.trim();
  try {
    if (responseText.startsWith("{")) {
      const wrapped = parseJsonObjectResponse(responseText);
      const candidate = [wrapped.markup, wrapped.html, wrapped.content, wrapped.body]
        .find((value) => typeof value === "string" && /<[a-z][\s\S]*>/i.test(value));
      if (typeof candidate === "string") responseText = candidate;
    }
  } catch {
    // Raw HTML remains authoritative; the JSON wrapper is optional.
  }
  const markup = responseText
    .replace(/^```(?:html)?\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();
  if (markup.length < 100 || !/<[a-z][\s\S]*>/i.test(markup)) {
    throw invalidOutput("The AI did not return a usable HTML page.", "html_markup_missing", text.length, finishReason);
  }
  return markup;
}
