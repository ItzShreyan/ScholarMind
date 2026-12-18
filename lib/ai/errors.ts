/**
 * Typed AI failures.
 *
 * Every route returns a *meaningful* HTTP status for an AI failure instead of
 * a blanket 400. A 503 provider outage and a 400 "you sent no message" are not
 * the same thing to the student or to anything watching status codes.
 */

export class AIServiceError extends Error {
  code: string;
  httpStatus: number;
  /** Server-only detail — never sent to the browser. */
  detail: string;

  constructor(options: { code: string; message: string; httpStatus: number; detail?: string }) {
    super(options.message);
    this.name = "AIServiceError";
    this.code = options.code;
    this.httpStatus = options.httpStatus;
    this.detail = options.detail ?? options.message;
  }
}

export function isAIServiceError(error: unknown): error is AIServiceError {
  return error instanceof AIServiceError;
}
