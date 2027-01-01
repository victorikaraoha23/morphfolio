export type StageOutputSchema<T> = {
  parse(value: unknown): T;
};

export function parseStructuredStageOutput<T>(input: {
  text: string;
  schema: StageOutputSchema<T>;
  normalizeOutput?: (output: Record<string, unknown>) => Record<string, unknown>;
  finishReason?: string;
}): T;

export function parseStylesheetStageOutput(input: {
  text: string;
  schema: StageOutputSchema<{ css: string }>;
  finishReason?: string;
}): string;

export function parseHtmlPageStageOutput(input: {
  text: string;
  finishReason?: string;
}): string;
