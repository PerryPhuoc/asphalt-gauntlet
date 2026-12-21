export type AdminErrorCode = "VALIDATION" | "NOT_FOUND" | "CONFLICT" | "DEPENDENCY" | "INVARIANT";

export class AdminDomainError extends Error {
  readonly code: AdminErrorCode;

  constructor(code: AdminErrorCode, message: string) {
    super(message);
    this.name = "AdminDomainError";
    this.code = code;
  }
}

export function isAdminDomainError(error: unknown): error is AdminDomainError {
  return error instanceof AdminDomainError;
}
