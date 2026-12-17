export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly requestId?: string;
  readonly retryable: boolean;

  constructor(input: {
    message: string;
    status: number;
    code: string;
    requestId?: string;
    retryable?: boolean;
  }) {
    super(input.message);
    this.name = "ApiClientError";
    this.status = input.status;
    this.code = input.code;
    this.requestId = input.requestId;
    this.retryable = input.retryable ?? false;
  }
}

type ApiErrorPayload = {
  error?: unknown;
  code?: unknown;
  requestId?: unknown;
  diagnosticId?: unknown;
  retryable?: unknown;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function errorFromPayload(payload: unknown, status: number, fallback: string): ApiClientError {
  const data: ApiErrorPayload = isRecord(payload) ? payload : {};
  const message = typeof data.error === "string" && data.error.trim()
    ? data.error.trim().slice(0, 500)
    : fallback;
  const code = typeof data.code === "string" ? data.code.slice(0, 100) : "request_failed";
  const requestId = typeof data.requestId === "string"
    ? data.requestId
    : typeof data.diagnosticId === "string" ? data.diagnosticId : undefined;
  return new ApiClientError({
    message: requestId ? `${message} (Reference: ${requestId})` : message,
    status,
    code,
    requestId,
    retryable: typeof data.retryable === "boolean"
      ? data.retryable
      : status === 408 || status === 425 || status === 429 || status >= 500
  });
}

export async function requestJson<T>(
  input: RequestInfo | URL,
  init: RequestInit = {},
  fallbackMessage = "MorphFolio could not complete this request."
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(input, init);
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new ApiClientError({
        message: "The request was cancelled. Try again when you are ready.",
        status: 0,
        code: "request_cancelled",
        retryable: true
      });
    }
    throw new ApiClientError({
      message: "MorphFolio could not reach the server. Check your connection and try again.",
      status: 0,
      code: "network_error",
      retryable: true
    });
  }

  if (response.status === 204) return undefined as T;

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    if (!response.ok) {
      const requestId = response.headers.get("x-request-id") ?? undefined;
      const message = response.status >= 500
        ? "MorphFolio is temporarily unavailable. Try again shortly."
        : fallbackMessage;
      throw new ApiClientError({
        message: requestId ? `${message} (Reference: ${requestId})` : message,
        status: response.status,
        code: "invalid_error_response",
        requestId,
        retryable: response.status === 408 || response.status === 425 || response.status === 429 || response.status >= 500
      });
    }
    throw new ApiClientError({
      message: "MorphFolio returned an unreadable response. Refresh the page and try again.",
      status: response.status,
      code: "invalid_response",
      requestId: response.headers.get("x-request-id") ?? undefined,
      retryable: false
    });
  }

  if (!response.ok) {
    const failure = errorFromPayload(payload, response.status, fallbackMessage);
    if (!failure.requestId && response.headers.get("x-request-id")) {
      throw new ApiClientError({
        message: `${failure.message} (Reference: ${response.headers.get("x-request-id")})`,
        status: failure.status,
        code: failure.code,
        requestId: response.headers.get("x-request-id") ?? undefined,
        retryable: failure.retryable
      });
    }
    throw failure;
  }

  return payload as T;
}
