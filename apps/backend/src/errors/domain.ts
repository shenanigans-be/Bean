/**
 * Base class for all domain errors.
 * Each domain owns its error types, which are returned (not thrown) by commands.
 * Route handlers switch on error.code to determine HTTP status codes.
 */
export abstract class DomainError extends Error {
  constructor(
    public readonly code: string,
    message: string
  ) {
    super(message);
    this.name = this.constructor.name;
  }
}

/**
 * Type guard to check if an error is a specific domain error type.
 */
export function isDomainError<T extends DomainError>(
  error: unknown,
  code: string
): error is T {
  return error instanceof DomainError && error.code === code;
}

/**
 * Type guards for common domain errors
 */
export function isNotFound(error: unknown): error is DomainError {
  return isDomainError(error, 'not_found') || 
         isDomainError(error, 'child_not_found') || 
         isDomainError(error, 'entry_not_found');
}

export function isAccessDenied(error: unknown): error is DomainError {
  return isDomainError(error, 'access_denied');
}
