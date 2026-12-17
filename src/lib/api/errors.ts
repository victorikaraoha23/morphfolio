import { NextResponse } from "next/server";

type ApiErrorOptions = {
  operation: string;
  requestId?: string;
  fallbackMessage?: string;
};

type ErrorMetadata = {
  name: string;
  code?: string;
  constraint?: string;
  table?: string;
};

export class MorphFolioApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly userMessage: string;
  readonly retryable: boolean;

  constructor(input: {
    code: string;
    message: string;
    userMessage: string;
    status?: number;
    retryable?: boolean;
  }) {
    super(input.message);
    this.name = "MorphFolioApiError";
    this.code = input.code;
    this.userMessage = input.userMessage;
    this.status = input.status ?? 400;
    this.retryable = input.retryable ?? false;
  }
}

function readStringProperty(value: unknown, key: string): string | undefined {
  if (typeof value !== "object" || value === null || !(key in value)) return undefined;
  const candidate = (value as Record<string, unknown>)[key];
  return typeof candidate === "string" && candidate.length > 0 ? candidate.slice(0, 120) : undefined;
}

function errorMetadata(error: unknown): ErrorMetadata {
  const name = error instanceof Error ? error.name : "UnknownError";
  const code = readStringProperty(error, "code");
  const constraint = readStringProperty(error, "constraint");
  const table = readStringProperty(error, "table");
  return { name, ...(code ? { code } : {}), ...(constraint ? { constraint } : {}), ...(table ? { table } : {}) };
}

function classifyError(error: unknown): {
  status: number;
  code: string;
  message: string;
  retryable: boolean;
} {
  if (error instanceof MorphFolioApiError) {
    return {
      status: error.status,
      code: error.code,
      message: error.userMessage,
      retryable: error.retryable
    };
  }

  const message = error instanceof Error ? error.message : "";
  const code = readStringProperty(error, "code") ?? "";

  if (message === "installation_not_connected") {
    return { status: 409, code: "github_not_connected", message: "Connect your MorphFolio GitHub App before continuing.", retryable: false };
  }
  if (message === "installation_not_owned_or_active") {
    return { status: 403, code: "github_installation_unavailable", message: "The connected GitHub App installation is unavailable. Check its access in GitHub and try again.", retryable: false };
  }
  if (message === "publishing_permissions_insufficient") {
    return { status: 403, code: "github_permissions_required", message: "Update the existing MorphFolio GitHub App installation to approve Metadata read and Contents write permissions.", retryable: false };
  }
  if (message.startsWith("github_api_") || message.includes("GitHub API request failed")) {
    return { status: 502, code: "github_service_unavailable", message: "GitHub could not complete the request. Check your App installation and try again.", retryable: true };
  }
  if (message.includes("GITHUB_APP_") || message.includes("PRIVATE KEY")) {
    return { status: 503, code: "integration_configuration_error", message: "A required GitHub integration setting is unavailable. Contact support with the diagnostic reference.", retryable: false };
  }
  if (message.includes("DATABASE_URL") || /^(08|40|53|57P)/.test(code)) {
    return { status: 503, code: "database_unavailable", message: "MorphFolio could not reach the database. Please retry in a moment.", retryable: true };
  }
  if (/^(23|42|P)/.test(code)) {
    return { status: 500, code: "database_operation_failed", message: "MorphFolio could not save this change. Your existing data was not intentionally overwritten. Contact support with the diagnostic reference if it persists.", retryable: false };
  }
  if (error instanceof SyntaxError) {
    return { status: 400, code: "invalid_request", message: "The request could not be read. Refresh the page and try again.", retryable: false };
  }
  return {
    status: 500,
    code: "internal_error",
    message: "MorphFolio could not complete this request. Please try again. If the problem continues, share the diagnostic reference with support.",
    retryable: true
  };
}

export function apiErrorResponse(
  error: unknown,
  options: ApiErrorOptions
): NextResponse {
  const requestId = options.requestId ?? crypto.randomUUID();
  const failure = classifyError(error);
  const metadata = errorMetadata(error);

  console.error("[api-error]", {
    requestId,
    operation: options.operation.slice(0, 100),
    status: failure.status,
    code: failure.code,
    errorName: metadata.name,
    errorCode: metadata.code,
    constraint: metadata.constraint,
    table: metadata.table
  });

  return NextResponse.json({
    error: failure.message,
    code: failure.code,
    diagnosticId: requestId,
    requestId,
    retryable: failure.retryable
  }, {
    status: failure.status,
    headers: {
      "Cache-Control": "private, no-store",
      "X-Request-Id": requestId
    }
  });
}

export function apiValidationError(message: string, code = "invalid_request"): NextResponse {
  return NextResponse.json({
    error: message,
    code,
    retryable: false
  }, { status: 400, headers: { "Cache-Control": "private, no-store" } });
}
