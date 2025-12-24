/**
 * Error Handler Middleware
 * Formats all errors to match Auth Service response format
 */

import type { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { Prisma } from '@prisma/client';
import { AppError } from './errors.js';
import { logger } from '../lib/logger.js';
import type { ErrorResponse } from '../types/index.js';

/**
 * Converts Zod validation errors to a record format
 */
function formatZodErrors(error: ZodError): Record<string, string> {
  const errors: Record<string, string> = {};
  
  for (const issue of error.issues) {
    const path = issue.path.join('.');
    errors[path] = issue.message;
  }
  
  return errors;
}

/**
 * Handles Prisma-specific errors
 */
function handlePrismaError(error: Prisma.PrismaClientKnownRequestError): AppError {
  switch (error.code) {
    case 'P2002': {
      // Unique constraint violation
      const target = (error.meta?.target as string[])?.join(', ') || 'field';
      return new AppError(`Duplicate value for ${target}`, 409, 'Conflict');
    }
    case 'P2025':
      // Record not found
      return new AppError('Resource not found', 404, 'Not Found');
    case 'P2003':
      // Foreign key constraint violation
      return new AppError('Related resource not found', 400, 'Bad Request');
    case 'P2014':
      // Required relation violation
      return new AppError('Required relation not found', 400, 'Bad Request');
    default:
      logger.error('Unhandled Prisma error', error as Error, { code: error.code });
      return new AppError('Database error', 500, 'Internal Server Error');
  }
}

/**
 * Global error handler middleware
 */
export function errorHandler(
  err: Error,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  let status = 500;
  let errorName = 'Internal Server Error';
  let message = 'An unexpected error occurred';
  let validationErrors: Record<string, string> | undefined;

  // Handle known error types
  if (err instanceof AppError) {
    status = err.status;
    errorName = err.error;
    message = err.message;
    validationErrors = err.validationErrors;
  } else if (err instanceof ZodError) {
    status = 400;
    errorName = 'Bad Request';
    message = 'Validation failed';
    validationErrors = formatZodErrors(err);
  } else if (err instanceof Prisma.PrismaClientKnownRequestError) {
    const prismaError = handlePrismaError(err);
    status = prismaError.status;
    errorName = prismaError.error;
    message = prismaError.message;
  } else if (err instanceof Prisma.PrismaClientValidationError) {
    status = 400;
    errorName = 'Bad Request';
    message = 'Invalid data provided';
  } else if (err instanceof SyntaxError && 'body' in err) {
    status = 400;
    errorName = 'Bad Request';
    message = 'Invalid JSON in request body';
  }

  // Log error (don't log client errors in production)
  if (status >= 500) {
    logger.error(message, err, {
      path: req.originalUrl,
      method: req.method,
      status,
    });
  } else if (process.env.NODE_ENV === 'development') {
    logger.debug('Client error', {
      path: req.originalUrl,
      method: req.method,
      status,
      message,
    });
  }

  const response: ErrorResponse = {
    status,
    error: errorName,
    message,
    path: req.originalUrl,
    timestamp: new Date().toISOString(),
  };

  if (validationErrors) {
    response.validationErrors = validationErrors;
  }

  res.status(status).json(response);
}

/**
 * 404 Not Found handler for unmatched routes
 */
export function notFoundHandler(req: Request, res: Response): void {
  const response: ErrorResponse = {
    status: 404,
    error: 'Not Found',
    message: `Route ${req.method} ${req.originalUrl} not found`,
    path: req.originalUrl,
    timestamp: new Date().toISOString(),
  };

  res.status(404).json(response);
}

/**
 * Async handler wrapper to catch errors in async route handlers
 */
export function asyncHandler<T>(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<T>
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}
