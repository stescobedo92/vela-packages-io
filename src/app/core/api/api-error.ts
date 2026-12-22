import { HttpErrorResponse } from '@angular/common/http';

/** A failed registry request, reduced to what the interface needs to explain it. */
export class ApiError extends Error {
  constructor(
    /** HTTP status; 0 when the server could not be reached. */
    readonly status: number,
    /** Stable machine-readable code from the problem document. */
    readonly code: string,
    readonly detail: string | null = null,
    readonly fields: Readonly<Record<string, string>> = {},
    readonly retryAfterSeconds: number | null = null,
  ) {
    super(detail ?? code);
    this.name = 'ApiError';
  }

  static from(error: unknown): ApiError {
    if (error instanceof ApiError) return error;
    if (!(error instanceof HttpErrorResponse)) {
      return new ApiError(0, 'unexpected', error instanceof Error ? error.message : null);
    }

    const problem = readProblem(error.error);
    return new ApiError(
      error.status,
      text(problem['code']) ?? defaultCode(error.status),
      text(problem['detail']) ?? text(problem['title']),
      readFields(problem['errors']),
      readRetryAfter(error.headers?.get('Retry-After') ?? null),
    );
  }
}

function defaultCode(status: number): string {
  switch (status) {
    case 0:
      return 'offline';
    case 401:
      return 'unauthenticated';
    case 403:
      return 'forbidden';
    case 404:
      return 'not_found';
    case 409:
      return 'conflict';
    case 413:
      return 'too_large';
    case 429:
      return 'rate_limited';
    default:
      return status >= 500 ? 'server_error' : 'invalid_request';
  }
}

function readProblem(body: unknown): Record<string, unknown> {
  // Responses requested with another response type, and errors of a proxy, arrive as text.
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      return {};
    }
  }
  return typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : {};
}

function readFields(value: unknown): Record<string, string> {
  const fields: Record<string, string> = {};
  if (typeof value !== 'object' || value === null) return fields;
  for (const [key, messages] of Object.entries(value)) {
    const message = Array.isArray(messages) ? messages.find((m) => typeof m === 'string') : messages;
    if (typeof message === 'string' && key) {
      fields[key.charAt(0).toLowerCase() + key.slice(1)] = message;
    }
  }
  return fields;
}

function readRetryAfter(value: string | null): number | null {
  if (!value) return null;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return Math.max(1, Math.ceil(seconds));
  const date = Date.parse(value);
  return Number.isNaN(date) ? null : Math.max(1, Math.ceil((date - Date.now()) / 1000));
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value : null;
}
