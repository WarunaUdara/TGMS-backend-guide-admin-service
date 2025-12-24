/**
 * JWT Utilities for token validation and extraction
 * Validates tokens issued by TGMS Auth Service
 */

import jwt from 'jsonwebtoken';
import type { JwtPayload, AuthenticatedUser, UserRole } from '../types/index.js';

interface JwtConfig {
  secret: string;
  issuer: string;
}

const getJwtConfig = (): JwtConfig => {
  const secret = process.env.JWT_SECRET;
  const issuer = process.env.JWT_ISSUER || 'tgms-auth-service';

  if (!secret || secret.length < 32) {
    throw new Error('JWT_SECRET must be at least 32 characters');
  }

  return { secret, issuer };
};

/**
 * Validates a JWT token and returns the decoded payload
 * @throws Error if token is invalid or expired
 */
export function validateToken(token: string): JwtPayload {
  const config = getJwtConfig();

  try {
    const decoded = jwt.verify(token, config.secret, {
      issuer: config.issuer,
      algorithms: ['HS256'],
    }) as JwtPayload;

    return decoded;
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      throw new Error('Token has expired');
    }
    if (error instanceof jwt.JsonWebTokenError) {
      throw new Error('Invalid token');
    }
    throw error;
  }
}

/**
 * Extracts Bearer token from Authorization header
 */
export function extractTokenFromHeader(authHeader: string | undefined): string | null {
  if (!authHeader) {
    return null;
  }

  const parts = authHeader.split(' ');
  if (parts.length !== 2 || parts[0].toLowerCase() !== 'bearer') {
    return null;
  }

  return parts[1];
}

/**
 * Converts JWT payload to AuthenticatedUser
 */
export function jwtPayloadToUser(payload: JwtPayload): AuthenticatedUser {
  // Extract roles without ROLE_ prefix for internal use
  const roles = payload.roles.map((role) => {
    const roleName = role.startsWith('ROLE_') ? role.substring(5) : role;
    return roleName as UserRole;
  });

  return {
    id: payload.userId,
    email: payload.sub,
    roles,
    name: payload.name,
  };
}

/**
 * Checks if user has a specific role
 */
export function hasRole(user: AuthenticatedUser, role: UserRole): boolean {
  return user.roles.includes(role);
}

/**
 * Checks if user has any of the specified roles
 */
export function hasAnyRole(user: AuthenticatedUser, roles: UserRole[]): boolean {
  return roles.some((role) => user.roles.includes(role));
}

/**
 * Checks if user is an admin
 */
export function isAdmin(user: AuthenticatedUser): boolean {
  return hasRole(user, 'ADMIN' as UserRole);
}

/**
 * Checks if user is a guide
 */
export function isGuide(user: AuthenticatedUser): boolean {
  return hasRole(user, 'GUIDE' as UserRole);
}

/**
 * Decodes token without verification (for inspection only)
 */
export function decodeToken(token: string): JwtPayload | null {
  try {
    return jwt.decode(token) as JwtPayload | null;
  } catch {
    return null;
  }
}
