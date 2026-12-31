export type ProjectSummaryQualityIssue = "summary_empty" | "summary_too_long" | "summary_too_many_sentences" | "summary_copies_readme";
export declare function getProjectSummaryQualityIssues(summary: string, evidence?: Array<{ source?: string; excerpt?: string }>): ProjectSummaryQualityIssue[];
export declare function assertProjectSummaryQuality(summary: string, evidence?: Array<{ source?: string; excerpt?: string }>): void;
