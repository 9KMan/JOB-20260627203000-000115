/**
 * Authentication and RBAC (Role-Based Access Control) module
 * Uses JWT tokens with NextAuth.js-style session handling
 */

import { NextRequest, NextResponse } from 'next/server';
import jwt from 'jsonwebtoken';
import { prisma } from './prisma';

// ============================================
// TYPES
// ============================================

export type UserRole = 'ADMIN' | 'USER' | 'GUEST';

export interface JWTPayload {
  userId: string;
  email: string;
  role: UserRole;
  iat: number;
  exp: number;
}

export interface AuthenticatedRequest extends NextRequest {
  user?: JWTPayload;
}

export interface SessionUser {
  id: string;
  email: string;
  role: UserRole;
}

// ============================================
// JWT UTILITIES
// ============================================

const JWT_SECRET = process.env.NEXTAUTH_SECRET || 'development-secret-change-in-production';

export function signToken(payload: Omit<JWTPayload, 'iat' | 'exp'>): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '7d' });
}

export function verifyToken(token: string): JWTPayload | null {
  try {
    return jwt.verify(token, JWT_SECRET) as JWTPayload;
  } catch {
    return null;
  }
}

export function extractTokenFromHeader(request: NextRequest): string | null {
  const authHeader = request.headers.get('authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return null;
  }
  return authHeader.substring(7);
}

// ============================================
// PASSWORD HASHING (using bcryptjs)
// ============================================

import bcrypt from 'bcryptjs';

const SALT_ROUNDS = 12;

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, SALT_ROUNDS);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

// ============================================
// AUTHENTICATION MIDDLEWARE
// ============================================

/**
 * Middleware to authenticate requests using JWT in Authorization header
 */
export async function authenticateRequest(
  request: NextRequest
): Promise<{ user: JWTPayload } | { error: NextResponse }> {
  const token = extractTokenFromHeader(request);
  
  if (!token) {
    return {
      error: NextResponse.json(
        { error: 'Authentication required', code: 'UNAUTHORIZED' },
        { status: 401 }
      ),
    };
  }

  const payload = verifyToken(token);
  if (!payload) {
    return {
      error: NextResponse.json(
        { error: 'Invalid or expired token', code: 'INVALID_TOKEN' },
        { status: 401 }
      ),
    };
  }

  return { user: payload };
}

/**
 * Middleware to require specific roles
 */
export function requireRole(...allowedRoles: UserRole[]) {
  return (request: AuthenticatedRequest): NextResponse | null => {
    const user = request.user;
    
    if (!user) {
      return NextResponse.json(
        { error: 'Authentication required', code: 'UNAUTHORIZED' },
        { status: 401 }
      );
    }

    if (!allowedRoles.includes(user.role)) {
      return NextResponse.json(
        { error: 'Insufficient permissions', code: 'FORBIDDEN' },
        { status: 403 }
      );
    }

    return null; // Authorized
  };
}

// ============================================
// RBAC MIDDLEWARE COMPOSITOR
// ============================================

/**
 * Combined auth + RBAC middleware for API routes
 */
export function withAuth<R extends NextRequest>(
  handler: (request: AuthenticatedRequest) => Promise<NextResponse>,
  options?: { allowedRoles?: UserRole[] }
) {
  return async (request: R): Promise<NextResponse> => {
    // Authenticate
    const authResult = await authenticateRequest(request);
    if ('error' in authResult) {
      return authResult.error;
    }

    // Attach user to request
    const authenticatedRequest = request as AuthenticatedRequest;
    authenticatedRequest.user = authResult.user;

    // Check roles if specified
    if (options?.allowedRoles) {
      const roleCheck = requireRole(...options.allowedRoles)(authenticatedRequest);
      if (roleCheck) {
        return roleCheck;
      }
    }

    return handler(authenticatedRequest);
  };
}

// ============================================
// USER AUTHENTICATION OPERATIONS
// ============================================

export async function createUser(
  email: string,
  password: string,
  name?: string,
  role: UserRole = 'USER'
): Promise<{ user: SessionUser; token: string }> {
  const hashedPassword = await hashPassword(password);
  
  const user = await prisma.user.create({
    data: {
      email,
      name,
      password: hashedPassword,
      role,
    },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
    },
  });

  const token = signToken({
    userId: user.id,
    email: user.email,
    role: user.role,
  });

  return { user, token };
}

export async function loginUser(
  email: string,
  password: string
): Promise<{ user: SessionUser; token: string } | null> {
  const user = await prisma.user.findUnique({
    where: { email },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      password: true,
    },
  });

  if (!user) {
    return null;
  }

  const isValid = await verifyPassword(password, user.password);
  if (!isValid) {
    return null;
  }

  const token = signToken({
    userId: user.id,
    email: user.email,
    role: user.role,
  });

  return {
    user: {
      id: user.id,
      email: user.email,
      role: user.role,
    },
    token,
  };
}

export async function getUserById(userId: string): Promise<SessionUser | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      role: true,
    },
  });

  return user;
}

// ============================================
// AUDIT LOG HELPER
// ============================================

export async function createAuditLog(
  action: 'LOGIN' | 'LOGOUT',
  userId: string,
  details?: Record<string, unknown>
): Promise<void> {
  await prisma.auditLog.create({
    data: {
      action,
      entityType: 'User',
      entityId: userId,
      details: details ? JSON.stringify(details) : null,
      userId,
    },
  });
}
