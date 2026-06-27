/**
 * Audit Log API Route
 * GET /api/v1/audit - List audit logs
 */

import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

export const GET = withAuth(async (request: NextRequest) => {
  try {
    const { user } = request;
    const { searchParams } = new URL(request.url);
    
    const page = parseInt(searchParams.get('page') || '1', 10);
    const limit = parseInt(searchParams.get('limit') || '50', 10);
    const skip = (page - 1) * limit;
    
    const action = searchParams.get('action');
    const entityType = searchParams.get('entityType');
    const projectId = searchParams.get('projectId');
    const userId = searchParams.get('userId');

    // Build where clause
    const where: Record<string, unknown> = {};
    
    // Non-admin users can only see their own audit logs
    if (user.role !== 'ADMIN') {
      where.userId = user.userId;
    }
    
    if (action) where.action = action;
    if (entityType) where.entityType = entityType;
    if (projectId) where.projectId = projectId;
    if (userId) where.userId = userId;

    // Fetch audit logs with pagination
    const [auditLogs, total] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        skip,
        take: limit,
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
          project: {
            select: {
              id: true,
              name: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.auditLog.count({ where }),
    ]);

    return NextResponse.json({
      auditLogs,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error('Error fetching audit logs:', error);
    return NextResponse.json(
      { error: 'Internal server error', code: 'INTERNAL_ERROR' },
      { status: 500 }
    );
  }
});
