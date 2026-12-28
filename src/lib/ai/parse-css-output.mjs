export function parseCssOutput(value) {
  if (typeof value !== "string") throw new TypeError("AI stylesheet output must be text.");
  let css = value.trim();
  if (!css) throw new Error("AI stylesheet output was empty.");

  // Models sometimes emit the opening Markdown fence but omit the closing
  // fence even when the CSS itself is complete. Strip either fence
  // independently; PostCSS remains the authority on whether the result is CSS.
  css = css.replace(/^\`\`\`(?:css)?[ \t]*\r?\n/i, "");
  css = css.replace(/\r?\n?\`\`\`\s*$/i, "").trim();
  if (css.startsWith("```") || css.endsWith("```")) {
    throw new Error("AI stylesheet output contains an unsupported Markdown fence.");
  }

  if (!css) throw new Error("AI stylesheet output was empty after removing its Markdown fence.");
  return css;
}
