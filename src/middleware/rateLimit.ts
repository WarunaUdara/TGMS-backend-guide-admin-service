/**
 * Rate Limiting Middleware
 * Protects API endpoints from abuse and ensures fair usage
 * Implements sliding window rate limiting with in-memory store
 */

import type { Request, Response, NextFunction, RequestHandler } from 'express';
import { TooManyRequestsError } from './errors.js';
import { logger } from '../lib/logger.js';

interface RateLimitEntry {
  count: number;
  resetTime: number;
}

interface RateLimitConfig {
  windowMs: number; // Time window in milliseconds
  max: number; // Maximum requests per window
  message?: string; // Custom error message
  keyGenerator?: (req: Request) => string; // Custom key generator
  skip?: (req: Request) => boolean; // Skip rate limiting for certain requests
  headers?: boolean; // Include rate limit headers in response
}

// In-memory store for rate limit tracking
// For production with multiple instances, use Redis or Azure Cache
const rateLimitStore = new Map<string, RateLimitEntry>();

// Cleanup interval for expired entries (every 5 minutes)
const CLEANUP_INTERVAL = 5 * 60 * 1000;

// Start cleanup interval
setInterval(() => {
  const now = Date.now();
  let cleaned = 0;

  for (const [key, entry] of rateLimitStore.entries()) {
    if (entry.resetTime <= now) {
      rateLimitStore.delete(key);
      cleaned++;
    }
  }

  if (cleaned > 0) {
    logger.debug('Rate limit store cleanup', { entriesRemoved: cleaned });
  }
}, CLEANUP_INTERVAL);

/**
 * Default key generator - uses IP address and user ID if authenticated
 */
function defaultKeyGenerator(req: Request): string {
  // Get IP from various sources (Azure, proxies, direct)
  const ip =
    req.headers['x-forwarded-for']?.toString().split(',')[0]?.trim() ||
    req.headers['x-real-ip']?.toString() ||
    req.socket.remoteAddress ||
    'unknown';

  // If user is authenticated, include user ID for more granular limiting
  const userId = (req as { user?: { id: string } }).user?.id;

  return userId ? `${ip}:${userId}` : ip;
}

/**
 * Creates a rate limiter middleware with the specified configuration
 */
export function rateLimit(config: RateLimitConfig): RequestHandler {
  const {
    windowMs,
    max,
    message = 'Too many requests, please try again later',
    keyGenerator = defaultKeyGenerator,
    skip,
    headers = true,
  } = config;

  return (req: Request, res: Response, next: NextFunction): void => {
    // Check if rate limiting should be skipped
    if (skip && skip(req)) {
      next();
      return;
    }

    const key = keyGenerator(req);
    const now = Date.now();
    const resetTime = now + windowMs;

    // Get or create rate limit entry
    let entry = rateLimitStore.get(key);

    if (!entry || entry.resetTime <= now) {
      // Create new entry or reset expired entry
      entry = { count: 1, resetTime };
      rateLimitStore.set(key, entry);
    } else {
      // Increment count
      entry.count++;
    }

    // Calculate remaining requests and reset time
    const remaining = Math.max(0, max - entry.count);
    const resetSeconds = Math.ceil((entry.resetTime - now) / 1000);

    // Add rate limit headers if enabled
    if (headers) {
      res.setHeader('X-RateLimit-Limit', max);
      res.setHeader('X-RateLimit-Remaining', remaining);
      res.setHeader('X-RateLimit-Reset', Math.ceil(entry.resetTime / 1000));
      res.setHeader('Retry-After', resetSeconds);
    }

    // Check if rate limit exceeded
    if (entry.count > max) {
      logger.warn('Rate limit exceeded', {
        key,
        count: entry.count,
        max,
        path: req.path,
        method: req.method,
      });

      next(new TooManyRequestsError(message));
      return;
    }

    next();
  };
}

// ========================
// Pre-configured Rate Limiters
// ========================

/**
 * Standard API rate limiter
 * 100 requests per 15 minutes per IP/user
 */
export const standardLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100,
  message: 'Too many requests from this IP, please try again after 15 minutes',
});

/**
 * Strict rate limiter for sensitive operations
 * 10 requests per 15 minutes per IP/user
 */
export const strictLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10,
  message: 'Too many attempts, please try again after 15 minutes',
});

/**
 * Auth endpoint rate limiter
 * 5 requests per minute per IP (stricter for security)
 */
export const authLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 5,
  message: 'Too many authentication attempts, please try again after 1 minute',
});

/**
 * Search endpoint rate limiter
 * More lenient for public search endpoints
 * 200 requests per 15 minutes per IP
 */
export const searchLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 200,
  message: 'Too many search requests, please try again later',
});

/**
 * Upload endpoint rate limiter
 * 20 uploads per hour per user
 */
export const uploadLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 20,
  message: 'Upload limit reached, please try again after 1 hour',
});

/**
 * Admin endpoint rate limiter
 * More lenient for admin users
 * 500 requests per 15 minutes
 */
export const adminLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 500,
  message: 'Rate limit exceeded for admin operations',
  skip: (req: Request) => {
    // Skip if health check
    return req.path.startsWith('/api/health');
  },
});

/**
 * Burst rate limiter
 * For endpoints that might receive bursts but should be limited
 * 30 requests per minute
 */
export const burstLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 30,
  message: 'Request burst limit exceeded, please slow down',
});

/**
 * Creates a sliding window rate limiter with custom configuration
 */
export function createRateLimiter(
  max: number,
  windowMinutes: number,
  customMessage?: string
): RequestHandler {
  return rateLimit({
    windowMs: windowMinutes * 60 * 1000,
    max,
    message:
      customMessage ||
      `Rate limit exceeded. Max ${max} requests per ${windowMinutes} minutes.`,
  });
}

/**
 * IP-based rate limiter that ignores user authentication
 * Useful for truly public endpoints
 */
export function ipOnlyLimiter(
  max: number,
  windowMinutes: number,
  customMessage?: string
): RequestHandler {
  return rateLimit({
    windowMs: windowMinutes * 60 * 1000,
    max,
    message:
      customMessage ||
      `Rate limit exceeded. Max ${max} requests per ${windowMinutes} minutes.`,
    keyGenerator: (req: Request) => {
      return (
        req.headers['x-forwarded-for']?.toString().split(',')[0]?.trim() ||
        req.headers['x-real-ip']?.toString() ||
        req.socket.remoteAddress ||
        'unknown'
      );
    },
  });
}

/**
 * User-based rate limiter (requires authentication)
 * Applies rate limit per authenticated user only
 */
export function userOnlyLimiter(
  max: number,
  windowMinutes: number,
  customMessage?: string
): RequestHandler {
  return rateLimit({
    windowMs: windowMinutes * 60 * 1000,
    max,
    message:
      customMessage ||
      `Rate limit exceeded. Max ${max} requests per ${windowMinutes} minutes.`,
    keyGenerator: (req: Request) => {
      const userId = (req as { user?: { id: string } }).user?.id;
      if (!userId) {
        // If no user, fall back to IP
        return (
          req.headers['x-forwarded-for']?.toString().split(',')[0]?.trim() ||
          req.headers['x-real-ip']?.toString() ||
          req.socket.remoteAddress ||
          'unknown'
        );
      }
      return `user:${userId}`;
    },
  });
}

// Export store size for monitoring
export function getRateLimitStoreSize(): number {
  return rateLimitStore.size;
}

// Clear rate limit store (useful for testing)
export function clearRateLimitStore(): void {
  rateLimitStore.clear();
}
