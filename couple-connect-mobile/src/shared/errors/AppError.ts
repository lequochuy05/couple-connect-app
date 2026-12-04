export type AppErrorCode =
  | 'VALIDATION_ERROR'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'SHARING_DISABLED'
  | 'PERMISSION_REVOKED'
  | 'COUPLE_INACTIVE'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'NETWORK_ERROR'
  | 'NATIVE_UNAVAILABLE'
  | 'UNKNOWN_ERROR';

export class AppError extends Error {
  readonly code: AppErrorCode;
  readonly statusCode?: number;
  readonly fieldErrors?: Record<string, string>;

  constructor(
    code: AppErrorCode,
    message: string,
    options?: {
      statusCode?: number;
      fieldErrors?: Record<string, string>;
      cause?: unknown;
    },
  ) {
    super(message, { cause: options?.cause });
    this.name = 'AppError';
    this.code = code;
    this.statusCode = options?.statusCode;
    this.fieldErrors = options?.fieldErrors;
  }
}

export class DomainError extends AppError {
  constructor(code: AppErrorCode, message: string) {
    super(code, message);
    this.name = 'DomainError';
  }
}

export function toUserMessage(error: unknown): string {
  if (error instanceof AppError) {
    if (error.fieldErrors) {
      const firstField = Object.values(error.fieldErrors)[0];
      if (firstField) return firstField;
    }
    return error.message;
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return 'Đã xảy ra lỗi không xác định. Vui lòng thử lại.';
}
