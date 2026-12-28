export function parseCssOutput(value) {
  if (typeof value !== "string") throw new TypeError("AI stylesheet output must be text.");
  let css = value.trim();
  if (!css) throw new Error("AI stylesheet output was empty.");

  const fenced = css.match(/^```(?:css)?[ \\t]*\\r?\\n([\\s\\S]*?)\\r?\\n```$/i);
  if (fenced) css = fenced[1].trim();
  else if (css.startsWith("```") || css.endsWith("```")) {
    throw new Error("AI stylesheet output used an incomplete Markdown fence.");
  }

  if (!css) throw new Error("AI stylesheet output was empty after removing its Markdown fence.");
  return css;
}
