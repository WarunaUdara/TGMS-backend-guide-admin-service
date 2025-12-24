/**
 * Authentication Middleware
 * Validates JWT tokens issued by TGMS Auth Service
 */

import type { Response, NextFunction } from 'express';
import {
  extractTokenFromHeader,
  validateToken,
  jwtPayloadToUser,
  hasAnyRole,
} from '../lib/jwt.js';
import { UnauthorizedError, ForbiddenError } from './errors.js';
import { logger } from '../lib/logger.js';
import type { AuthenticatedRequest, UserRole } from '../types/index.js';

/**
 * Authentication middleware - validates JWT and attaches user to request
 * Use this for routes that require authentication
 */
export function authenticate(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): void {
  try {
    const authHeader = req.headers.authorization;
    const token = extractTokenFromHeader(authHeader);

    if (!token) {
      throw new UnauthorizedError('No authentication token provided');
    }

    const payload = validateToken(token);
    req.user = jwtPayloadToUser(payload);

    logger.debug('User authenticated', {
      userId: req.user.id,
      email: req.user.email,
      roles: req.user.roles,
    });

    next();
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      next(error);
    } else if (error instanceof Error) {
      next(new UnauthorizedError(error.message));
    } else {
      next(new UnauthorizedError('Authentication failed'));
    }
  }
}

/**
 * Optional authentication - attaches user if token present, but doesn't fail
 * Use this for routes that have different behavior for authenticated users
 */
export function optionalAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): void {
  try {
    const authHeader = req.headers.authorization;
    const token = extractTokenFromHeader(authHeader);

    if (token) {
      const payload = validateToken(token);
      req.user = jwtPayloadToUser(payload);
    }

    next();
  } catch {
    // Token invalid, but we don't fail - just continue without user
    next();
  }
}

/**
 * Role-based authorization middleware
 * Must be used after authenticate middleware
 */
export function requireRole(...allowedRoles: UserRole[]) {
  return (
    req: AuthenticatedRequest,
    _res: Response,
    next: NextFunction
  ): void => {
    if (!req.user) {
      next(new UnauthorizedError('Authentication required'));
      return;
    }

    if (!hasAnyRole(req.user, allowedRoles)) {
      logger.warn('Access denied - insufficient role', {
        userId: req.user.id,
        userRoles: req.user.roles,
        requiredRoles: allowedRoles,
        path: req.originalUrl,
      });
      next(new ForbiddenError('Insufficient permissions'));
      return;
    }

    next();
  };
}

/**
 * Middleware to require GUIDE role
 */
export function requireGuide(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  return requireRole('GUIDE' as UserRole)(req, res, next);
}

/**
 * Middleware to require ADMIN role
 */
export function requireAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  return requireRole('ADMIN' as UserRole)(req, res, next);
}

/**
 * Middleware to require GUIDE or ADMIN role
 */
export function requireGuideOrAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  return requireRole('GUIDE' as UserRole, 'ADMIN' as UserRole)(req, res, next);
}

/**
 * Resource ownership check - ensures user owns the resource
 * @param getResourceOwnerId Function to extract owner ID from request
 */
export function requireOwnership(
  getResourceOwnerId: (req: AuthenticatedRequest) => string | Promise<string>
) {
  return async (
    req: AuthenticatedRequest,
    _res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.user) {
        next(new UnauthorizedError('Authentication required'));
        return;
      }

      // Admins can access any resource
      if (req.user.roles.includes('ADMIN' as UserRole)) {
        next();
        return;
      }

      const ownerId = await getResourceOwnerId(req);

      if (ownerId !== req.user.id) {
        logger.warn('Access denied - not resource owner', {
          userId: req.user.id,
          resourceOwnerId: ownerId,
          path: req.originalUrl,
        });
        next(new ForbiddenError('You do not have access to this resource'));
        return;
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}
