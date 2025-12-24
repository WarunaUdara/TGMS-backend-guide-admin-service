/**
 * Request Validation Middleware
 * Uses Zod schemas for type-safe validation
 */

import type { Request, Response, NextFunction } from 'express';
import { ZodSchema, ZodError } from 'zod';
import { BadRequestError } from './errors.js';

interface ValidationSchemas {
  body?: ZodSchema;
  query?: ZodSchema;
  params?: ZodSchema;
}

/**
 * Validation middleware factory
 * Validates request body, query params, and/or URL params against Zod schemas
 */
export function validate(schemas: ValidationSchemas) {
  return async (
    req: Request,
    _res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const errors: Record<string, string> = {};

      // Validate body
      if (schemas.body) {
        try {
          req.body = schemas.body.parse(req.body);
        } catch (error) {
          if (error instanceof ZodError) {
            error.issues.forEach((issue) => {
              const path = `body.${issue.path.join('.')}`;
              errors[path] = issue.message;
            });
          }
        }
      }

      // Validate query
      if (schemas.query) {
        try {
          req.query = schemas.query.parse(req.query);
        } catch (error) {
          if (error instanceof ZodError) {
            error.issues.forEach((issue) => {
              const path = `query.${issue.path.join('.')}`;
              errors[path] = issue.message;
            });
          }
        }
      }

      // Validate params
      if (schemas.params) {
        try {
          req.params = schemas.params.parse(req.params);
        } catch (error) {
          if (error instanceof ZodError) {
            error.issues.forEach((issue) => {
              const path = `params.${issue.path.join('.')}`;
              errors[path] = issue.message;
            });
          }
        }
      }

      if (Object.keys(errors).length > 0) {
        throw new BadRequestError('Validation failed', errors);
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}

/**
 * Validate only request body
 */
export function validateBody(schema: ZodSchema) {
  return validate({ body: schema });
}

/**
 * Validate only query parameters
 */
export function validateQuery(schema: ZodSchema) {
  return validate({ query: schema });
}

/**
 * Validate only URL parameters
 */
export function validateParams(schema: ZodSchema) {
  return validate({ params: schema });
}
