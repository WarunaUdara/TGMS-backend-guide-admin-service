/**
 * Custom error classes for consistent error handling
 * Matches Auth Service error response format
 */

export class AppError extends Error {
  public readonly status: number;
  public readonly error: string;
  public readonly validationErrors?: Record<string, string>;

  constructor(
    message: string,
    status: number = 500,
    errorName: string = 'Internal Server Error',
    validationErrors?: Record<string, string>
  ) {
    super(message);
    this.name = errorName;
    this.status = status;
    this.error = errorName;
    this.validationErrors = validationErrors;
    Error.captureStackTrace(this, this.constructor);
  }
}

export class BadRequestError extends AppError {
  constructor(message: string, validationErrors?: Record<string, string>) {
    super(message, 400, 'Bad Request', validationErrors);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message: string = 'Authentication is required') {
    super(message, 401, 'Unauthorized');
  }
}

export class ForbiddenError extends AppError {
  constructor(message: string = 'Access denied') {
    super(message, 403, 'Forbidden');
  }
}

export class NotFoundError extends AppError {
  constructor(message: string = 'Resource not found') {
    super(message, 404, 'Not Found');
  }
}

export class ConflictError extends AppError {
  constructor(message: string = 'Resource already exists') {
    super(message, 409, 'Conflict');
  }
}

export class UnprocessableEntityError extends AppError {
  constructor(message: string, validationErrors?: Record<string, string>) {
    super(message, 422, 'Unprocessable Entity', validationErrors);
  }
}

export class TooManyRequestsError extends AppError {
  constructor(message: string = 'Too many requests') {
    super(message, 429, 'Too Many Requests');
  }
}

export class InternalServerError extends AppError {
  constructor(message: string = 'An unexpected error occurred') {
    super(message, 500, 'Internal Server Error');
  }
}

export class ServiceUnavailableError extends AppError {
  constructor(message: string = 'Service temporarily unavailable') {
    super(message, 503, 'Service Unavailable');
  }
}
