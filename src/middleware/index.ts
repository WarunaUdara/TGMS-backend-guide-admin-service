/**
 * Barrel export for middleware
 */

export {
  AppError,
  BadRequestError,
  UnauthorizedError,
  ForbiddenError,
  NotFoundError,
  ConflictError,
  UnprocessableEntityError,
  TooManyRequestsError,
  InternalServerError,
  ServiceUnavailableError,
} from './errors.js';

export { errorHandler, notFoundHandler, asyncHandler } from './errorHandler.js';

export {
  authenticate,
  optionalAuth,
  requireRole,
  requireGuide,
  requireAdmin,
  requireGuideOrAdmin,
  requireOwnership,
} from './auth.js';

export { validate, validateBody, validateQuery, validateParams } from './validation.js';

export { requestLogger } from './requestLogger.js';

export {
  rateLimit,
  standardLimiter,
  strictLimiter,
  authLimiter,
  searchLimiter,
  uploadLimiter,
  adminLimiter,
  burstLimiter,
  createRateLimiter,
  ipOnlyLimiter,
  userOnlyLimiter,
  getRateLimitStoreSize,
  clearRateLimitStore,
} from './rateLimit.js';
