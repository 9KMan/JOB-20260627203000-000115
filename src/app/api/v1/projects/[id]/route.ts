/**
 * Project Detail API Route
 * GET /api/v1/projects/:id - Get project by ID
 * PUT /api/v1/projects/:id - Update project
 * DELETE /api/v1/projects/:id - Delete project
 */

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { withAuth } from '@/lib/auth';

type RouteParams = { params: { id: string } };

export const GET = withAuth(async (request: NextRequest & { params: RouteParams }) => {
  try {
    const { user } = request;
    const { id } = request.params;

    const project = await prisma.project.findUnique({
      where: { id },
      include: {
        owner: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        apiRoutes: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
          },
        },
        scoringLogic: true,
      },
    });

    if (!project) {
      return NextResponse.json(
        { error: 'Project not found', code: 'NOT_FOUND' },
        { status: 404 }
      );
    }

    // Non-admin users can only view their own projects
    if (user.role !== 'ADMIN' && project.ownerId !== user.userId) {
      return NextResponse.json(
        { error: 'Access denied', code: 'FORBIDDEN' },
        { status: 403 }
      );
    }

    return NextResponse.json({ project });
  } catch (error) {
    console.error('Error fetching project:', error);
    return NextResponse.json(
      { error: 'Internal server error', code: 'INTERNAL_ERROR' },
      { status: 500 }
    );
  }
});

export const PUT = withAuth(async (request: NextRequest & { params: RouteParams }) => {
  try {
    const { user } = request;
    const { id } = request.params;
    const body = await request.json();
    const { name, description, status } = body;

    // Check if project exists
    const existingProject = await prisma.project.findUnique({
      where: { id },
    });

    if (!existingProject) {
      return NextResponse.json(
        { error: 'Project not found', code: 'NOT_FOUND' },
        { status: 404 }
      );
    }

    // Non-admin users can only update their own projects
    if (user.role !== 'ADMIN' && existingProject.ownerId !== user.userId) {
      return NextResponse.json(
        { error: 'Access denied', code: 'FORBIDDEN' },
        { status: 403 }
      );
    }

    // Update project
    const project = await prisma.project.update({
      where: { id },
      data: {
        ...(name && { name }),
        ...(description !== undefined && { description }),
        ...(status && { status }),
      },
      include: {
        owner: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
    });

    // Create audit log
    await prisma.auditLog.create({
      data: {
        action: 'UPDATE',
        entityType: 'Project',
        entityId: id,
        details: JSON.stringify({ name, description, status }),
        userId: user.userId,
        projectId: id,
      },
    });

    return NextResponse.json({
      message: 'Project updated successfully',
      project,
    });
  } catch (error) {
    console.error('Error updating project:', error);
    return NextResponse.json(
      { error: 'Internal server error', code: 'INTERNAL_ERROR' },
      { status: 500 }
    );
  }
});

export const DELETE = withAuth(async (request: NextRequest & { params: RouteParams }) => {
  try {
    const { user } = request;
    const { id } = request.params;

    // Check if project exists
    const existingProject = await prisma.project.findUnique({
      where: { id },
    });

    if (!existingProject) {
      return NextResponse.json(
        { error: 'Project not found', code: 'NOT_FOUND' },
        { status: 404 }
      );
    }

    // Non-admin users can only delete their own projects
    if (user.role !== 'ADMIN' && existingProject.ownerId !== user.userId) {
      return NextResponse.json(
        { error: 'Access denied', code: 'FORBIDDEN' },
        { status: 403 }
      );
    }

    // Delete project (cascades to related records)
    await prisma.project.delete({
      where: { id },
    });

    // Create audit log
    await prisma.auditLog.create({
      data: {
        action: 'DELETE',
        entityType: 'Project',
        entityId: id,
        details: JSON.stringify({ name: existingProject.name }),
        userId: user.userId,
      },
    });

    return NextResponse.json({
      message: 'Project deleted successfully',
    });
  } catch (error) {
    console.error('Error deleting project:', error);
    return NextResponse.json(
      { error: 'Internal server error', code: 'INTERNAL_ERROR' },
      { status: 500 }
    );
  }
});
